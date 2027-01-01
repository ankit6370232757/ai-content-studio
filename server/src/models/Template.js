import mongoose from 'mongoose';

const TemplateSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  type: { type: String, enum: ['blog', 'caption', 'ad', 'email'], required: true },
  prompt: { type: String, required: true, trim: true, maxlength: 4000 },
  tone: { type: String, enum: ['friendly', 'formal', 'bold'], default: 'friendly' },
  platform: { type: String, default: '' }
}, { timestamps: true });

export default mongoose.model('Template', TemplateSchema);
