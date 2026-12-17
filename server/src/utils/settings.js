import Setting from '../models/Setting.js';

const SETTINGS_KEY = 'platform';

// Used ONLY the first time the settings document is created.
// After that, the Super Admin dashboard is the single source of truth.
function initialPriceKobo() {
  const fromEnv = Number(process.env.DEFAULT_SUBSCRIPTION_PRICE_NAIRA);

  if (Number.isFinite(fromEnv) && fromEnv >= 100) {
    return Math.round(fromEnv * 100);
  }

  return 550000; // N5,500
}

/**
 * Returns the platform settings document, creating it on first use.
 * Safe under concurrent requests (upsert + duplicate-key retry).
 */
export async function getPlatformSettings() {
  const existing = await Setting.findOne({ key: SETTINGS_KEY });
  if (existing) return existing;

  try {
    return await Setting.findOneAndUpdate(
      { key: SETTINGS_KEY },
      {
        $setOnInsert: {
          key: SETTINGS_KEY,
          'subscription.amountKobo': initialPriceKobo(),
          'subscription.durationMonths': 12,
          'subscription.currency': 'NGN'
        }
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error?.code === 11000) {
      return Setting.findOne({ key: SETTINGS_KEY });
    }
    throw error;
  }
}

/**
 * Current subscription pricing in a client-friendly shape.
 * amountKobo is what Paystack uses; amount is in naira for display.
 */
export async function getSubscriptionPricing() {
  const settings = await getPlatformSettings();
  const { amountKobo, durationMonths, currency } = settings.subscription;

  return {
    amountKobo,
    amount: amountKobo / 100,
    durationMonths,
    currency: currency || 'NGN',
    updatedAt: settings.updatedAt
  };
}

export function formatNaira(amountKobo) {
  return `\u20A6${(amountKobo / 100).toLocaleString('en-NG', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

export function durationLabel(months) {
  if (months === 12) return 'annual';
  if (months === 1) return 'monthly';
  return `${months}-month`;
}

/** Current discipline rules (defaults apply until the Super Admin changes them). */
export async function getDisciplineRules() {
  const settings = await getPlatformSettings();
  const d = settings.discipline || {};

  return {
    enabled: d.enabled !== false,
    yellowCardsForSuspension: d.yellowCardsForSuspension ?? 3,
    yellowSuspensionMatches: d.yellowSuspensionMatches ?? 1,
    redCardSuspensionMatches: d.redCardSuspensionMatches ?? 1
  };
}
