
import mongoose from "mongoose";

const schema = new mongoose.Schema(
  { 
    player: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Player",
      required: true,
      index: true
    },

    originalClub: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Club",
      required: true
    },

    lga: {
      type: String,
      required: true,
      trim: true,
      index: true
    },

    category: {
      type: String,
      trim: true,
      default: "Senior"
    },

    squadName: {
      type: String,
      required: true,
      trim: true
    },

    selectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    startDate: Date,
    endDate: Date,

    status: {
      type: String,
      enum: ["active", "released", "completed"],
      default: "active",
      index: true
    },

    notes: {
      type: String,
      default: ""
    },

    releasedAt: Date,

    releaseNotes: {
      type: String,
      default: ""
    }
  },
  { timestamps: true }
);

// A player cannot have two active LGA call-ups simultaneously.
schema.index(
  { player: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "active" }
  }
);

schema.index({ lga: 1, status: 1, createdAt: -1 });

export default mongoose.model("PlayerCallUp", schema);
