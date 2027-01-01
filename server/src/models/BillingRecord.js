import mongoose from 'mongoose';

const BillingRecordSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  plan: { type: String, enum: ['pro', 'business'], required: true },
  amountINR: { type: Number, required: true, min: 1 },
  upiReference: { type: String, required: true, trim: true, unique: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  adminNote: { type: String, trim: true, maxlength: 500, default: '' },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  periodStart: { type: Date, default: null },
  periodEnd: { type: Date, default: null }
}, { timestamps: true });

export default mongoose.model('BillingRecord', BillingRecordSchema);
