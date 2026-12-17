import { Router } from 'express';
import mongoose from 'mongoose';
import crypto from 'crypto';

import { protect, allow } from '../middleware/auth.js';
import Club from '../models/Club.js';
import Payment from '../models/Payment.js';
import Message from '../models/Message.js';
import User from '../models/User.js';
import { getSubscriptionPricing, formatNaira } from '../utils/settings.js';
import { sendMail, brandedEmail } from '../utils/mailer.js';

/* =========================================================
   MANUAL SUBSCRIPTION PAYMENTS (Super Admin)
   For clubs that pay by cash, bank transfer or POS, or that the
   Super Admin wants to activate for free.

   GET  /api/admin/subscriptions/clubs
   POST /api/admin/subscriptions/clubs/:id/mark-paid
   POST /api/admin/subscriptions/clubs/:id/undo
========================================================= */

const r = Router();
r.use(protect, allow('super_admin'));

const METHODS = ['cash', 'bank_transfer', 'pos', 'complimentary', 'other'];
const METHOD_LABELS = {
  cash: 'cash',
  bank_transfer: 'bank transfer',
  pos: 'POS',
  complimentary: 'complimentary (free)',
  other: 'other'
};

const escapeRegex = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const clean = (value, max) => String(value ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, max);

function stateOf(club, now = new Date()) {
  const expiry = club.subscriptionExpiryDate ? new Date(club.subscriptionExpiryDate) : null;

  if (club.subscriptionStatus === 'active' && expiry && expiry > now) return 'active';
  if (expiry) return 'expired';
  return 'unpaid';
}

function startFor(club, now) {
  const expiry = club.subscriptionExpiryDate ? new Date(club.subscriptionExpiryDate) : null;
  const active = club.subscriptionStatus === 'active' && expiry && expiry > now;
  return { active, start: active ? expiry : now };
}

/* ---------------------------------------------------------
   LIST: every approved club with its subscription state
--------------------------------------------------------- */
r.get('/clubs', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
    const filter = { status: 'approved' };

    if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };

    const clubs = await Club.find(filter)
      .select('name logo lga subscriptionStatus subscriptionStartDate subscriptionExpiryDate')
      .sort('name')
      .limit(500);

    const ids = clubs.map(club => club._id);

    // Latest successful subscription payment of each club.
    const latest = await Payment.aggregate([
      { $match: { club: { $in: ids }, purpose: { $in: ['subscription', null] }, status: 'success' } },
      { $sort: { paidAt: -1, createdAt: -1 } },
      {
        $group: {
          _id: '$club',
          paymentId: { $first: '$_id' },
          provider: { $first: '$provider' },
          method: { $first: '$manualMethod' },
          amount: { $first: '$amount' },
          paidAt: { $first: '$paidAt' },
          recordedByName: { $first: '$recordedByName' }
        }
      }
    ]);

    const byClub = new Map(latest.map(item => [String(item._id), item]));
    const now = new Date();

    const rows = clubs.map(club => {
      const last = byClub.get(String(club._id));

      return {
        _id: club._id,
        name: club.name,
        logo: club.logo || '',
        lga: club.lga,
        state: stateOf(club, now),
        expiryDate: club.subscriptionExpiryDate || null,
        lastPayment: last
          ? {
              provider: last.provider || 'paystack',
              method: last.method || null,
              amount: (last.amount || 0) / 100,
              paidAt: last.paidAt,
              recordedByName: last.recordedByName || null
            }
          : null,
        canUndo: Boolean(last && last.provider === 'manual')
      };
    });

    const wanted = typeof req.query.state === 'string' ? req.query.state : '';
    const visible = ['active', 'expired', 'unpaid'].includes(wanted) ? rows.filter(row => row.state === wanted) : rows;

    res.json({
      clubs: visible,
      counts: {
        all: rows.length,
        active: rows.filter(row => row.state === 'active').length,
        expired: rows.filter(row => row.state === 'expired').length,
        unpaid: rows.filter(row => row.state === 'unpaid').length
      }
    });
  } catch (error) {
    next(error);
  }
});

