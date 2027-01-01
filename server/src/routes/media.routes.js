import { Router } from 'express';
import { nanoid } from 'nanoid';
import { putObject } from '../services/storage.js';

const router = Router();

router.post('/media', async (req, res, next) => {
  try {
    const { dataUrl } = req.body;
    const match = typeof dataUrl === 'string'
      ? /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(dataUrl)
      : null;
    if (!match) {
      const error = new Error('Upload a PNG, JPEG, or WebP image encoded as a base64 data URL.');
      error.statusCode = 400;
      throw error;
    }
    const contentType = match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length || buffer.length > 4 * 1024 * 1024 || buffer.toString('base64') !== match[2]) {
      const error = new Error('Image must be valid base64 and no larger than 4 MB.');
      error.statusCode = 413;
      throw error;
    }

    const key = `uploads/${req.user._id}/${new Date().toISOString().slice(0,10)}/${nanoid()}`;
    const url = await putObject({
      bucket: process.env.S3_BUCKET,
      key,
      body: buffer,
      contentType
    });
    res.json({ key, url });
  } catch (error) {
    next(error);
  }
});

export default router;
