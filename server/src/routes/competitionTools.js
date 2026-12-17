import { Router } from 'express';
import mongoose from 'mongoose';

import Competition from '../models/Competition.js';
import CompetitionRegistration from '../models/CompetitionRegistration.js';
import Match from '../models/Match.js';
import Club from '../models/Club.js';

import { calculateStandings } from '../utils/standings.js';
import { parseFormatFields } from '../utils/competitionFormat.js';
import {
  FixtureError,
  generateLeagueFixtures,
  generateGroupFixtures,
  drawGroups,
  assignGroups,
  advanceKnockout,
  getChampion,
  matchWinner
} from '../utils/fixtures.js';

/**
 * Competition management shared by the Super Admin and LGA Admins.
 *
 * Mounted twice in server.js:
 *   /api/admin/competition-tools      (super_admin: every competition)
 *   /api/lga-admin/competition-tools  (lga_admin: only competitions of their own LGA)
 *
 * Authentication and role checks are done where it is mounted.
 */
export function createCompetitionToolsRouter() {
  const r = Router();

  // The competition filter that limits what the caller may touch.
  function accessFilter(user) {
    if (user.role === 'super_admin') return {};

    // LGA admins: only their own LGA competitions.
    return { scope: 'LGA', lga: String(user.lga || '').trim() };
  }

  async function loadCompetition(req, id) {
    if (!mongoose.isValidObjectId(id)) {
      throw new FixtureError('Invalid competition.', 400);
    }

    const competition = await Competition.findOne({ _id: id, ...accessFilter(req.user) });

    if (!competition) {
      throw new FixtureError('Competition not found.', 404);
    }

    return competition;
  }

  // Turns FixtureError into a clean JSON response.
  const handle = fn => async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (error) {
      if (error instanceof FixtureError) {
        return res.status(error.status).json({ message: error.message });
      }

      if (error?.name === 'ValidationError') {
        const first = Object.values(error.errors || {})[0];
        return res.status(400).json({ message: first?.message || 'Invalid data.' });
      }

      next(error);
    }
  };

  // ---------------------------------------------------------
  // LIST
  // ---------------------------------------------------------
  r.get('/', handle(async (req, res) => {
    const competitions = await Competition.find(accessFilter(req.user)).sort('-createdAt').lean();
    const ids = competitions.map(item => item._id);

    const [registrations, matches] = await Promise.all([
      CompetitionRegistration.aggregate([
        { $match: { competition: { $in: ids }, status: 'approved' } },
        { $group: { _id: '$competition', count: { $sum: 1 } } }
      ]),
      Match.aggregate([
        { $match: { competition: { $in: ids } } },
        {
          $group: {
            _id: '$competition',
            total: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } }
          }
        }
      ])
    ]);

    const regMap = new Map(registrations.map(item => [String(item._id), item.count]));
    const matchMap = new Map(matches.map(item => [String(item._id), item]));

    res.json({
      competitions: competitions.map(item => ({
        ...item,
        approvedClubs: regMap.get(String(item._id)) || 0,
        matchCount: matchMap.get(String(item._id))?.total || 0,
        completedMatches: matchMap.get(String(item._id))?.completed || 0
      }))
    });
  }));

  // ---------------------------------------------------------
  // EDIT (fee, dates, status, format settings)
  // ---------------------------------------------------------
  r.patch('/:id', handle(async (req, res) => {
    const competition = await loadCompetition(req, req.params.id);
    const body = req.body || {};

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name) throw new FixtureError('Competition name is required.');
      competition.name = name.slice(0, 120);
    }

    if (body.description !== undefined) competition.description = String(body.description).slice(0, 2000);
    if (body.season !== undefined) competition.season = String(body.season).trim().slice(0, 40);

    for (const field of ['startDate', 'endDate', 'registrationDeadline']) {
      if (body[field] !== undefined) {
        if (body[field] === '' || body[field] === null) {
          competition[field] = undefined;
        } else {
          const date = new Date(body[field]);
          if (Number.isNaN(date.getTime())) throw new FixtureError(`${field} is not a valid date.`);
          competition[field] = date;
        }
      }
    }

    if (body.status !== undefined) {
      if (!['draft', 'active', 'completed'].includes(body.status)) {
        throw new FixtureError('Invalid competition status.');
      }
      competition.status = body.status;
    }

    // The registration fee can be changed at any time; clubs that already
    // paid keep what they paid, new payments use the new fee.
    if (body.registrationFee !== undefined) {
      const fee = Number(body.registrationFee);

      if (!Number.isFinite(fee) || fee < 0 || fee > 10000000) {
        throw new FixtureError('Registration fee must be between 0 and 10,000,000.');
      }

      competition.registrationFee = Math.round(fee * 100) / 100;
    }

    const formatChange =
      body.format !== undefined ||
      body.homeAndAway !== undefined ||
      body.groupCount !== undefined ||
      body.advancePerGroup !== undefined ||
      body.hasKnockout !== undefined;

    if (formatChange) {
      const hasMatches = await Match.exists({ competition: competition._id });

      if (hasMatches && body.format !== undefined && body.format !== competition.format) {
        throw new FixtureError('The format cannot be changed after matches have been created.', 409);
      }

      if (hasMatches && (body.groupCount !== undefined || body.homeAndAway !== undefined)) {
        throw new FixtureError('Group and leg settings cannot be changed after matches have been created.', 409);
      }

      const { fields, error } = parseFormatFields(body, competition);
      if (error) throw new FixtureError(error);

      competition.format = fields.format;
      competition.homeAndAway = fields.homeAndAway;
      if (fields.groupSettings) competition.groupSettings = fields.groupSettings;
    }

    await competition.save();

    res.json({ message: 'Competition updated.', competition });
  }));

  // ---------------------------------------------------------
  // OVERVIEW (clubs, groups, tables, matches by stage)
  // ---------------------------------------------------------
  r.get('/:id/overview', handle(async (req, res) => {
    const competition = await loadCompetition(req, req.params.id);

    const [registrations, matches, standings] = await Promise.all([
      CompetitionRegistration.find({ competition: competition._id, status: 'approved' })
        .populate('club', 'name logo lga')
        .sort('createdAt'),
      Match.find({ competition: competition._id })
        .populate('homeClub', 'name logo')
        .populate('awayClub', 'name logo')
        .populate('competition', 'name')
        .populate('events.player', 'fullName jerseyNumber')
        .sort('kickoff'),
      calculateStandings(competition._id)
    ]);

    const groupMatches = matches.filter(match => match.stage === 'group');
    const knockoutMatches = matches.filter(match => match.stage === 'knockout');
    const leagueMatches = matches.filter(match => match.stage === 'league');

    const championId = await getChampion(competition._id);
    const champion = championId ? await Club.findById(championId).select('name logo') : null;

    res.json({
      competition,
      clubs: registrations
        .filter(registration => registration.club)
        .map(registration => ({
          registrationId: registration._id,
          club: registration.club,
          group: registration.group
        })),
      standings,
      matches,
      champion,
      flags: {
        canDrawGroups: competition.format === 'groups' && !groupMatches.length,
        canGenerateFixtures:
          competition.format === 'league'
            ? !leagueMatches.length
            : competition.format === 'groups'
              ? !groupMatches.length
              : false,
        groupStageComplete: groupMatches.length > 0 && groupMatches.every(m => m.status === 'completed'),
        hasKnockout: knockoutMatches.length > 0
      }
    });
  }));

  // ---------------------------------------------------------
  // GROUP DRAW (random) and manual assignment
  // ---------------------------------------------------------
  r.post('/:id/draw', handle(async (req, res) => {
    const competition = await loadCompetition(req, req.params.id);
    const result = await drawGroups(competition);

    res.json({ message: `Draw complete: ${result.clubs} clubs placed in ${result.groups} groups.`, ...result });
  }));

  r.put('/:id/groups', handle(async (req, res) => {
    const competition = await loadCompetition(req, req.params.id);
    const result = await assignGroups(competition, req.body?.assignments);

    res.json({ message: 'Groups updated.', ...result });
  }));

  // ---------------------------------------------------------
  // GENERATE FIXTURES (league matchdays or group matchdays)
  // ---------------------------------------------------------
  r.post('/:id/fixtures', handle(async (req, res) => {
    const competition = await loadCompetition(req, req.params.id);

    if (competition.format === 'friendly') {
      throw new FixtureError('Friendly competitions have no generated fixtures. Add friendly matches instead.');
    }

    const options = {
      startDate: req.body?.startDate,
      intervalDays: req.body?.intervalDays,
      replace: req.body?.replace === true
    };

    const result =
      competition.format === 'league'
        ? await generateLeagueFixtures(competition, options)
        : await generateGroupFixtures(competition, options);

    res.status(201).json({ message: `${result.matches} fixtures created.`, ...result });
  }));

  // ---------------------------------------------------------
  // KNOCKOUT: create the first round, then each next round
  // ---------------------------------------------------------
  r.post('/:id/knockout/advance', handle(async (req, res) => {
    const competition = await loadCompetition(req, req.params.id);

    const result = await advanceKnockout(competition, {
      startDate: req.body?.startDate,
      intervalDays: req.body?.intervalDays
    });

    if (result.champion) {
      const club = await Club.findById(result.champion).select('name logo');
      return res.json({ message: `${club?.name || 'The winner'} won the competition!`, ...result, champion: club });
    }

    res.status(201).json({ message: `${result.round} created with ${result.matches} matches.`, ...result });
  }));

  // ---------------------------------------------------------
  // PENALTY SHOOT-OUT (knockout matches that finish level)
  // ---------------------------------------------------------
  r.patch('/:id/matches/:matchId/penalties', handle(async (req, res) => {
    const competition = await loadCompetition(req, req.params.id);

    if (!mongoose.isValidObjectId(req.params.matchId)) throw new FixtureError('Invalid match.');

    const match = await Match.findOne({ _id: req.params.matchId, competition: competition._id });

    if (!match) throw new FixtureError('Match not found.', 404);
    if (match.stage !== 'knockout') throw new FixtureError('Penalties only apply to knockout matches.');

    const home = Number(req.body?.homePenalties);
    const away = Number(req.body?.awayPenalties);

    if (![home, away].every(value => Number.isInteger(value) && value >= 0 && value <= 50)) {
      throw new FixtureError('Enter the penalty scores as whole numbers.');
    }

    if (home === away) throw new FixtureError('A penalty shoot-out cannot end level.');

    if (match.homeScore !== match.awayScore) {
      throw new FixtureError('Penalties are only needed when the match ends level.');
    }

    match.homePenalties = home;
    match.awayPenalties = away;
    await match.save();

    res.json({ message: 'Penalty result saved.', winner: matchWinner(match) });
  }));

  // ---------------------------------------------------------
  // FRIENDLY MATCHES
  // ---------------------------------------------------------
  r.post('/:id/friendlies', handle(async (req, res) => {
    const competition = await loadCompetition(req, req.params.id);

    if (competition.format !== 'friendly') {
      throw new FixtureError('Friendly matches can only be added to a friendly competition.');
    }

    const { homeClub, awayClub, kickoff, venue } = req.body || {};

    if (![homeClub, awayClub].every(id => mongoose.isValidObjectId(id))) {
      throw new FixtureError('Select both clubs.');
    }

    if (String(homeClub) === String(awayClub)) {
      throw new FixtureError('A club cannot play against itself.');
    }

    const clubFilter = { _id: { $in: [homeClub, awayClub] }, status: 'approved' };

    if (competition.scope === 'LGA') clubFilter.lga = competition.lga;

    const clubs = await Club.find(clubFilter).select('_id');

    if (clubs.length !== 2) {
      throw new FixtureError(
        competition.scope === 'LGA'
          ? 'Both clubs must be approved clubs in this LGA.'
          : 'Both clubs must be approved clubs.'
      );
    }

    const when = kickoff ? new Date(kickoff) : null;

    if (kickoff && Number.isNaN(when.getTime())) throw new FixtureError('Invalid kickoff date.');

    const match = await Match.create({
      competition: competition._id,
      homeClub,
      awayClub,
      kickoff: when,
      venue: String(venue || '').slice(0, 120),
      round: 'Friendly',
      stage: 'friendly'
    });

    res.status(201).json({
      message: 'Friendly match scheduled.',
      match: await Match.findById(match._id).populate('homeClub', 'name logo').populate('awayClub', 'name logo')
    });
  }));

  return r;
}
