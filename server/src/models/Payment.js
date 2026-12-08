import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    club: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Club",
      required: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    purpose: {
      type: String,
      enum: ["subscription", "competition_registration"],
      default: "subscription",
      index: true,
    },

    competition: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Competition",
      default: null,
    },

    competitionRegistration: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompetitionRegistration",
      default: null,
    },

    provider: {
      type: String,
      enum: ["paystack"],
      default: "paystack",
    },

    reference: {
      type: String,
      required: true,
      unique: true,
    },

    // Always stored in kobo.
    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    currency: {
      type: String,
      default: "NGN",
      uppercase: true,
    },

    status: {
      type: String,
      enum: ["pending", "success", "failed"],
      default: "pending",
      index: true,
    },

    paidAt: Date,
    paystackTransactionId: String,

    // Subscription fields.
    subscriptionStartDate: Date,
    subscriptionExpiryDate: Date,

    // Length of the paid period, locked in when the payment is created
    // (the Super Admin can change the duration for FUTURE payments).
    subscriptionDurationMonths: {
      type: Number,
      min: 1,
      default: undefined,
    },
  },
  { timestamps: true }
);

schema.index({ purpose: 1, competition: 1, status: 1 });
schema.index({ club: 1, purpose: 1, createdAt: -1 });

export default mongoose.model("Payment", schema);