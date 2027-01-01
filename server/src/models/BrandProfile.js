import mongoose from 'mongoose';

const BrandProfileSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 1000, default: '' },
  audience: { type: String, trim: true, maxlength: 500, default: '' },
  voice: { type: String, trim: true, maxlength: 500, default: '' },
  vocabulary: { type: [String], default: [] }
}, { timestamps: true });

export default mongoose.model('BrandProfile', BrandProfileSchema);
