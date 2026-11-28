
import { Router } from 'express';
import mongoose from 'mongoose';

import { protect, allow } from '../middleware/auth.js';
import Match from '../models/Match.js';
import Player from '../models/Player.js';
import { calculateStandings } from '../utils/standings.js';

const r = Router();

const EVENT_TYPES = [
  'goal',
  'assist',
  'yellow_card',
  'red_card'
];

const MATCH_STATUSES = [
  'scheduled',
  'live',
  'completed',
  'postponed'
];

// ============================================
// HELPERS
// ============================================

function updateMatchScore(match) {
  let homeScore = 0;
  let awayScore = 0;

  for (const event of match.events) {
    if (event.type !== 'goal') continue;

    if (String(event.club) === String(match.homeClub)) {
      homeScore++;
    } else if (String(event.club) === String(match.awayClub)) {
      awayScore++;
    }
  }

  match.homeScore = homeScore;
  match.awayScore = awayScore;
}

async function recalculatePlayerStats(playerIds) {
  const ids = [
    ...new Set(
      playerIds
        .filter(Boolean)
        .map(id => String(id))
    )
  ];

  if (!ids.length) return;

  const validIds = ids.filter(id =>
    mongoose.Types.ObjectId.isValid(id)
  );

  if (!validIds.length) return;

  const objectIds = validIds.map(
    id => new mongoose.Types.ObjectId(id)
  );

  const matches = await Match.find({
    'events.player': { $in: objectIds }
  }).select('events');

  const totals = new Map();

  for (const id of validIds) {
    totals.set(id, {
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0
    });
  }

  for (const match of matches) {
    for (const event of match.events) {
      if (!event.player) continue;

      const playerId = String(event.player);
      const stats = totals.get(playerId);

      if (!stats) continue;

      if (event.type === 'goal') stats.goals++;
      if (event.type === 'assist') stats.assists++;
      if (event.type === 'yellow_card') stats.yellowCards++;
      if (event.type === 'red_card') stats.redCards++;
    }
  }

  await Promise.all(
    [...totals.entries()].map(([playerId, stats]) =>
      Player.findByIdAndUpdate(playerId, {
        $set: {
          'stats.goals': stats.goals,
          'stats.assists': stats.assists,
          'stats.yellowCards': stats.yellowCards,
          'stats.redCards': stats.redCards
        }
      })
    )
  );
}

async function validateEvent({ player, club, type, minute }, match) {
  if (!EVENT_TYPES.includes(type)) {
    return 'Invalid event type';
  }

  if (!mongoose.Types.ObjectId.isValid(player)) {
    return 'Select a valid player';
  }

  if (!mongoose.Types.ObjectId.isValid(club)) {
    return 'Select a valid club';
  }

  if (
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute > 130
  ) {
    return 'Match minute must be between 0 and 130';
  }

  const isPlayingClub =
    String(club) === String(match.homeClub) ||
    String(club) === String(match.awayClub);

  if (!isPlayingClub) {
    return 'The selected club is not playing in this match';
  }

  const selectedPlayer = await Player.findOne({
    _id: player,
    club,
    status: 'approved'
  });

  if (!selectedPlayer) {
    return 'Player not found, not approved, or not registered with the selected club';
  }

  return null;
}

async function getPopulatedMatch(matchId) {
  return Match.findById(matchId)
    .populate('homeClub', 'name logo')
    .populate('awayClub', 'name logo')
    .populate('competition', 'name season')
    .populate(
      'events.player',
      'fullName username profilePicture jerseyNumber'
    )
    .populate('events.club', 'name logo');
}

// ============================================
// GET ALL MATCHES
// GET /api/admin/matches
// ============================================

r.get('/', protect, allow('admin'), async (req, res, next) => {
  try {
    const matches = await Match.find()
      .populate('homeClub', 'name logo')
      .populate('awayClub', 'name logo')
      .populate('competition', 'name season')
      .sort({ kickoff: -1 });

    res.json(matches);
  } catch (error) {
    next(error);
  }
});

// ============================================
// GET ONE MATCH WITH EVENTS
// GET /api/admin/matches/:id
// ============================================

r.get('/:id', protect, allow('admin'), async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        message: 'Invalid match ID'
      });
    }

    const match = await getPopulatedMatch(req.params.id);

    if (!match) {
      return res.status(404).json({
        message: 'Match not found'
      });
    }

    res.json(match);
  } catch (error) {
    next(error);
  }
});

// ============================================
// UPDATE MATCH STATUS
// PATCH /api/admin/matches/:id/status
// ============================================

