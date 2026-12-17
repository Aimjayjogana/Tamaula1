
import mongoose from 'mongoose';
import { Router } from 'express';
import { protect, allow } from '../middleware/auth.js';

import Club from '../models/Club.js';
import Player from '../models/Player.js';
import Competition from '../models/Competition.js';
import CompetitionRegistration from '../models/CompetitionRegistration.js';
import Transfer from '../models/Transfer.js';
import Match from '../models/Match.js';
import { getSubscriptionPricing } from '../utils/settings.js';
import { clubSuspensions, suspendedForMatch } from '../utils/discipline.js';

const r = Router();

const own = (req) => req.user.club;

// ======================================
// CLUB SUBSCRIPTION PROTECTION
// ======================================

async function requireActiveSubscription(req, res, next) {
  try {
    if (!req.user.club) {
      return res.status(403).json({
        message: 'Your account is not linked to a club.'
      });
    }

    const club = await Club.findById(req.user.club)
      .select('status subscriptionStatus subscriptionExpiryDate');

    if (!club) {
      return res.status(404).json({
        message: 'Club profile not found.'
      });
    }

    // A rejected club must not keep using the platform.
    if (club.status === 'rejected') {
      return res.status(403).json({
        message: 'This club has been rejected. Contact tamaulateam@gmail.com for help.'
      });
    }

    const now = new Date();

    const subscriptionActive =
      club.subscriptionStatus === 'active' &&
      club.subscriptionExpiryDate &&
      new Date(club.subscriptionExpiryDate) > now;

    if (!subscriptionActive) {
      const expired =
        club.subscriptionStatus === 'active' &&
        club.subscriptionExpiryDate &&
        new Date(club.subscriptionExpiryDate) <= now;

      const pricing = await getSubscriptionPricing();

      return res.status(402).json({
        message: expired
          ? 'Your club subscription has expired. Renew your subscription to access your dashboard.'
          : 'Your club subscription is not active. Please complete your subscription payment to access your dashboard.',
        subscriptionRequired: true,
        subscriptionStatus: expired ? 'expired' : club.subscriptionStatus,
        subscriptionAmount: pricing.amount,
        subscriptionDurationMonths: pricing.durationMonths
      });
    }

    req.club = club;

    next();
  } catch (error) {
    next(error);
  }
}

// All club dashboard routes require authentication,
// club role and an active subscription.
r.use(protect, allow('club'), requireActiveSubscription);


// ======================================
// CLUB PROFILE
// ======================================

r.get('/profile', async (req, res, next) => {
  try {
    const club = await Club.findById(own(req))
      .select(
        'name slug lga homeGround logo description contactEmail contactPhone status subscriptionStatus subscriptionStartDate subscriptionExpiryDate'
      );

    if (!club) {
      return res.status(404).json({
        message: 'Club profile not found.'
      });
    }

    res.json(club);
  } catch (e) {
    next(e);
  }
});


// ======================================
// CLUB PLAYERS
// ======================================

r.get('/players', async (req, res, next) => {
  try {
    const players = await Player.find({ club: own(req) })
      .populate('user', 'email phone')
      .sort('fullName');

    res.json(players);
  } catch (e) {
    next(e);
  }
});


// APPROVE OR REJECT PLAYER

r.patch('/players/:id/decision', async (req, res, next) => {
  try {
    const { status } = req.body;

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({
        message: 'Invalid decision.'
      });
    }

    const player = await Player.findOneAndUpdate(
      {
        _id: req.params.id,
        club: own(req),
        status: 'pending'
      },
      { status },
      { new: true, runValidators: true }
    );

    if (!player) {
      return res.status(404).json({
        message: 'Pending player application not found.'
      });
    }

    res.json({
      message: `Player ${status} successfully.`,
      player
    });
  } catch (e) {
    next(e);
  }
});


// ======================================
// CLUB COMPETITIONS
// ======================================

r.get('/competitions', async (req, res, next) => {
  try {
    // A club only sees STATE competitions and the competitions of its own LGA.
    // Friendly competitions need no registration, so they are not listed here.
    const club = await Club.findById(own(req)).select('lga');

    const [competitions, registrations] = await Promise.all([
      Competition.find({
        status: 'active',
        format: { $ne: 'friendly' },
        $or: [
          { scope: 'STATE' },
          { scope: 'LGA', lga: club?.lga || null }
        ]
      }).sort('-startDate'),

      CompetitionRegistration.find({ club: own(req) })
        .populate('competition', 'name slug status')
        .sort('-createdAt')
    ]);

    res.json({
      competitions,
      registrations
    });
  } catch (e) {
    next(e);
  }
});


