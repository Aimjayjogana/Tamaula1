
import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    slug: {
      type: String,
      unique: true,
      sparse: true
    },

    lga: {
      type: String,
      required: true
    },

    homeGround: String,

    logo: {
      type: String,
      default: ''
    },

    logoPublicId: {
      type: String,
      default: ''
    },

    description: String,

    contactEmail: String,

    contactPhone: String,

    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },

    // Club registration status
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending'
    },

    // ======================================
    // ANNUAL SUBSCRIPTION
    // ======================================

    subscriptionStatus: {
      type: String,
      enum: ['pending', 'active', 'expired'],
      default: 'pending'
    },

    subscriptionPlan: {
      type: String,
      enum: ['annual'],
      default: 'annual'
    },

    subscriptionStartDate: {
      type: Date,
      default: null
    },

    subscriptionExpiryDate: {
      type: Date,
      default: null
    },

    // Paystack payment information
    paystackCustomerCode: {
      type: String,
      default: ''
    },

    lastPaymentReference: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

export default mongoose.model('Club', schema);
