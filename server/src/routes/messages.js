import { Router } from 'express';
import mongoose from 'mongoose';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';

import { protect, allow } from '../middleware/auth.js';
import Message from '../models/Message.js';
import User from '../models/User.js';
import {
  MESSAGING_ROLES,
  BROADCAST_AUDIENCES,
  getContacts,
  describeUsers,
  findAllowedRecipient,
  getBroadcastRecipients
} from '../utils/messagingRules.js';

const r = Router();

// Messaging is available to every dashboard. It is deliberately NOT behind
// the club subscription so a club can always contact the administrators.
r.use(protect, allow(...MESSAGING_ROLES));

// Limit how fast one account can send (per account, not per IP).
const sendLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => String(req.user._id),
  message: { message: 'You are sending messages too quickly. Please try again later.' }
});

const MAX_BROADCAST = 5000;

// Remove control characters but keep normal text and line breaks.
function cleanText(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);
}

function validateContent(body) {
  const text = cleanText(body?.body, 2000);
  const subject = cleanText(body?.subject, 120);

  if (!text) return { error: 'Write a message first.' };

  return { text, subject };
}

const DELETED_ACCOUNT = { id: null, name: 'Deleted account', role: null, label: '', avatar: '' };

// ---------------------------------------------------------
// WHO CAN I MESSAGE?   GET /api/messages/contacts?q=
// ---------------------------------------------------------
r.get('/contacts', async (req, res, next) => {
  try {
    res.json({
      contacts: await getContacts(req.user, { q: req.query.q }),
      broadcastAudiences: BROADCAST_AUDIENCES[req.user.role] || []
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// UNREAD COUNT   GET /api/messages/unread-count
// ---------------------------------------------------------
r.get('/unread-count', async (req, res, next) => {
  try {
    const count = await Message.countDocuments({
      recipient: req.user._id,
      readAt: null,
      deletedFor: { $ne: req.user._id }
    });

    res.json({ count });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// CONVERSATION LIST   GET /api/messages/conversations
// ---------------------------------------------------------
r.get('/conversations', async (req, res, next) => {
  try {
    const me = req.user._id;

    const rows = await Message.aggregate([
      {
        $match: {
          $or: [{ sender: me }, { recipient: me }],
          deletedFor: { $ne: me }
        }
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: { $cond: [{ $eq: ['$sender', me] }, '$recipient', '$sender'] },
          lastMessage: { $first: '$$ROOT' },
          unread: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$recipient', me] }, { $eq: ['$readAt', null] }] },
                1,
                0
              ]
            }
          }
        }
      },
      { $sort: { 'lastMessage.createdAt': -1 } },
      { $limit: 100 }
    ]);

    const users = await User.find({ _id: { $in: rows.map(row => row._id) } }).select('name role lga');
    const byId = new Map((await describeUsers(users)).map(user => [String(user.id), user]));

    res.json({
      conversations: rows.map(row => ({
        user: byId.get(String(row._id)) || DELETED_ACCOUNT,
        unread: row.unread,
        lastMessage: {
          id: row.lastMessage._id,
          body: row.lastMessage.body.slice(0, 140),
          subject: row.lastMessage.subject,
          fromMe: String(row.lastMessage.sender) === String(me),
          createdAt: row.lastMessage.createdAt
        }
      }))
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// ONE CONVERSATION   GET /api/messages/thread/:userId
// ---------------------------------------------------------
r.get('/thread/:userId', async (req, res, next) => {
  try {
    const me = req.user._id;

    if (!mongoose.isValidObjectId(req.params.userId)) {
      return res.status(400).json({ message: 'Invalid conversation.' });
    }

    const otherUser = await User.findById(req.params.userId).select('name role lga');
    const other = otherUser ? (await describeUsers([otherUser]))[0] : null;

    const messages = await Message.find({
      $or: [
        { sender: me, recipient: req.params.userId },
        { sender: req.params.userId, recipient: me }
      ],
      deletedFor: { $ne: me }
    })
      .sort({ createdAt: -1 })
      .limit(200);

    // Opening a conversation marks the incoming messages as read.
    await Message.updateMany(
      { sender: req.params.userId, recipient: me, readAt: null },
      { $set: { readAt: new Date() } }
    );

    res.json({
      user: other || DELETED_ACCOUNT,
      messages: messages.reverse().map(message => ({
        id: message._id,
        subject: message.subject,
        body: message.body,
        fromMe: String(message.sender) === String(me),
        broadcast: Boolean(message.broadcastId),
        createdAt: message.createdAt,
        readAt: message.readAt
      }))
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// SEND   POST /api/messages
// ---------------------------------------------------------
r.post('/', sendLimiter, async (req, res, next) => {
  try {
    const { recipientId } = req.body || {};

    if (typeof recipientId !== 'string' || !mongoose.isValidObjectId(recipientId)) {
      return res.status(400).json({ message: 'Choose who to send the message to.' });
    }

    const content = validateContent(req.body);

    if (content.error) return res.status(400).json({ message: content.error });

    const recipient = await findAllowedRecipient(req.user, recipientId);

    if (!recipient) {
      return res.status(403).json({ message: 'You cannot send a message to this account.' });
    }

    const message = await Message.create({
      sender: req.user._id,
      recipient: recipient._id,
      subject: content.subject,
      body: content.text
    });

    res.status(201).json({
      message: 'Message sent.',
      sent: { id: message._id, createdAt: message.createdAt }
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// BROADCAST   POST /api/messages/broadcast
// ---------------------------------------------------------
r.post('/broadcast', sendLimiter, async (req, res, next) => {
  try {
    const audience = String(req.body?.audience || '');
    const content = validateContent(req.body);

    if (content.error) return res.status(400).json({ message: content.error });

    const recipients = await getBroadcastRecipients(req.user, audience);

    if (!recipients) {
      return res.status(403).json({ message: 'You cannot send to that group.' });
    }

    const ids = [
      ...new Set(
        recipients.map(item => String(item._id)).filter(id => id !== String(req.user._id))
      )
    ];

    if (!ids.length) {
      return res.status(400).json({ message: 'There is nobody in that group yet.' });
    }

    if (ids.length > MAX_BROADCAST) {
      return res.status(400).json({ message: 'That group is too large for one broadcast.' });
    }

    const broadcastId = crypto.randomUUID();

    await Message.insertMany(
      ids.map(id => ({
        sender: req.user._id,
        recipient: id,
        subject: content.subject,
        body: content.text,
        broadcastId
      })),
      { ordered: false }
    );

    res.status(201).json({ message: `Message sent to ${ids.length} people.`, recipients: ids.length });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// DELETE A CONVERSATION FROM MY VIEW   DELETE /api/messages/thread/:userId
// ---------------------------------------------------------
r.delete('/thread/:userId', async (req, res, next) => {
  try {
    const me = req.user._id;

    if (!mongoose.isValidObjectId(req.params.userId)) {
      return res.status(400).json({ message: 'Invalid conversation.' });
    }

    await Message.updateMany(
      {
        $or: [
          { sender: me, recipient: req.params.userId },
          { sender: req.params.userId, recipient: me }
        ]
      },
      { $addToSet: { deletedFor: me } }
    );

    res.json({ message: 'Conversation removed.' });
  } catch (error) {
    next(error);
  }
});

export default r;
