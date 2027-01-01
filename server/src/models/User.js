import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  passwordSalt: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  plan: { type: String, enum: ['free', 'pro', 'business'], default: 'free' },
  planExpiresAt: { type: Date, default: null },
  monthlyUsage: { type: Number, min: 0, default: 0 },
  usageMonth: { type: String, default: '' }
}, { timestamps: true });

export default mongoose.model('User', UserSchema);
