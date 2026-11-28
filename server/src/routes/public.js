
import mongoose from 'mongoose';
import { Router } from 'express';

import Club from '../models/Club.js';
import Player from '../models/Player.js';
import Competition from '../models/Competition.js';
import CompetitionRegistration from '../models/CompetitionRegistration.js';
import Match from '../models/Match.js';

import { calculateStandings } from '../utils/standings.js';

const r = Router();

/* =====================================================
   HELPER: FIND COMPETITION BY SLUG OR MONGODB ID
===================================================== */

async function findCompetition(slug) {
  if (mongoose.isValidObjectId(slug)) {
    const competition = await Competition.findById(slug);
    if (competition) return competition;
  }

  return Competition.findOne({
    slug: slug.toLowerCase()
  });
}

/* =====================================================
   PUBLIC OVERVIEW
===================================================== */

r.get('/overview', async (req, res, next) => {
  try {
    const [clubs, players, competitions, matches] = await Promise.all([
      Club.countDocuments({ status: 'approved' }),
      Player.countDocuments({ status: 'approved' }),
      Competition.countDocuments({ status: 'active' }),
      Match.countDocuments({ status: 'scheduled' })
    ]);

    res.json({
      clubs,
      players,
      competitions,
      upcomingMatches: matches
    });
  } catch (e) {
    next(e);
  }
});

/* =====================================================
   PUBLIC CLUBS
===================================================== */

r.get('/clubs', async (req, res, next) => {
  try {
    res.json(
      await Club.find({ status: 'approved' })
        .select('name lga homeGround logo description')
        .sort('name')
    );
  } catch (e) {
    next(e);
  }
});

/* =====================================================
   PUBLIC PLAYERS
===================================================== */

r.get('/players', async (req, res, next) => {
  try {
    res.json(
      await Player.find({ status: 'approved' })
        .populate('club', 'name logo')
        .select('fullName position jerseyNumber profilePicture club stats')
        .sort('fullName')
    );
  } catch (e) {
    next(e);
  }
});

/* =====================================================
   ALL PUBLIC COMPETITIONS
===================================================== */

r.get('/competitions', async (req, res, next) => {
  try {
    res.json(
      await Competition.find({
        status: { $ne: 'draft' }
      }).sort('-startDate')
    );
  } catch (e) {
    next(e);
  }
});

/* =====================================================
   INDIVIDUAL COMPETITION DETAILS
   GET /api/public/competitions/:slug
===================================================== */

r.get('/competitions/:slug', async (req, res, next) => {
  try {
    const competition = await findCompetition(req.params.slug);

    if (!competition || competition.status === 'draft') {
      return res.status(404).json({
        message: 'Competition not found'
      });
    }

    res.json(competition);
  } catch (e) {
    next(e);
  }
});

/* =====================================================
   COMPETITION PARTICIPATING CLUBS
   Only approved registrations are displayed.
===================================================== */

r.get('/competitions/:slug/clubs', async (req, res, next) => {
  try {
    const competition = await findCompetition(req.params.slug);

    if (!competition || competition.status === 'draft') {
      return res.status(404).json({
        message: 'Competition not found'
      });
    }

    const registrations = await CompetitionRegistration.find({
      competition: competition._id,
      status: 'approved'
    })
      .populate({
        path: 'club',
        select: 'name logo lga homeGround description status'
      })
      .sort({ createdAt: 1 });

    const clubs = registrations
      .filter(registration => registration.club)
      .map(registration => registration.club)
      .filter(club => club.status === 'approved');

    res.json(clubs);
  } catch (e) {
    next(e);
  }
});

/* =====================================================
   COMPETITION STANDINGS
   GET /api/public/competitions/:slug/standings
===================================================== */

r.get('/competitions/:slug/standings', async (req, res, next) => {
  try {
    const competition = await findCompetition(req.params.slug);

    if (!competition || competition.status === 'draft') {
      return res.status(404).json({
        message: 'Competition not found'
      });
    }

    const standings = await calculateStandings(competition._id);

    res.json(standings);
  } catch (e) {
    next(e);
  }
});

/* =====================================================
   COMPETITION TOP SCORERS
   Counts goals from completed matches in this competition.
===================================================== */

r.get('/competitions/:slug/top-scorers', async (req, res, next) => {
  try {
    const competition = await findCompetition(req.params.slug);

    if (!competition || competition.status === 'draft') {
      return res.status(404).json({
        message: 'Competition not found'
      });
    }

    const matches = await Match.find({
      competition: competition._id,
      status: 'completed'
    })
      .select('events')
      .populate({
        path: 'events.player',
        select: 'fullName username profilePicture position status club'
      })
      .populate({
        path: 'events.club',
        select: 'name logo'
      });

    const scorers = new Map();

    for (const match of matches) {
      for (const event of match.events || []) {
        if (event.type !== 'goal' || !event.player) {
          continue;
        }

        const player = event.player;

        // Only approved players appear publicly.
        if (player.status !== 'approved') {
          continue;
        }

        const playerId = String(player._id);

        if (!scorers.has(playerId)) {
          scorers.set(playerId, {
            player: {
              _id: player._id,
              fullName: player.fullName,
              username: player.username,
              profilePicture: player.profilePicture,
              position: player.position
            },
            club: event.club || player.club || null,
            goals: 0
          });
        }

        scorers.get(playerId).goals += 1;
      }
    }

    const results = [...scorers.values()]
      .sort((a, b) =>
        b.goals - a.goals ||
        a.player.fullName.localeCompare(b.player.fullName)
      )
      .map((scorer, index) => ({
        rank: index + 1,
        ...scorer
      }));

    res.json(results);
  } catch (e) {
    next(e);
  }
});

/* =====================================================
   COMPETITION FIXTURES AND RESULTS
===================================================== */

r.get('/competitions/:slug/matches', async (req, res, next) => {
  try {
    const competition = await findCompetition(req.params.slug);

    if (!competition || competition.status === 'draft') {
      return res.status(404).json({
        message: 'Competition not found'
      });
    }

    const matches = await Match.find({
      competition: competition._id
    })
      .populate('homeClub', 'name logo')
      .populate('awayClub', 'name logo')
      .populate('competition', 'name slug')
      .sort({ kickoff: 1 });

    res.json(matches);
  } catch (e) {
    next(e);
  }
});

/* =====================================================
   ALL PUBLIC MATCHES
===================================================== */

r.get('/matches', async (req, res, next) => {
  try {
    res.json(
      await Match.find()
        .populate('homeClub', 'name logo')
        .populate('awayClub', 'name logo')
        .populate('competition', 'name slug')
        .sort('kickoff')
        .limit(100)
    );
  } catch (e) {
    next(e);
  }
});

/* =====================================================
   LEGACY STANDINGS ROUTE
   Keeps existing frontend requests working.
===================================================== */

r.get('/standings/:competitionId', async (req, res, next) => {
  try {
    const standings = await calculateStandings(
      req.params.competitionId
    );

    res.json(standings);
  } catch (e) {
    next(e);
  }
});

export default r;
