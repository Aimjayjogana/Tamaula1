
import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    password: {
      type: String,
      required: true
    },

    role: {
      type: String,
      enum: ['super_admin', 'lga_admin', 'admin', 'club', 'player'],
      default: 'player'
    },

    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'approved'
    },

    // Assigned only to LGA Admin accounts.
    // Keep this as a String to remain compatible with Club.lga.
    lga: {
      type: String,
      trim: true,
      default: null
    },

    club: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Club',
      default: null
    },

    phone: String,

    // Password reset (the token itself is never stored, only its hash).
    passwordResetTokenHash: { type: String, default: null, select: false },
    passwordResetExpires: { type: Date, default: null, select: false },

    // Sessions issued before this moment are no longer valid.
    passwordChangedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

schema.pre('validate', function () {
  if (this.role === 'lga_admin' && !this.lga) {
    this.invalidate('lga', 'An LGA Admin must have an assigned LGA.');
  }

  if (this.role !== 'lga_admin' && this.lga) {
    this.invalidate('lga', 'Only LGA Admin accounts can have an assigned LGA.');
  }
});

export default mongoose.model('User', schema);
