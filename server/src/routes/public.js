
import mongoose from 'mongoose';
import { Router } from 'express';

import Club from '../models/Club.js';
import Player from '../models/Player.js';
import Competition from '../models/Competition.js';
import CompetitionRegistration from '../models/CompetitionRegistration.js';
import Match from '../models/Match.js';

import { calculateStandings } from '../utils/standings.js';
import { getSubscriptionPricing } from '../utils/settings.js';
import { publicDiscipline } from '../utils/discipline.js';

const r = Router();

// ============================================
// PUBLIC COMPETITION HELPERS
// ============================================

// Public endpoints must only expose STATE competitions.
const publicCompetitionFilter = {
  scope: 'STATE',
  status: { $ne: 'draft' }
};

async function findPublicCompetition(identifier) {
  if (!identifier) return null;

  let competition = null;

  if (mongoose.isValidObjectId(identifier)) {
    competition = await Competition.findOne({
      _id: identifier,
      ...publicCompetitionFilter
    });
  }

  if (!competition) {
    competition = await Competition.findOne({
      slug: identifier.toLowerCase(),
      ...publicCompetitionFilter
    });
  }

  return competition;
}

// ============================================
// PUBLIC OVERVIEW
// ============================================

r.get('/overview', async (req, res, next) => {
  try {
    const publicCompetitions = await Competition.find(
      publicCompetitionFilter
    ).select('_id');

    const competitionIds = publicCompetitions.map(item => item._id);

    const [
      clubs,
      players,
      competitions,
      matches
    ] = await Promise.all([
      Club.countDocuments({ status: 'approved' }),

      Player.countDocuments({ status: 'approved' }),

      Competition.countDocuments({
        ...publicCompetitionFilter,
        status: 'active'
      }),

      Match.countDocuments({
        competition: { $in: competitionIds },
        status: 'scheduled'
      })
    ]);

    res.json({
      clubs,
      players,
      competitions,
      upcomingMatches: matches
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// PUBLIC CLUBS
// ============================================

r.get('/clubs', async (req, res, next) => {
  try {
    const clubs = await Club.find({
      status: 'approved'
    })
      .select('name lga homeGround logo description')
      .sort('name');

    res.json(clubs);
  } catch (error) {
    next(error);
  }
});

// ============================================
// PUBLIC PLAYERS
// ============================================

r.get('/players', async (req, res, next) => {
  try {
    const players = await Player.find({
      status: 'approved'
    })
      .populate('club', 'name logo')
      .select(
        'fullName position jerseyNumber profilePicture club stats'
      )
      .sort('fullName');

    res.json(players);
  } catch (error) {
    next(error);
  }
});

// ============================================
// PUBLIC STATE COMPETITIONS ONLY
// GET /api/public/competitions
// ============================================

r.get('/competitions', async (req, res, next) => {
  try {
    const competitions = await Competition.find(
      publicCompetitionFilter
    )
      .sort('-startDate');

    res.json(competitions);
  } catch (error) {
    next(error);
  }
});

// ============================================
// INDIVIDUAL STATE COMPETITION
// GET /api/public/competitions/:slug
// ============================================

r.get('/competitions/:slug', async (req, res, next) => {
  try {
    const competition = await findPublicCompetition(
      req.params.slug
    );

    if (!competition) {
      return res.status(404).json({
        message: 'Competition not found'
      });
    }

    res.json(competition);
  } catch (error) {
    next(error);
  }
});

// ============================================
// STATE COMPETITION PARTICIPATING CLUBS
// ============================================

r.get('/competitions/:slug/clubs', async (req, res, next) => {
  try {
    const competition = await findPublicCompetition(
      req.params.slug
    );

    if (!competition) {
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
  } catch (error) {
    next(error);
  }
});

// ============================================
// STATE COMPETITION STANDINGS
// ============================================

r.get('/competitions/:slug/standings', async (req, res, next) => {
  try {
    const competition = await findPublicCompetition(
      req.params.slug
    );

    if (!competition) {
      return res.status(404).json({
        message: 'Competition not found'
      });
    }

    const standings = await calculateStandings(
      competition._id
    );

    res.json(standings);
  } catch (error) {
    next(error);
  }
});

// ============================================
// STATE COMPETITION TOP SCORERS
// ============================================

r.get('/competitions/:slug/top-scorers', async (req, res, next) => {
  try {
    const competition = await findPublicCompetition(
      req.params.slug
    );

    if (!competition) {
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
  } catch (error) {
    next(error);
  }
});

// ============================================
// STATE COMPETITION FIXTURES AND RESULTS
// ============================================

r.get('/competitions/:slug/matches', async (req, res, next) => {
  try {
    const competition = await findPublicCompetition(
      req.params.slug
    );

    if (!competition) {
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
      .populate('events.player', 'fullName jerseyNumber')
      .sort({ kickoff: 1 });

    res.json(matches);
  } catch (error) {
    next(error);
  }
});

// ============================================
// DISCIPLINE: CARDS AND CURRENT SUSPENSIONS
// GET /api/public/competitions/:slug/discipline
// ============================================

r.get('/competitions/:slug/discipline', async (req, res, next) => {
  try {
    const competition = await findPublicCompetition(req.params.slug);

    if (!competition) {
      return res.status(404).json({ message: 'Competition not found' });
    }

    res.json(await publicDiscipline(competition._id));
  } catch (error) {
    next(error);
  }
});

// ============================================
// ALL PUBLIC MATCHES
// STATE COMPETITIONS ONLY
// ============================================

r.get('/matches', async (req, res, next) => {
  try {
    const competitions = await Competition.find(
      publicCompetitionFilter
    ).select('_id');

    const competitionIds = competitions.map(
      competition => competition._id
    );

    const matches = await Match.find({
      competition: { $in: competitionIds }
    })
      .populate('homeClub', 'name logo')
      .populate('awayClub', 'name logo')
      .populate('competition', 'name slug')
      .populate('events.player', 'fullName jerseyNumber')
      .sort('kickoff')
      .limit(100);

    res.json(matches);
  } catch (error) {
    next(error);
  }
});

// ============================================
// LEGACY STANDINGS ROUTE
// STATE COMPETITIONS ONLY
// ============================================

r.get('/standings/:competitionId', async (req, res, next) => {
  try {
    const competition = await findPublicCompetition(
      req.params.competitionId
    );

    if (!competition) {
      return res.status(404).json({
        message: 'Competition not found'
      });
    }

    const standings = await calculateStandings(
      competition._id
    );

    res.json(standings);
  } catch (error) {
    next(error);
  }
});

// ============================================
// CURRENT CLUB SUBSCRIPTION PRICE
// GET /api/public/pricing
// Shown on the registration page. Set by the Super Admin.
// ============================================

r.get('/pricing', async (req, res, next) => {
  try {
    const pricing = await getSubscriptionPricing();

    res.set('Cache-Control', 'no-store');
    res.json({
      subscription: {
        amount: pricing.amount,
        currency: pricing.currency,
        durationMonths: pricing.durationMonths
      }
    });
  } catch (error) {
    next(error);
  }
});

export default r;
