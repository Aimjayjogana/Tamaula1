
import { Router } from 'express';
import { protect, allow } from '../middleware/auth.js';

import Club from '../models/Club.js';
import Player from '../models/Player.js';
import Competition from '../models/Competition.js';
import CompetitionRegistration from '../models/CompetitionRegistration.js';
import Transfer from '../models/Transfer.js';
import Match from '../models/Match.js';

const r = Router();

r.use(protect, allow('club'));

const own = (req) => req.user.club;

// GET CLUB PROFILE — includes the club logo
r.get('/profile', async (req, res, next) => {
  try {
    const club = await Club.findById(own(req))
      .select('name slug lga homeGround logo description contactEmail contactPhone status');

    if (!club) {
      return res.status(404).json({ message: 'Club profile not found.' });
    }

    res.json(club);
  } catch (e) {
    next(e);
  }
});

// PLAYERS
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

r.patch('/players/:id/decision', async (req, res, next) => {
  try {
    const status = req.body.status;

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Invalid decision' });
    }

    const player = await Player.findOneAndUpdate(
      { _id: req.params.id, club: own(req), status: 'pending' },
      { status },
      { new: true }
    );

    if (!player) {
      return res.status(404).json({ message: 'Pending player application not found.' });
    }

    res.json(player);
  } catch (e) {
    next(e);
  }
});

// COMPETITIONS
r.get('/competitions', async (req, res, next) => {
  try {
    const [competitions, registrations] = await Promise.all([
      Competition.find({ status: 'active' }),
      CompetitionRegistration.find({ club: own(req) })
        .populate('competition', 'name')
    ]);

    res.json({ competitions, registrations });
  } catch (e) {
    next(e);
  }
});

r.post('/competitions/:id/register', async (req, res, next) => {
  try {
    const registration = await CompetitionRegistration.create({
      competition: req.params.id,
      club: own(req)
    });

    res.status(201).json(registration);
  } catch (e) {
    next(e);
  }
});

// TRANSFERS
r.get('/transfers', async (req, res, next) => {
  try {
    const transfers = await Transfer.find({
      $or: [{ fromClub: own(req) }, { toClub: own(req) }]
    })
      .populate('player', 'fullName profilePicture')
      .populate('fromClub toClub', 'name logo');

    res.json(transfers);
  } catch (e) {
    next(e);
  }
});

r.patch('/transfers/:id/decision', async (req, res, next) => {
  try {
    const transfer = await Transfer.findById(req.params.id);

    if (!transfer) {
      return res.status(404).json({ message: 'Transfer not found' });
    }

    const decision = req.body.decision;

    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ message: 'Invalid decision' });
    }

    if (String(transfer.fromClub) === String(own(req))) {
      transfer.fromDecision = decision;
    } else if (String(transfer.toClub) === String(own(req))) {
      transfer.toDecision = decision;
    } else {
      return res.status(403).json({
        message: 'Not one of the clubs involved'
      });
    }

    if (
      transfer.fromDecision === 'rejected' ||
      transfer.toDecision === 'rejected'
    ) {
      transfer.status = 'rejected';
    } else if (
      transfer.fromDecision === 'approved' &&
      transfer.toDecision === 'approved'
    ) {
      transfer.status = 'approved';

      await Player.findByIdAndUpdate(transfer.player, {
        club: transfer.toClub
      });
    }

    await transfer.save();

    res.json(transfer);
  } catch (e) {
    next(e);
  }
});

// MATCHES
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
      .populate('competition', 'name');

    res.json(matches);
  } catch (e) {
    next(e);
  }
});

// MATCH LINEUP
r.put('/matches/:id/lineup', async (req, res, next) => {
  try {
    const match = await Match.findOne({
      _id: req.params.id,
      $or: [
        { homeClub: own(req) },
        { awayClub: own(req) }
      ]
    });

    if (!match) {
      return res.status(404).json({
        message: 'Match not found for your club'
      });
    }

    const submittedPlayers = req.body.players || [];

    const players = await Player.find({
      _id: { $in: submittedPlayers.map(x => x.player) },
      club: own(req),
      status: 'approved'
    });

    if (players.length !== submittedPlayers.length) {
      return res.status(400).json({
        message: 'Lineup includes a player outside your approved roster'
      });
    }

    match.lineups = match.lineups.filter(
      x => String(x.club) !== String(own(req))
    );

    match.lineups.push({
      club: own(req),
      players: submittedPlayers
    });

    await match.save();

    res.json(match);
  } catch (e) {
    next(e);
  }
});

export default r;