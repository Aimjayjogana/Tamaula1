
import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
    },

    season: {
      type: String,
      trim: true,
      default: "",
    },

    // COMPETITION FORMAT
    //  league   - everyone plays everyone (Premier League / La Liga style)
    //  groups   - group stage, then optional knockout (Champions League style)
    //  friendly - friendly matches between any approved clubs, no table
    format: {
      type: String,
      enum: ["league", "groups", "friendly"],
      default: "league",
      index: true,
    },

    // true = home and away (double round-robin), false = single round-robin.
    homeAndAway: {
      type: Boolean,
      default: true,
    },

    // Only used when format === "groups".
    groupSettings: {
      groupCount: {
        type: Number,
        default: 2,
        min: 1,
        max: 16,
        validate: { validator: Number.isInteger, message: "Number of groups must be a whole number." },
      },

      // How many clubs from each group move on to the knockout stage.
      advancePerGroup: {
        type: Number,
        default: 2,
        min: 1,
        max: 8,
        validate: { validator: Number.isInteger, message: "Clubs advancing must be a whole number." },
      },

      hasKnockout: {
        type: Boolean,
        default: true,
      },
    },

    startDate: Date,
    endDate: Date,
    registrationDeadline: Date,

    status: {
      type: String,
      enum: ["draft", "active", "completed"],
      default: "draft",
      index: true,
    },

    // STATE competitions are managed by Super Admin.
    // LGA competitions are restricted to their assigned LGA.
    scope: {
      type: String,
      enum: ["STATE", "LGA"],
      default: "STATE",
      index: true,
    },

    lga: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },

    // Registration fee is stored in naira.
    // It is converted to kobo when creating a Paystack payment.
    registrationFee: {
      type: Number,
      min: [0, "Registration fee cannot be negative."],
      default: 0,
      validate: {
        validator: Number.isFinite,
        message: "Registration fee must be a valid number.",
      },
    },

    currency: {
      type: String,
      enum: ["NGN"],
      default: "NGN",
      uppercase: true,
    },

    eligibility: {
      approvedClubsOnly: {
        type: Boolean,
        default: true,
      },

      activeSubscriptionRequired: {
        type: Boolean,
        default: true,
      },
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

// Validate competition scope and dates.
schema.pre("validate", function () {
  if (this.scope === "LGA" && !this.lga?.trim()) {
    this.invalidate(
      "lga",
      "An LGA competition must have an assigned LGA."
    );
  }

  if (this.scope === "STATE") {
    this.lga = null;
  }

  // Friendly competitions are open matches: no entry fee, no table.
  if (this.format === "friendly") {
    this.registrationFee = 0;
    this.eligibility.activeSubscriptionRequired = false;
  }

  if (
    this.startDate &&
    this.endDate &&
    new Date(this.endDate) < new Date(this.startDate)
  ) {
    this.invalidate(
      "endDate",
      "Competition end date cannot be before its start date."
    );
  }

  if (
    this.registrationDeadline &&
    this.startDate &&
    new Date(this.registrationDeadline) > new Date(this.startDate)
  ) {
    this.invalidate(
      "registrationDeadline",
      "Registration deadline cannot be after the competition start date."
    );
  }
});

schema.index({ scope: 1, lga: 1, status: 1 });
schema.index({ status: 1, startDate: 1 });

export default mongoose.model("Competition", schema);
