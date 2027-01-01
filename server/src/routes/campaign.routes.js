import { Router } from 'express';
import { z } from 'zod';
import Campaign from '../models/Campaign.js';
import { generateCampaignJson } from '../services/gemini.js';
import { consumeGeneration, releaseGeneration } from '../services/billing.js';

const router = Router();
const platformSchema = z.enum(['Instagram', 'Facebook', 'LinkedIn', 'X', 'TikTok', 'Website', 'Email']);
const planSchema = z.object({
  product: z.string().trim().min(2).max(500),
  audience: z.string().trim().min(2).max(500),
  goal: z.string().trim().min(2).max(500),
  platforms: z.array(platformSchema).min(1).max(4),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});
const generatedSchema = z.object({
  title: z.string().trim().min(2).max(160),
  days: z.array(z.object({
    day: z.number().int().min(1).max(30),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    platform: platformSchema,
    type: z.enum(['blog', 'caption', 'ad', 'email']),
    pillar: z.string().trim().min(2).max(100),
    idea: z.string().trim().min(5).max(300),
    copy: z.string().trim().min(5).max(1500)
  })).length(30)
});

function getDates(startDate) {
  const start = new Date(`${startDate}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || start.toISOString().slice(0, 10) !== startDate) return null;
  return Array.from({ length: 30 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
}

router.get('/campaigns', async (req, res, next) => {
  try {
    const items = await Campaign.find({ user: req.user._id }).sort({ createdAt: -1 })
      .select('title product audience goal platforms startDate createdAt');
    res.json({ items });
  } catch (error) {
    next(error);
  }
});

router.post('/campaigns', async (req, res, next) => {
  let usage;
  try {
    const body = planSchema.parse(req.body);
    const dates = getDates(body.startDate);
    if (!dates) return res.status(400).json({ error: 'Start date is invalid.' });
    usage = await consumeGeneration(req.user._id);
    const result = await generateCampaignJson(body);
    let parsed;
    try {
      parsed = generatedSchema.parse(JSON.parse(result));
    } catch (cause) {
      const error = new Error('The AI returned an invalid campaign format. Please retry.');
      error.code = 'CAMPAIGN_FORMAT_INVALID';
      error.cause = cause;
      throw error;
    }
    const days = parsed.days.map((day, index) => ({
      ...day,
      day: index + 1,
      date: dates[index],
      status: 'planned'
    }));
    const campaign = await Campaign.create({
      user: req.user._id,
      title: parsed.title,
      ...body,
      startDate: new Date(`${body.startDate}T00:00:00.000Z`),
      days
    });
    res.status(201).json({ item: campaign, usage });
  } catch (error) {
    if (usage) {
      try {
        await releaseGeneration(req.user._id, usage.month);
      } catch (releaseError) {
        console.error('Failed to restore campaign-planning quota:', releaseError);
      }
    }
    next(error);
  }
});

router.get('/campaigns/:id', async (req, res, next) => {
  try {
    const item = await Campaign.findOne({ _id: req.params.id, user: req.user._id });
    if (!item) return res.status(404).json({ error: 'Campaign not found.' });
    res.json({ item });
  } catch (error) {
    next(error);
  }
});

router.patch('/campaigns/:id/days/:day', async (req, res, next) => {
  try {
    const day = z.coerce.number().int().min(1).max(30).parse(req.params.day);
    const { status } = z.object({
      status: z.enum(['planned', 'in-progress', 'published'])
    }).parse(req.body);
    const item = await Campaign.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id, 'days.day': day },
      { $set: { 'days.$.status': status } },
      { new: true, runValidators: true }
    );
    if (!item) return res.status(404).json({ error: 'Campaign day not found.' });
    res.json({ item });
  } catch (error) {
    next(error);
  }
});

router.delete('/campaigns/:id', async (req, res, next) => {
  try {
    const item = await Campaign.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!item) return res.status(404).json({ error: 'Campaign not found.' });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

export default router;
