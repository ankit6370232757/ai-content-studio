import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import morgan from 'morgan';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './routes/auth.routes.js';
import adminRoutes from './routes/admin.routes.js';
import billingRoutes from './routes/billing.routes.js';
import campaignRoutes from './routes/campaign.routes.js';
import creativeRoutes from './routes/creative.routes.js';
import generateRoutes from './routes/generate.routes.js';
import mediaRoutes from './routes/media.routes.js';
import workspaceRoutes from './routes/workspace.routes.js';
import { requireAdmin, requireAuth } from './auth.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(morgan('tiny'));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many account requests. Please wait a little and try again.' }
});
const generationLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Generation limit reached. Please wait a minute and try again.' }
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.join(__dirname, '..', '..', 'frontend')));

const mongoUri = process.env.MONGODB_URI;
if (!mongoUri) {
  console.error('Missing MONGODB_URI in env');
  process.exit(1);
}
mongoose.connect(mongoUri).then(() => {
  console.log('MongoDB connected');
}).catch(err => {
  console.error('Mongo error', err);
  process.exit(1);
});

app.get('/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/generate', generationLimiter);
app.use('/api/assistant', generationLimiter);
app.use('/api/campaigns', generationLimiter);
app.use('/api', authRoutes);
app.use('/api', requireAuth, generateRoutes, workspaceRoutes, creativeRoutes, campaignRoutes, billingRoutes, mediaRoutes);
app.use('/api/admin', requireAuth, requireAdmin, adminRoutes);

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error?.name === 'ZodError') {
    return res.status(400).json({ error: error.issues.map(issue => issue.message).join(' ') });
  }
  if (error?.code === 'AI_NOT_CONFIGURED') {
    return res.status(503).json({ error: error.message });
  }
  if (error?.code === 'STORAGE_NOT_CONFIGURED') {
    return res.status(503).json({ error: error.message });
  }
  if (error?.code === 'QUOTA_EXCEEDED') {
    return res.status(429).json({ error: error.message });
  }
  if (error?.code === 'CAMPAIGN_FORMAT_INVALID') {
    return res.status(502).json({ error: error.message });
  }
  if (error?.statusCode === 400 || error?.statusCode === 413) {
    return res.status(error.statusCode).json({ error: error.message });
  }
  if (error?.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid resource ID.' });
  }
  if (error?.status === 413) {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({ error: 'Request body must be valid JSON.' });
  }
  console.error('Request failed:', error);
  const isAiError = typeof error?.message === 'string' && error.message.includes('[GoogleGenerativeAI Error]');
  const isStorageError = req.path.endsWith('/media');
  const status = isAiError || isStorageError ? 502 : 500;
  const message = (isAiError || isStorageError) && process.env.NODE_ENV !== 'production'
    ? error.message
    : isAiError || isStorageError
      ? 'An external provider could not complete the request. Check the server configuration and try again.'
      : 'An unexpected server error occurred.';
  res.status(status).json({ error: message });
});

const port = process.env.PORT || 8080;
app.listen(port, () => console.log(`API running on http://localhost:${port}`));
