import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import BillingRecord from '../models/BillingRecord.js';
import BrandProfile from '../models/BrandProfile.js';
import Content from '../models/Content.js';
import SubscriptionConfig from '../models/SubscriptionConfig.js';
import Template from '../models/Template.js';
import User from '../models/User.js';
import { getPlanDetails, getSubscriptionConfig } from '../services/billing.js';

const router = Router();

router.get('/overview', async (req, res, next) => {
  try {
    const now = new Date();
    const [users, content, templates, brands, pendingPayments, activeSubscriptions, usageByPlan, recentRequests] = await Promise.all([
      User.countDocuments(),
      Content.countDocuments(),
      Template.countDocuments(),
      BrandProfile.countDocuments(),
      BillingRecord.countDocuments({ status: 'pending' }),
      User.countDocuments({ plan: { $ne: 'free' }, planExpiresAt: { $gt: now } }),
      User.aggregate([{ $group: { _id: '$plan', count: { $sum: 1 } } }]),
      BillingRecord.find({ status: 'pending' }).sort({ createdAt: 1 }).limit(8)
        .populate('user', 'name email').select('plan amountINR upiReference status createdAt user')
    ]);
    res.json({
      stats: { users, content, templates, brands, pendingPayments, activeSubscriptions },
      usersByPlan: Object.fromEntries(usageByPlan.map(item => [item._id, item.count])),
      pendingRequests: recentRequests
    });
  } catch (error) {
    next(error);
  }
});

router.get('/users', async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = 20;
    const filter = {};
    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      const escaped = req.query.q.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { email: { $regex: escaped, $options: 'i' } }
      ];
    }
    const [items, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
        .select('name email role plan planExpiresAt monthlyUsage usageMonth createdAt'),
      User.countDocuments(filter)
    ]);
    res.json({ items, page, pages: Math.ceil(total / limit), total });
  } catch (error) {
    next(error);
  }
});

router.get('/billing', async (req, res, next) => {
  try {
    const filter = {};
    if (['pending', 'approved', 'rejected'].includes(req.query.status)) filter.status = req.query.status;
    const items = await BillingRecord.find(filter).sort({ createdAt: -1 }).limit(100)
      .populate('user', 'name email').populate('reviewedBy', 'name email');
    res.json({ items });
  } catch (error) {
    next(error);
  }
});

router.patch('/billing/:id', async (req, res, next) => {
  try {
    const body = z.object({
      action: z.enum(['approve', 'reject']),
      adminNote: z.string().trim().max(500).default('')
    }).parse(req.body);
    const record = await BillingRecord.findOne({ _id: req.params.id, status: 'pending' });
    if (!record) return res.status(404).json({ error: 'Pending payment request not found.' });

    const now = new Date();
    let periodStart = null;
    let periodEnd = null;
    if (body.action === 'approve') {
      const user = await User.findById(record.user);
      if (!user) return res.status(404).json({ error: 'The account for this payment request no longer exists.' });
      periodStart = user.planExpiresAt && user.planExpiresAt > now ? user.planExpiresAt : now;
      periodEnd = new Date(periodStart.getTime() + 30 * 24 * 60 * 60 * 1000);
    }

    const updated = await BillingRecord.findOneAndUpdate(
      { _id: record._id, status: 'pending' },
      {
        $set: {
          status: body.action === 'approve' ? 'approved' : 'rejected',
          adminNote: body.adminNote,
          reviewedBy: req.user._id,
          reviewedAt: now,
          periodStart,
          periodEnd
        }
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: 'This payment request has already been reviewed.' });

    if (body.action === 'approve') {
      try {
        await User.updateOne(
          { _id: record.user },
          { $set: { plan: record.plan, planExpiresAt: periodEnd } }
        );
      } catch (error) {
        await BillingRecord.updateOne(
          { _id: record._id, status: 'approved', reviewedBy: req.user._id },
          { $set: { status: 'pending', reviewedBy: null, reviewedAt: null, periodStart: null, periodEnd: null } }
        );
        throw error;
      }
    }
    res.json({ item: updated });
  } catch (error) {
    next(error);
  }
});

router.get('/payment-settings', async (req, res, next) => {
  try {
    const config = await getSubscriptionConfig();
    res.json({ payment: config, plans: getPlanDetails(config) });
  } catch (error) {
    next(error);
  }
});

router.put('/payment-settings', async (req, res, next) => {
  try {
    const body = z.object({
      upiId: z.string().trim().max(120).refine(
        value => value === '' || /^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,100}$/.test(value),
        'Enter a valid UPI ID or leave it blank.'
      ),
      payeeName: z.string().trim().max(100).default(''),
      freeMonthlyQuota: z.coerce.number().int().min(1).max(10000),
      proMonthlyQuota: z.coerce.number().int().min(1).max(50000),
      businessMonthlyQuota: z.coerce.number().int().min(1).max(100000),
      proMonthlyPrice: z.coerce.number().int().min(1).max(100000),
      businessMonthlyPrice: z.coerce.number().int().min(1).max(100000)
    }).parse(req.body);
    if (body.upiId && !body.payeeName) {
      return res.status(400).json({ error: 'Payee name is required when UPI payments are enabled.' });
    }
    const qrDataUrl = body.upiId
      ? await QRCode.toDataURL(
          `upi://pay?pa=${encodeURIComponent(body.upiId)}&pn=${encodeURIComponent(body.payeeName)}&cu=INR&tn=${encodeURIComponent('Canvas plan payment')}`,
          { width: 280, margin: 2, errorCorrectionLevel: 'M' }
        )
      : '';
    const payment = await SubscriptionConfig.findOneAndUpdate(
      { configKey: 'default' },
      { $set: { ...body, qrDataUrl }, $setOnInsert: { configKey: 'default' } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    res.json({ payment, plans: getPlanDetails(payment) });
  } catch (error) {
    next(error);
  }
});

export default router;
