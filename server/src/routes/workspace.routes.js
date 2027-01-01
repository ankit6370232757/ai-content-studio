import { Router } from 'express';
import { z } from 'zod';
import BrandProfile from '../models/BrandProfile.js';
import Content from '../models/Content.js';
import Template from '../models/Template.js';

const router = Router();

router.get('/dashboard', async (req, res, next) => {
  try {
    const user = req.user._id;
    const [total, thisMonth, types, recent, templateCount, brandCount] = await Promise.all([
      Content.countDocuments({ user }),
      Content.countDocuments({ user, createdAt: { $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) } }),
      Content.aggregate([{ $match: { user } }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
      Content.find({ user }).sort({ createdAt: -1 }).limit(5).select('title type platform createdAt'),
      Template.countDocuments({ user }),
      BrandProfile.countDocuments({ user })
    ]);
    res.json({
      stats: { total, thisMonth, templates: templateCount, brandProfiles: brandCount },
      types: Object.fromEntries(types.map(item => [item._id, item.count])),
      recent
    });
  } catch (error) {
    next(error);
  }
});

router.get('/content', async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = 12;
    const filter = { user: req.user._id };
    if (['blog', 'caption', 'ad', 'email'].includes(req.query.type)) filter.type = req.query.type;
    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      const escaped = req.query.q.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { title: { $regex: escaped, $options: 'i' } },
        { prompt: { $regex: escaped, $options: 'i' } },
        { output: { $regex: escaped, $options: 'i' } }
      ];
    }
    const [items, total] = await Promise.all([
      Content.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
        .select('title type platform prompt tone sentiment length audience goal keywords cta variations output createdAt updatedAt'),
      Content.countDocuments(filter)
    ]);
    res.json({ items, page, pages: Math.ceil(total / limit), total });
  } catch (error) {
    next(error);
  }
});

router.get('/content/:id', async (req, res, next) => {
  try {
    const item = await Content.findOne({ _id: req.params.id, user: req.user._id });
    if (!item) return res.status(404).json({ error: 'Content not found.' });
    res.json({ item });
  } catch (error) {
    next(error);
  }
});

router.patch('/content/:id', async (req, res, next) => {
  try {
    const changes = z.object({
      title: z.string().trim().min(1).max(160).optional(),
      output: z.string().trim().min(1).max(20000).optional(),
      variations: z.array(z.string().trim().min(1).max(20000)).min(1).max(3).optional()
    }).refine(value => Object.keys(value).length > 0).parse(req.body);
    const item = await Content.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: changes },
      { new: true, runValidators: true }
    );
    if (!item) return res.status(404).json({ error: 'Content not found.' });
    res.json({ item });
  } catch (error) {
    next(error);
  }
});

router.delete('/content/:id', async (req, res, next) => {
  try {
    const item = await Content.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!item) return res.status(404).json({ error: 'Content not found.' });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

const templateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  type: z.enum(['blog', 'caption', 'ad', 'email']),
  prompt: z.string().trim().min(5).max(4000),
  tone: z.enum(['friendly', 'formal', 'bold']).default('friendly'),
  platform: z.string().trim().max(80).default('')
});

router.get('/templates', async (req, res, next) => {
  try {
    res.json({ items: await Template.find({ user: req.user._id }).sort({ updatedAt: -1 }) });
  } catch (error) {
    next(error);
  }
});

router.post('/templates', async (req, res, next) => {
  try {
    const body = templateSchema.parse(req.body);
    const item = await Template.create({ ...body, user: req.user._id });
    res.status(201).json({ item });
  } catch (error) {
    next(error);
  }
});

router.put('/templates/:id', async (req, res, next) => {
  try {
    const body = templateSchema.parse(req.body);
    const item = await Template.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: body },
      { new: true, runValidators: true }
    );
    if (!item) return res.status(404).json({ error: 'Template not found.' });
    res.json({ item });
  } catch (error) {
    next(error);
  }
});

router.delete('/templates/:id', async (req, res, next) => {
  try {
    const item = await Template.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!item) return res.status(404).json({ error: 'Template not found.' });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

const brandSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).default(''),
  audience: z.string().trim().max(500).default(''),
  voice: z.string().trim().max(500).default(''),
  vocabulary: z.array(z.string().trim().min(1).max(40)).max(20).default([])
});

router.get('/brands', async (req, res, next) => {
  try {
    res.json({ items: await BrandProfile.find({ user: req.user._id }).sort({ updatedAt: -1 }) });
  } catch (error) {
    next(error);
  }
});

router.post('/brands', async (req, res, next) => {
  try {
    const body = brandSchema.parse(req.body);
    const item = await BrandProfile.create({ ...body, user: req.user._id });
    res.status(201).json({ item });
  } catch (error) {
    next(error);
  }
});

router.put('/brands/:id', async (req, res, next) => {
  try {
    const body = brandSchema.parse(req.body);
    const item = await BrandProfile.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: body },
      { new: true, runValidators: true }
    );
    if (!item) return res.status(404).json({ error: 'Brand profile not found.' });
    res.json({ item });
  } catch (error) {
    next(error);
  }
});

router.delete('/brands/:id', async (req, res, next) => {
  try {
    const item = await BrandProfile.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!item) return res.status(404).json({ error: 'Brand profile not found.' });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

export default router;
