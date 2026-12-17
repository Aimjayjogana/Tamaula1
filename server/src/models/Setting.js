import mongoose from 'mongoose';

/**
 * PLATFORM SETTINGS (single document)
 *
 * Holds values that the Super Admin can change from the dashboard
 * without touching code or redeploying. The subscription price is
 * stored in KOBO (1 naira = 100 kobo) to match Paystack and Payment.amount.
 */
const priceChangeSchema = new mongoose.Schema(
  {
    previousAmountKobo: { type: Number, required: true, min: 0 },
    newAmountKobo: { type: Number, required: true, min: 0 },
    previousDurationMonths: { type: Number, min: 1 },
    newDurationMonths: { type: Number, min: 1 },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    changedByName: { type: String, default: '' },
    note: { type: String, default: '', trim: true, maxlength: 300 },
    changedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const schema = new mongoose.Schema(
  {
    // Fixed key so there is only ever one settings document.
    key: {
      type: String,
      default: 'platform',
      unique: true,
      immutable: true
    },

    subscription: {
      // Price in kobo. Default 550000 = N5,500.
      amountKobo: {
        type: Number,
        default: 550000,
        min: [10000, 'The subscription price cannot be below N100.'],
        max: [100000000, 'The subscription price cannot exceed N1,000,000.'],
        validate: {
          validator: Number.isInteger,
          message: 'The subscription price must be a whole number of kobo.'
        }
      },

      // Length of one paid subscription period.
      durationMonths: {
        type: Number,
        default: 12,
        min: 1,
        max: 36,
        validate: {
          validator: Number.isInteger,
          message: 'Subscription duration must be a whole number of months.'
        }
      },

      currency: {
        type: String,
        default: 'NGN',
        enum: ['NGN']
      }
    },

    // Discipline rules used for automatic player suspensions.
    discipline: {
      enabled: { type: Boolean, default: true },

      // Every Nth yellow card (within one competition) causes a ban.
      yellowCardsForSuspension: {
        type: Number,
        default: 3,
        min: [1, 'Yellow card limit must be at least 1.'],
        max: [10, 'Yellow card limit cannot exceed 10.'],
        validate: { validator: Number.isInteger, message: 'Yellow card limit must be a whole number.' }
      },

      yellowSuspensionMatches: {
        type: Number,
        default: 1,
        min: [1, 'A ban must be at least 1 match.'],
        max: [5, 'A yellow card ban cannot exceed 5 matches.'],
        validate: { validator: Number.isInteger, message: 'Ban length must be a whole number of matches.' }
      },

      // Red card, or two yellow cards in the same match.
      redCardSuspensionMatches: {
        type: Number,
        default: 1,
        min: [1, 'A ban must be at least 1 match.'],
        max: [10, 'A red card ban cannot exceed 10 matches.'],
        validate: { validator: Number.isInteger, message: 'Ban length must be a whole number of matches.' }
      }
    },

    // Audit trail of the most recent price changes.
    priceHistory: {
      type: [priceChangeSchema],
      default: []
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  { timestamps: true }
);

export default mongoose.model('Setting', schema);
