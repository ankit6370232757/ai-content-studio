import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { cached } from '../services/cache.js';
import { generateText } from '../services/gemini.js';
import Content from '../models/Content.js';
import BrandProfile from '../models/BrandProfile.js';
import { consumeGeneration, releaseGeneration } from '../services/billing.js';

const router = Router();

const schema = z.object({
  type: z.enum(['blog','caption','ad','email']),
  prompt: z.string().trim().min(5).max(4000),
  tone: z.enum(['friendly','formal','bold']).default('friendly'),
  sentiment: z.enum(['positive','neutral','negative']).default('positive'),
  length: z.enum(['short','medium','long']).default('medium'),
  platform: z.string().trim().max(80).default(''),
  audience: z.string().trim().max(500).default(''),
  goal: z.string().trim().max(500).default(''),
  keywords: z.array(z.string().trim().min(1).max(80)).max(10).default([]),
  cta: z.string().trim().max(300).default(''),
  variations: z.coerce.number().int().min(1).max(3).default(1),
  brandProfileId: z.string().regex(/^[a-f\d]{24}$/i).optional()
});

router.post('/generate', async (req, res, next) => {
  let usage;
  try {
    const body = schema.parse(req.body);
    const brandProfile = body.brandProfileId
      ? await BrandProfile.findOne({ _id: body.brandProfileId, user: req.user._id })
      : null;
    if (body.brandProfileId && !brandProfile) {
      return res.status(404).json({ error: 'The selected brand profile was not found.' });
    }
    usage = await consumeGeneration(req.user._id);

    const generationOptions = {
      ...body,
      brandProfile: brandProfile?.toObject() || null
    };
    const cacheKey = JSON.stringify({
      user: String(req.user._id),
      ...body,
      brandProfileUpdatedAt: brandProfile?.updatedAt
    });
    const key = 'gen:' + crypto.createHash('sha1').update(cacheKey).digest('hex');
    const variations = await cached(key, 60 * 60, async () => Promise.all(
      Array.from({ length: body.variations }, (_, index) => generateText(body.prompt, {
        ...generationOptions,
        variationIndex: index + 1,
        variationCount: body.variations
      }))
    ));
    const title = body.prompt.length > 150
      ? `${body.prompt.slice(0, 147)}...`
      : body.prompt;

    const doc = await Content.create({
      user: req.user._id,
      title,
      ...body,
      brandProfile: brandProfile?._id || null,
      variations,
      output: variations[0]
    });
    res.status(201).json({ id: doc._id, ...body, title, variations, output: variations[0], usage });
  } catch (error) {
    if (usage) {
      try {
        await releaseGeneration(req.user._id, usage.month);
      } catch (releaseError) {
        console.error('Failed to restore generation quota after a failed request:', releaseError);
      }
    }
    next(error);
  }
});

export default router;
