import SubscriptionConfig from '../models/SubscriptionConfig.js';
import User from '../models/User.js';

const defaults = {
  upiId: '',
  payeeName: '',
  qrDataUrl: '',
  freeMonthlyQuota: 20,
  proMonthlyQuota: 300,
  businessMonthlyQuota: 1500,
  proMonthlyPrice: 499,
  businessMonthlyPrice: 1499
};

export async function getSubscriptionConfig() {
  const config = await SubscriptionConfig.findOne({ configKey: 'default' });
  return config || new SubscriptionConfig({ configKey: 'default', ...defaults });
}

export function getPlanDetails(config) {
  return {
    free: { name: 'Free', monthlyQuota: config.freeMonthlyQuota, monthlyPrice: 0 },
    pro: { name: 'Pro', monthlyQuota: config.proMonthlyQuota, monthlyPrice: config.proMonthlyPrice },
    business: { name: 'Business', monthlyQuota: config.businessMonthlyQuota, monthlyPrice: config.businessMonthlyPrice }
  };
}

function monthKey(date = new Date()) {
  return date.toISOString().slice(0, 7);
}

async function refreshUserPlan(user) {
  if (user.plan !== 'free' && user.planExpiresAt && user.planExpiresAt <= new Date()) {
    user.plan = 'free';
    user.planExpiresAt = null;
    await user.save();
  }
}

export async function getUsage(userId) {
  const user = await User.findById(userId);
  if (!user) throw new Error('Account not found.');
  await refreshUserPlan(user);
  const currentMonth = monthKey();
  if (user.usageMonth !== currentMonth) {
    user.usageMonth = currentMonth;
    user.monthlyUsage = 0;
    await user.save();
  }
  const config = await getSubscriptionConfig();
  const plans = getPlanDetails(config);
  const plan = plans[user.plan];
  return {
    plan: user.plan,
    planName: plan.name,
    used: user.monthlyUsage,
    quota: plan.monthlyQuota,
    remaining: Math.max(0, plan.monthlyQuota - user.monthlyUsage),
    month: currentMonth,
    planExpiresAt: user.planExpiresAt
  };
}

export async function consumeGeneration(userId) {
  const usage = await getUsage(userId);
  const result = await User.updateOne(
    { _id: userId, usageMonth: usage.month, monthlyUsage: { $lt: usage.quota } },
    { $inc: { monthlyUsage: 1 } }
  );
  if (!result.modifiedCount) {
    const error = new Error(`You have used your ${usage.quota} monthly generations. Upgrade your plan or wait for the next month.`);
    error.code = 'QUOTA_EXCEEDED';
    throw error;
  }
  return { ...usage, used: usage.used + 1, remaining: Math.max(0, usage.remaining - 1) };
}

export async function releaseGeneration(userId, month) {
  await User.updateOne(
    { _id: userId, usageMonth: month, monthlyUsage: { $gt: 0 } },
    { $inc: { monthlyUsage: -1 } }
  );
}
