import mongoose from 'mongoose';

const ContentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  type: { type: String, enum: ['blog','caption','ad','email'], required: true },
  prompt: { type: String, required: true },
  tone: { type: String, default: 'friendly' },
  sentiment: { type: String, default: 'positive' },
  length: { type: String, default: 'medium' },
  platform: { type: String, default: '' },
  audience: { type: String, default: '' },
  goal: { type: String, default: '' },
  keywords: { type: [String], default: [] },
  cta: { type: String, default: '' },
  variations: { type: [String], default: [] },
  brandProfile: { type: mongoose.Schema.Types.ObjectId, ref: 'BrandProfile', default: null },
  output: { type: String },
  mediaUrl: { type: String }
}, { timestamps: true });

export default mongoose.model('Content', ContentSchema);
