
import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    competition: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Competition",
      required: true,
      index: true,
    },

    club: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Club",
      required: true,
      index: true,
    },

    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },

    // Payment tracking.
    paymentStatus: {
      type: String,
      enum: ["not_required", "unpaid", "pending", "paid", "failed"],
      default: "not_required",
      index: true,
    },

    // Registration fee in naira.
    // Payment.amount is stored separately in kobo.
    registrationFee: {
      type: Number,
      default: 0,
      min: 0,
    },

    payment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
    },

    // Group letter (A, B, C...) for group-stage competitions.
    group: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 2,
      default: null,
    },

    registeredAt: {
      type: Date,
      default: Date.now,
    },

    approvedAt: {
      type: Date,
      default: null,
    },

    rejectedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// A club can register only once for a competition.
schema.index(
  { competition: 1, club: 1 },
  { unique: true }
);

export default mongoose.model("CompetitionRegistration", schema);
