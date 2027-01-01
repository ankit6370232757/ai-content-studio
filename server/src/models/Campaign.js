import mongoose from 'mongoose';

const CampaignDaySchema = new mongoose.Schema({
  day: { type: Number, required: true, min: 1, max: 30 },
  date: { type: String, required: true },
  platform: { type: String, required: true },
  type: { type: String, enum: ['blog', 'caption', 'ad', 'email'], required: true },
  pillar: { type: String, required: true },
  idea: { type: String, required: true },
  copy: { type: String, required: true },
  status: { type: String, enum: ['planned', 'in-progress', 'published'], default: 'planned' }
}, { _id: false });

const CampaignSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  product: { type: String, required: true, maxlength: 500 },
  audience: { type: String, required: true, maxlength: 500 },
  goal: { type: String, required: true, maxlength: 500 },
  platforms: { type: [String], required: true },
  startDate: { type: Date, required: true },
  days: { type: [CampaignDaySchema], validate: value => value.length === 30 }
}, { timestamps: true });

export default mongoose.model('Campaign', CampaignSchema);
