import mongoose from 'mongoose';

/**
 * One direct message from one account to another.
 * Broadcasts are stored as one Message per recipient (same broadcastId),
 * so each person has their own read/deleted state.
 */
const schema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },

    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },

    subject: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ''
    },

    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000
    },

    readAt: {
      type: Date,
      default: null
    },

    // Set when the message was sent to a whole group.
    broadcastId: {
      type: String,
      default: null,
      index: true
    },

    // Users who removed this message from their own view.
    deletedFor: {
      type: [mongoose.Schema.Types.ObjectId],
      default: []
    }
  },
  { timestamps: true }
);

schema.index({ recipient: 1, readAt: 1 });
schema.index({ sender: 1, recipient: 1, createdAt: -1 });

export default mongoose.model('Message', schema);
