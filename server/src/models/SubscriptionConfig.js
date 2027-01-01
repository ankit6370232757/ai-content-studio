import mongoose from 'mongoose';

const SubscriptionConfigSchema = new mongoose.Schema({
  configKey: { type: String, default: 'default', unique: true },
  upiId: { type: String, trim: true, default: '' },
  payeeName: { type: String, trim: true, default: '' },
  qrDataUrl: { type: String, default: '' },
  freeMonthlyQuota: { type: Number, min: 1, default: 20 },
  proMonthlyQuota: { type: Number, min: 1, default: 300 },
  businessMonthlyQuota: { type: Number, min: 1, default: 1500 },
  proMonthlyPrice: { type: Number, min: 1, default: 499 },
  businessMonthlyPrice: { type: Number, min: 1, default: 1499 }
}, { timestamps: true });

export default mongoose.model('SubscriptionConfig', SubscriptionConfigSchema);
