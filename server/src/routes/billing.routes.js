import { Router } from 'express';
import { z } from 'zod';
import BillingRecord from '../models/BillingRecord.js';
import { getPlanDetails, getSubscriptionConfig, getUsage } from '../services/billing.js';

const router = Router();

router.get('/plans', async (req, res, next) => {
  try {
    const config = await getSubscriptionConfig();
    res.json({
      plans: getPlanDetails(config),
      payment: {
        upiId: config.upiId,
        payeeName: config.payeeName,
        qrDataUrl: config.qrDataUrl,
        enabled: Boolean(config.upiId && config.qrDataUrl)
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get('/me', async (req, res, next) => {
  try {
    const [usage, history] = await Promise.all([
      getUsage(req.user._id),
      BillingRecord.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(20)
        .select('plan amountINR upiReference status adminNote createdAt reviewedAt periodEnd')
    ]);
    res.json({ usage, history });
  } catch (error) {
    next(error);
  }
});

router.post('/request', async (req, res, next) => {
  try {
    const body = z.object({
      plan: z.enum(['pro', 'business']),
      upiReference: z.string().trim().min(8).max(50).regex(/^[A-Za-z0-9-]+$/)
    }).parse(req.body);
    const config = await getSubscriptionConfig();
    if (!config.upiId || !config.qrDataUrl) {
      return res.status(503).json({ error: 'UPI payments are not configured yet. Contact the administrator.' });
    }
    const existing = await BillingRecord.exists({ user: req.user._id, status: 'pending' });
    if (existing) return res.status(409).json({ error: 'You already have a payment request waiting for review.' });
    const amountINR = body.plan === 'pro' ? config.proMonthlyPrice : config.businessMonthlyPrice;
    const item = await BillingRecord.create({
      user: req.user._id,
      plan: body.plan,
      amountINR,
      upiReference: body.upiReference.trim().toUpperCase(),
      status: 'pending'
    });
    res.status(201).json({ item: { id: item._id, plan: item.plan, amountINR: item.amountINR, status: item.status } });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ error: 'That UPI reference has already been submitted.' });
    next(error);
  }
});

export default router;
