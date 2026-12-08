
import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },

    senderRole: {
      type: String,
      required: true
    },

    recipientType: {
      type: String,
      enum: ['user', 'club', 'lga', 'all_lga_admins', 'all_clubs', 'all_players'],
      required: true
    },

    recipientUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },

    recipientClub: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Club',
      default: null
    },

    recipientLga: {
      type: String,
      trim: true,
      default: null
    },

    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180
    },

    body: {
      type: String,
      required: true,
      maxlength: 10000
    },

    readBy: [{
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      readAt: Date
    }],

    archived: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

schema.index({ sender: 1, createdAt: -1 });
schema.index({ recipientUser: 1, createdAt: -1 });
schema.index({ recipientClub: 1, createdAt: -1 });
schema.index({ recipientLga: 1, createdAt: -1 });

export default mongoose.model('Message', schema);