// REGISTER CLUB FOR COMPETITION

r.post('/competitions/:id/register', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Invalid competition ID.'
      });
    }

    const competition = await Competition.findOne({
      _id: req.params.id,
      status: 'active'
    });

    if (!competition) {
      return res.status(404).json({
        message: 'Active competition not found.'
      });
    }

    if (competition.format === 'friendly') {
      return res.status(400).json({
        message: 'Friendly matches do not need registration. An administrator schedules them.'
      });
    }

    const ownClub = await Club.findById(own(req)).select('lga status');

    if (
      competition.scope === 'LGA' &&
      String(competition.lga || '').trim().toLowerCase() !==
        String(ownClub?.lga || '').trim().toLowerCase()
    ) {
      return res.status(403).json({
        message: 'Your club is not eligible for this LGA competition.'
      });
    }

    if (
      competition.registrationDeadline &&
      new Date() > new Date(competition.registrationDeadline)
    ) {
      return res.status(400).json({
        message: 'The registration deadline for this competition has passed.'
      });
    }

    const existing = await CompetitionRegistration.findOne({
      competition: competition._id,
      club: own(req)
    });

    if (existing) {
      return res.status(409).json({
        message: 'Your club has already registered for this competition.',
        registration: existing
      });
    }

    // Competitions with a registration fee must be joined through the
    // payment flow, otherwise the fee could be bypassed.
    if (Number(competition.registrationFee) > 0) {
      return res.status(402).json({
        message: 'This competition has a registration fee. Please pay the fee to register.',
        paymentRequired: true,
        registrationFee: competition.registrationFee,
        currency: competition.currency || 'NGN'
      });
    }

    const registration = await CompetitionRegistration.create({
      competition: competition._id,
      club: own(req),
      paymentStatus: 'not_required'
    });

    res.status(201).json({
      message: 'Competition registration submitted successfully.',
      registration
    });
  } catch (e) {
    if (e.code === 11000) {
      return res.status(409).json({
        message: 'Your club has already registered for this competition.'
      });
    }

    next(e);
  }
});


// ======================================
// CLUB TRANSFERS
// ======================================

r.get('/transfers', async (req, res, next) => {
  try {
    const transfers = await Transfer.find({
      $or: [
        { fromClub: own(req) },
        { toClub: own(req) }
      ]
    })
      .populate('player', 'fullName profilePicture')
      .populate('fromClub toClub', 'name logo')
      .sort('-createdAt');

    res.json(transfers);
  } catch (e) {
    next(e);
  }
});


// APPROVE OR REJECT TRANSFER

r.patch('/transfers/:id/decision', async (req, res, next) => {
  try {
    const { decision } = req.body;

    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({
        message: 'Invalid decision.'
      });
    }

    const transfer = await Transfer.findById(req.params.id);

    if (!transfer) {
      return res.status(404).json({
        message: 'Transfer not found.'
      });
    }

    if (transfer.status !== 'pending') {
      return res.status(409).json({
        message: 'This transfer has already been processed.'
      });
    }

    const clubId = String(own(req));

    let decisionField;

    if (String(transfer.fromClub) === clubId) {
      decisionField = 'fromDecision';
    } else if (String(transfer.toClub) === clubId) {
      decisionField = 'toDecision';
    } else {
      return res.status(403).json({
        message: 'Your club is not involved in this transfer.'
      });
    }

    if (transfer[decisionField] !== 'pending') {
      return res.status(409).json({
        message: 'Your club has already submitted a decision.'
      });
    }

    transfer[decisionField] = decision;

    if (
      transfer.fromDecision === 'rejected' ||
      transfer.toDecision === 'rejected'
    ) {
      transfer.status = 'rejected';
    } else if (
      transfer.fromDecision === 'approved' &&
      transfer.toDecision === 'approved'
    ) {
      const player = await Player.findOne({
        _id: transfer.player,
        club: transfer.fromClub
      });

      if (!player) {
        return res.status(409).json({
          message: 'The player is no longer registered with the transferring club.'
        });
      }

      player.club = transfer.toClub;
      await player.save();

      transfer.status = 'approved';
    }

    await transfer.save();

    res.json({
      message: `Transfer ${decision} successfully.`,
      transfer
    });
  } catch (e) {
    next(e);
  }
});


