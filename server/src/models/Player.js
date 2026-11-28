
import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },

    fullName: {
      type: String,
      required: true,
      trim: true
    },

    username: String,

    dateOfBirth: Date,

    gender: String,

    jerseyNumber: Number,

    position: {
      type: String,
      enum: [
        'Goalkeeper',
        'Defender',
        'Midfielder',
        'Forward'
      ]
    },

    // Player profile image URL from Cloudinary
    profilePicture: {
      type: String,
      default: ''
    },

    // Cloudinary public ID for replacing or deleting the image
    profilePicturePublicId: {
      type: String,
      default: ''
    },

    club: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Club',
      default: null
    },

    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending'
    },

    stats: {
      appearances: {
        type: Number,
        default: 0
      },

      goals: {
        type: Number,
        default: 0
      },

      assists: {
        type: Number,
        default: 0
      },

      yellowCards: {
        type: Number,
        default: 0
      },

      redCards: {
        type: Number,
        default: 0
      }
    }
  },
  { timestamps: true }
);

export default mongoose.model('Player', schema);