/* ---------------------------------------------------------
   MARK AS PAID
   body: { months?, amount?, method, note? }
   amount is in naira (0 allowed for complimentary access)
--------------------------------------------------------- */
r.post('/clubs/:id/mark-paid', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid club.' });
    }

    const club = await Club.findById(req.params.id);

    if (!club) return res.status(404).json({ message: 'Club not found.' });

    if (club.status !== 'approved') {
      return res.status(400).json({ message: 'Only approved clubs can be activated.' });
    }

    const body = req.body || {};
    const pricing = await getSubscriptionPricing();

    const method = String(body.method || '');

    if (!METHODS.includes(method)) {
      return res.status(400).json({ message: 'Choose how the club paid.' });
    }

    const months =
      body.months === undefined || body.months === null || body.months === ''
        ? pricing.durationMonths
        : Number(body.months);

    if (!Number.isInteger(months) || months < 1 || months > 36) {
      return res.status(400).json({ message: 'The period must be a whole number of months from 1 to 36.' });
    }

    let amountNaira =
      body.amount === undefined || body.amount === null || body.amount === ''
        ? method === 'complimentary'
          ? 0
          : pricing.amount
        : Number(body.amount);

    if (method === 'complimentary') amountNaira = 0;

    if (!Number.isFinite(amountNaira) || amountNaira < 0 || amountNaira > 10000000) {
      return res.status(400).json({ message: 'Enter an amount between 0 and 10,000,000 naira.' });
    }

    const amountKobo = Math.round(amountNaira * 100);

    if (Math.abs(amountKobo / 100 - amountNaira) > 1e-9) {
      return res.status(400).json({ message: 'The amount can have at most 2 decimal places.' });
    }

    if (method !== 'complimentary' && amountKobo === 0) {
      return res.status(400).json({ message: 'Enter the amount paid, or choose "Complimentary" for free access.' });
    }

    // Guard against a double click recording the same payment twice.
    const recent = await Payment.findOne({
      club: club._id,
      provider: 'manual',
      status: 'success',
      createdAt: { $gt: new Date(Date.now() - 15 * 1000) }
    });

    if (recent) {
      return res.status(409).json({ message: 'A payment was just recorded for this club. Refresh to see it.' });
    }

    const now = new Date();
    const { active, start } = startFor(club, now);
    const expiry = new Date(start);
    expiry.setMonth(expiry.getMonth() + months);

    const payment = await Payment.create({
      club: club._id,
      user: club.manager,
      purpose: 'subscription',
      provider: 'manual',
      reference: `MANUAL-${crypto.randomUUID()}`,
      amount: amountKobo,
      currency: 'NGN',
      status: 'success',
      paidAt: now,
      subscriptionStartDate: start,
      subscriptionExpiryDate: expiry,
      subscriptionDurationMonths: months,
      manualMethod: method,
      note: clean(body.note, 300),
      recordedBy: req.user._id,
      recordedByName: req.user.name || req.user.email,
      previousStatus: club.subscriptionStatus,
      previousStartDate: club.subscriptionStartDate || undefined,
      previousExpiryDate: club.subscriptionExpiryDate || undefined
    });

    club.subscriptionStatus = 'active';
    if (!active) club.subscriptionStartDate = start;
    club.subscriptionExpiryDate = expiry;
    club.lastPaymentReference = payment.reference;
    await club.save();

    // Tell the club: in-app message + email (neither can fail the request).
    notifyClub(club, req.user, {
      title: 'Subscription activated',
      lines: [
        method === 'complimentary'
          ? 'The TAMAULA administrators have activated your club subscription at no charge.'
          : `Your ${METHOD_LABELS[method]} payment of ${formatNaira(amountKobo)} has been recorded by the TAMAULA administrators.`,
        `Your club is active until ${expiry.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.`
      ]
    });

    res.status(201).json({
      message: `${club.name} is now active until ${expiry.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.`,
      expiryDate: expiry,
      paymentId: payment._id
    });
  } catch (error) {
    next(error);
  }
});

/* ---------------------------------------------------------
   UNDO the latest manual payment (a mistake, a bounced transfer...)
   The club goes back exactly to how it was before that payment.
--------------------------------------------------------- */
r.post('/clubs/:id/undo', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid club.' });
    }

    const club = await Club.findById(req.params.id);

    if (!club) return res.status(404).json({ message: 'Club not found.' });

    const latest = await Payment.findOne({
      club: club._id,
      purpose: { $in: ['subscription', null] },
      status: 'success'
    }).sort({ paidAt: -1, createdAt: -1 });

    if (!latest || latest.provider !== 'manual') {
      return res.status(400).json({
        message: 'The most recent payment of this club was not recorded manually, so it cannot be undone here.'
      });
    }

    const reason = clean(req.body?.reason, 300);

    if (!reason) {
      return res.status(400).json({ message: 'Please give a short reason for undoing this payment.' });
    }

    latest.status = 'reversed';
    latest.reversedAt = new Date();
    latest.reversedByName = req.user.name || req.user.email;
    latest.reversalReason = reason;
    await latest.save();

    // Restore the club to how it was before this payment.
    club.subscriptionStatus = latest.previousStatus || 'pending';
    club.subscriptionStartDate = latest.previousStartDate || undefined;
    club.subscriptionExpiryDate = latest.previousExpiryDate || undefined;

    const before = await Payment.findOne({
      club: club._id,
      status: 'success',
      purpose: { $in: ['subscription', null] }
    }).sort({ paidAt: -1 });

    club.lastPaymentReference = before?.reference || undefined;
    await club.save();

    notifyClub(club, req.user, {
      title: 'Subscription payment reversed',
      lines: [
        'A payment recorded for your club was reversed by the TAMAULA administrators.',
        `Reason: ${reason}`,
        'If you think this is a mistake, please write to tamaulateam@gmail.com.'
      ]
    });

    res.json({ message: `The payment for ${club.name} was undone.` });
  } catch (error) {
    next(error);
  }
});

async function notifyClub(club, admin, { title, lines }) {
  try {
    const manager = await User.findById(club.manager).select('name email');

    if (!manager) return;

    await Message.create({
      sender: admin._id,
      recipient: manager._id,
      subject: title,
      body: lines.join('\n')
    });

    const { html, text } = brandedEmail({
      title,
      paragraphs: [`Hello ${manager.name},`, ...lines]
    });

    await sendMail({ to: manager.email, subject: `TAMAULA: ${title}`, html, text });
  } catch (error) {
    console.error('Club notification failed:', error.message);
  }
}

export default r;