// ======================================
// CLUB MATCHES
// ======================================

r.get('/matches', async (req, res, next) => {
  try {
    const matches = await Match.find({
      $or: [
        { homeClub: own(req) },
        { awayClub: own(req) }
      ]
    })
      .populate('homeClub', 'name logo')
      .populate('awayClub', 'name logo')
      .populate('competition', 'name slug')
      .populate('events.player', 'fullName jerseyNumber')
      .sort({ kickoff: 1 });

    res.json(matches);
  } catch (e) {
    next(e);
  }
});


// ======================================
// MATCH LINEUP
// ======================================

// ============================================
// SUSPENSIONS
// GET /api/club/suspensions            all currently suspended players
// GET /api/club/matches/:id/suspended  who cannot play in one match
// ============================================

r.get('/suspensions', async (req, res, next) => {
  try {
    res.json({ suspensions: await clubSuspensions(own(req)) });
  } catch (e) {
    next(e);
  }
});

r.get('/matches/:id/suspended', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid match ID.' });
    }

    const match = await Match.findOne({
      _id: req.params.id,
      $or: [{ homeClub: own(req) }, { awayClub: own(req) }]
    }).select('competition homeClub awayClub');

    if (!match) {
      return res.status(404).json({ message: 'Match not found for your club.' });
    }

    const blocked = await suspendedForMatch(match);

    res.json({
      suspended: blocked.filter(item => item.club === String(own(req)))
    });
  } catch (e) {
    next(e);
  }
});

r.put('/matches/:id/lineup', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Invalid match ID.'
      });
    }

    const match = await Match.findOne({
      _id: req.params.id,
      $or: [
        { homeClub: own(req) },
        { awayClub: own(req) }
      ]
    });

    if (!match) {
      return res.status(404).json({
        message: 'Match not found for your club.'
      });
    }

    if (match.status === 'completed') {
      return res.status(400).json({
        message: 'You cannot change the lineup of a completed match.'
      });
    }

    const submittedPlayers = req.body.players;

    if (!Array.isArray(submittedPlayers) || submittedPlayers.length === 0) {
      return res.status(400).json({
        message: 'Select at least one player.'
      });
    }

    if (submittedPlayers.length > 40) {
      return res.status(400).json({
        message: 'A lineup cannot contain more than 40 players.'
      });
    }

    const playerIds = submittedPlayers.map(item => item?.player);

    if (
      playerIds.some(id => !mongoose.isValidObjectId(id)) ||
      new Set(playerIds.map(String)).size !== playerIds.length
    ) {
      return res.status(400).json({
        message: 'Invalid or duplicate players in lineup.'
      });
    }

    const players = await Player.find({
      _id: { $in: playerIds },
      club: own(req),
      status: 'approved'
    }).select('_id');

    if (players.length !== playerIds.length) {
      return res.status(400).json({
        message: 'Lineup includes a player outside your approved roster.'
      });
    }

    // Suspended players cannot be selected.
    const blocked = await suspendedForMatch(match);
    const blockedIds = new Set(blocked.map(item => item.playerId));
    const selectedBlocked = players.filter(player => blockedIds.has(String(player._id)));

    if (selectedBlocked.length) {
      const named = await Player.find({ _id: { $in: selectedBlocked.map(p => p._id) } }).select('fullName');

      return res.status(422).json({
        message: `${named.map(p => p.fullName).join(', ')} ${named.length > 1 ? 'are' : 'is'} suspended for this match. Remove ${named.length > 1 ? 'them' : 'the player'} from the lineup.`,
        suspendedPlayers: selectedBlocked.map(p => String(p._id))
      });
    }

    const lineup = submittedPlayers.map(item => ({
      player: item.player,
      position: typeof item.position === 'string' ? item.position.trim().slice(0, 30) : '',
      isStarter: item.isStarter !== false
    }));

    match.lineups = (match.lineups || []).filter(
      item => String(item.club) !== String(own(req))
    );

    match.lineups.push({
      club: own(req),
      players: lineup
    });

    await match.save();

    res.json({
      message: 'Match lineup submitted successfully.',
      match
    });
  } catch (e) {
    next(e);
  }
});

export default r;