r.patch('/:id/status', protect, allow('admin'), async (req, res, next) => {
  try {
    const { status } = req.body;

    if (!MATCH_STATUSES.includes(status)) {
      return res.status(400).json({
        message: 'Invalid match status'
      });
    }

    const match = await Match.findById(req.params.id);

    if (!match) {
      return res.status(404).json({
        message: 'Match not found'
      });
    }

    match.status = status;

    await match.save();

    res.json({
      message: 'Match status updated successfully',
      match: await getPopulatedMatch(match._id)
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// ADD MATCH EVENT
// POST /api/admin/matches/:id/events
// ============================================

r.post('/:id/events', protect, allow('admin'), async (req, res, next) => {
  try {
    const {
      player,
      club,
      type,
      minute,
      notes
    } = req.body;

    const match = await Match.findById(req.params.id);

    if (!match) {
      return res.status(404).json({
        message: 'Match not found'
      });
    }

    const validationError = await validateEvent(
      { player, club, type, minute },
      match
    );

    if (validationError) {
      return res.status(400).json({
        message: validationError
      });
    }

    match.events.push({
      player,
      club,
      type,
      minute,
      notes: notes || ''
    });

    updateMatchScore(match);

    await match.save();

    await recalculatePlayerStats([player]);

    res.status(201).json({
      message: 'Match event recorded successfully',
      match: await getPopulatedMatch(match._id)
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// EDIT MATCH EVENT
// PATCH /api/admin/matches/:id/events/:eventId
// ============================================

r.patch('/:id/events/:eventId', protect, allow('admin'), async (req, res, next) => {
  try {
    const match = await Match.findById(req.params.id);

    if (!match) {
      return res.status(404).json({
        message: 'Match not found'
      });
    }

    const event = match.events.id(req.params.eventId);

    if (!event) {
      return res.status(404).json({
        message: 'Match event not found'
      });
    }

    const oldPlayerId = event.player
      ? String(event.player)
      : null;

    const updatedData = {
      player: req.body.player ?? String(event.player),
      club: req.body.club ?? String(event.club),
      type: req.body.type ?? event.type,
      minute: req.body.minute ?? event.minute,
      notes: req.body.notes ?? event.notes
    };

    const validationError = await validateEvent(
      updatedData,
      match
    );

    if (validationError) {
      return res.status(400).json({
        message: validationError
      });
    }

    event.player = updatedData.player;
    event.club = updatedData.club;
    event.type = updatedData.type;
    event.minute = updatedData.minute;
    event.notes = updatedData.notes;

    updateMatchScore(match);

    await match.save();

    await recalculatePlayerStats([
      oldPlayerId,
      updatedData.player
    ]);

    res.json({
      message: 'Match event updated successfully',
      match: await getPopulatedMatch(match._id)
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// DELETE MATCH EVENT
// DELETE /api/admin/matches/:id/events/:eventId
// ============================================

r.delete('/:id/events/:eventId', protect, allow('admin'), async (req, res, next) => {
  try {
    const match = await Match.findById(req.params.id);

    if (!match) {
      return res.status(404).json({
        message: 'Match not found'
      });
    }

    const event = match.events.id(req.params.eventId);

    if (!event) {
      return res.status(404).json({
        message: 'Match event not found'
      });
    }

    const playerId = event.player
      ? String(event.player)
      : null;

    event.deleteOne();

    updateMatchScore(match);

    await match.save();

    if (playerId) {
      await recalculatePlayerStats([playerId]);
    }

    res.json({
      message: 'Match event deleted successfully',
      match: await getPopulatedMatch(match._id)
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// COMPLETE MATCH
// Score is calculated from goal events
// PATCH /api/admin/matches/:id/complete
// ============================================

r.patch('/:id/complete', protect, allow('admin'), async (req, res, next) => {
  try {
    const match = await Match.findById(req.params.id);

    if (!match) {
      return res.status(404).json({
        message: 'Match not found'
      });
    }

    updateMatchScore(match);

    match.status = 'completed';

    await match.save();

    const standings = await calculateStandings(match.competition);

    res.json({
      message: 'Match completed successfully',
      match: await getPopulatedMatch(match._id),
      standings
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// LEGACY MANUAL SCORE UPDATE
// PATCH /api/admin/matches/:id/score
// ============================================

r.patch('/:id/score', protect, allow('admin'), async (req, res, next) => {
  try {
    const { homeScore, awayScore } = req.body;

    if (
      !Number.isInteger(homeScore) ||
      !Number.isInteger(awayScore) ||
      homeScore < 0 ||
      awayScore < 0
    ) {
      return res.status(400).json({
        message: 'Enter valid scores'
      });
    }

    const match = await Match.findById(req.params.id);

    if (!match) {
      return res.status(404).json({
        message: 'Match not found'
      });
    }

    match.homeScore = homeScore;
    match.awayScore = awayScore;
    match.status = 'completed';

    await match.save();

    res.json({
      message: 'Manual score updated. Individual goal events are not created by this operation.',
      match: await getPopulatedMatch(match._id),
      standings: await calculateStandings(match.competition)
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// PRIVATE CLUB-ONLY PREDICTION
// GET /api/admin/matches/:id/private-prediction
// ============================================

r.get('/:id/private-prediction', protect, allow('club'), async (req, res, next) => {
  try {
    const match = await Match.findById(req.params.id)
      .populate('homeClub awayClub', 'name');

    if (!match) {
      return res.status(404).json({
        message: 'Match not found'
      });
    }

    const clubId = String(req.user.club);

    if (
      clubId !== String(match.homeClub._id) &&
      clubId !== String(match.awayClub._id)
    ) {
      return res.status(403).json({
        message: 'This analysis is private to the two clubs playing this fixture'
      });
    }

    res.json({
      matchId: match._id,
      visibility: 'participating-clubs-only',
      notice: 'Baseline estimate only; not a trained or validated model.',
      prediction: 'insufficient-data',
      reason: 'A reliable model requires verified historical match data. No betting or wagering functionality is provided.'
    });
  } catch (error) {
    next(error);
  }
});

export default r;