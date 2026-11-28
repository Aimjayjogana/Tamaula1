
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

    // Club image stored on Cloudinary
    logo: {
      type: String,
      default: ''
    },

    // Cloudinary public ID for replacing or deleting the logo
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

    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending'
    }
  },
  { timestamps: true }
);

export default mongoose.model('Club', schema);
