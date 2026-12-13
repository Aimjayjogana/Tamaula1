
import express from 'express';
import mongoose from 'mongoose';

import Transfer from '../models/Transfer.js';
import Player from '../models/Player.js';
import Club from '../models/Club.js';

import { protect, allow } from '../middleware/auth.js';
import { getSubscriptionPricing } from '../utils/settings.js';

const router = express.Router();

/*
|--------------------------------------------------------------------------
| Subscription helper
|--------------------------------------------------------------------------
*/

async function getActiveClub(clubId) {
  if (!clubId || !mongoose.Types.ObjectId.isValid(clubId)) {
    return null;
  }

  const club = await Club.findById(clubId);

  if (!club) return null;

  const active =
    club.subscriptionStatus === 'active' &&
    club.subscriptionExpiryDate &&
    new Date(club.subscriptionExpiryDate) > new Date();

  return active ? club : null;
}

async function requireActiveSubscription(req, res, next) {
  try {
    const club = await getActiveClub(req.user?.club);

    if (!club) {
      const pricing = await getSubscriptionPricing();

      return res.status(402).json({
        message: 'An active subscription is required to access transfers.',
        subscriptionRequired: true,
        subscriptionAmount: pricing.amount,
        subscriptionDurationMonths: pricing.durationMonths
      });
    }

    req.club = club;
    next();
  } catch (error) {
    console.error('Transfers error:', error);
    res.status(500).json({ message: 'Unable to complete this request. Please try again.' });
  }
}

/*
|--------------------------------------------------------------------------
| All routes require an authenticated club with an active subscription
|--------------------------------------------------------------------------
*/

router.use(protect, allow('club'), requireActiveSubscription);

/*
|--------------------------------------------------------------------------
| GET TRANSFERS
| Only show transfers involving the logged-in club
|--------------------------------------------------------------------------
*/

router.get('/', async (req, res) => {
  try {
    const clubId = req.club._id;

    const transfers = await Transfer.find({
      $or: [
        { fromClub: clubId },
        { toClub: clubId }
      ]
    })
      .populate('player')
      .populate('fromClub', 'name logo')
      .populate('toClub', 'name logo')
      .sort({ createdAt: -1 });

    res.json(transfers);
  } catch (error) {
    console.error('Transfers error:', error);
    res.status(500).json({ message: 'Unable to complete this request. Please try again.' });
  }
});

/*
|--------------------------------------------------------------------------
| CREATE TRANSFER REQUEST
| Only the player's current club can request a transfer
|--------------------------------------------------------------------------
*/

router.post('/', async (req, res) => {
  try {
    const { player, toClub, reason } = req.body;

    if (!player || !toClub) {
      return res.status(400).json({
        message: 'Player and destination club are required.'
      });
    }

    if (
      !mongoose.Types.ObjectId.isValid(player) ||
      !mongoose.Types.ObjectId.isValid(toClub)
    ) {
      return res.status(400).json({
        message: 'Invalid player or destination club.'
      });
    }

    const fromClub = req.club._id;

    if (String(fromClub) === String(toClub)) {
      return res.status(400).json({
        message: 'Player is already registered with this club.'
      });
    }

    const destinationClub = await getActiveClub(toClub);

    if (!destinationClub) {
      return res.status(400).json({
        message: 'The destination club must have an active subscription.'
      });
    }

    const playerRecord = await Player.findById(player);

    if (!playerRecord) {
      return res.status(404).json({
        message: 'Player not found.'
      });
    }

    if (String(playerRecord.club) !== String(fromClub)) {
      return res.status(403).json({
        message: 'You can only request transfers for players registered with your club.'
      });
    }

    if (playerRecord.status !== 'approved') {
      return res.status(400).json({
        message: 'Only approved players can be transferred.'
      });
    }

    const existingRequest = await Transfer.findOne({
      player,
      status: 'pending'
    });

    if (existingRequest) {
      return res.status(409).json({
        message: 'This player already has a pending transfer request.'
      });
    }

    const transfer = await Transfer.create({
      player,
      fromClub,
      toClub,
      reason,
      fromDecision: 'approved',
      toDecision: 'pending',
      status: 'pending'
    });

    const populatedTransfer = await Transfer.findById(transfer._id)
      .populate('player')
      .populate('fromClub', 'name logo')
      .populate('toClub', 'name logo');

    res.status(201).json({
      message: 'Transfer request sent successfully. Awaiting destination club approval.',
      transfer: populatedTransfer
    });
  } catch (error) {
    console.error('Transfer request error:', error);
    res.status(error?.name === 'ValidationError' ? 400 : 500).json({
      message: error?.name === 'ValidationError'
        ? 'The transfer request is not valid.'
        : 'Unable to complete this request. Please try again.'
    });
  }
});

/*
|--------------------------------------------------------------------------
| DESTINATION CLUB APPROVAL / REJECTION
|--------------------------------------------------------------------------
*/

router.patch('/:id/decision', async (req, res) => {
  try {
    const { decision } = req.body;

    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({
        message: 'Decision must be approved or rejected.'
      });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        message: 'Invalid transfer ID.'
      });
    }

    const transfer = await Transfer.findById(req.params.id);

    if (!transfer) {
      return res.status(404).json({
        message: 'Transfer request not found.'
      });
    }

    // Only the destination club can make this decision.
    if (String(transfer.toClub) !== String(req.club._id)) {
      return res.status(403).json({
        message: 'Only the destination club can approve or reject this transfer.'
      });
    }

    if (transfer.status !== 'pending') {
      return res.status(400).json({
        message: 'This transfer has already been completed or rejected.'
      });
    }

    // Confirm the requesting club still has an active subscription.
    const requestingClub = await getActiveClub(transfer.fromClub);

    if (!requestingClub) {
      return res.status(400).json({
        message: 'The requesting club does not have an active subscription.'
      });
    }

    if (decision === 'rejected') {
      transfer.toDecision = 'rejected';
      transfer.status = 'rejected';

      await transfer.save();

      return res.json({
        message: 'Transfer request rejected.',
        transfer
      });
    }

    const player = await Player.findById(transfer.player);

    if (!player) {
      return res.status(404).json({
        message: 'Player not found.'
      });
    }

    // Ensure the player has not changed clubs since the request.
    if (String(player.club) !== String(transfer.fromClub)) {
      return res.status(409).json({
        message: 'The player is no longer registered with the requesting club.'
      });
    }

    transfer.toDecision = 'approved';

    // Both clubs must approve before the transfer is completed.
    if (
      transfer.fromDecision === 'approved' &&
      transfer.toDecision === 'approved'
    ) {
      player.club = transfer.toClub;

      await player.save();

      transfer.status = 'approved';
    }

    await transfer.save();

    const populatedTransfer = await Transfer.findById(transfer._id)
      .populate('player')
      .populate('fromClub', 'name logo')
      .populate('toClub', 'name logo');

    res.json({
      message: transfer.status === 'approved'
        ? 'Transfer approved successfully. Player registration has been updated.'
        : 'Destination club approval recorded.',
      transfer: populatedTransfer
    });
  } catch (error) {
    console.error('Transfers error:', error);
    res.status(500).json({ message: 'Unable to complete this request. Please try again.' });
  }
});

export default router;
