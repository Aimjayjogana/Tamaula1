import mongoose from 'mongoose';
import Competition from '../models/Competition.js';
import Match from '../models/Match.js';
import Player from '../models/Player.js';
import { getDisciplineRules } from './settings.js';

/**
 * AUTOMATIC SUSPENSIONS
 *
 * Nothing is stored. Bans are worked out from the cards recorded in the
 * match events, so correcting a wrongly recorded card automatically lifts
 * the ban it caused.
 *
 * Rules (set by the Super Admin):
 *  - A red card, or two yellow cards in one match, is a dismissal and
 *    carries the red-card ban. The yellows of a dismissal do not also count
 *    towards accumulation.
 *  - Every Nth single yellow card in the same competition carries the
 *    yellow-card ban.
 *  - Bans are served in the club's next matches of that competition, one
 *    after another. Friendly matches never count.
 */

const COUNTED_STAGES = ['league', 'group', 'knockout'];

function sortMatches(matches) {
  return [...matches].sort((a, b) => {
    const ka = a.kickoff ? new Date(a.kickoff).getTime() : Infinity;
    const kb = b.kickoff ? new Date(b.kickoff).getTime() : Infinity;

    return (
      ka - kb ||
      new Date(a.createdAt) - new Date(b.createdAt) ||
      String(a._id).localeCompare(String(b._id))
    );
  });
}

const emptyResult = rules => ({ rules, records: [] });

/** Raw discipline records for one competition (ids only, no names). */
export async function computeDiscipline(competitionId, rules = null) {
  const activeRules = rules || (await getDisciplineRules());

  if (!activeRules.enabled) return emptyResult(activeRules);

  const competition = await Competition.findById(competitionId).select('format');

  if (!competition || competition.format === 'friendly') return emptyResult(activeRules);

  const matches = sortMatches(
    await Match.find({ competition: competitionId, stage: { $in: COUNTED_STAGES } }).select(
      'homeClub awayClub kickoff status events createdAt round stage group'
    )
  );

  // Each club's matches in this competition, in playing order.
  const schedule = new Map();

  for (const match of matches) {
    for (const clubId of [String(match.homeClub), String(match.awayClub)]) {
      if (!schedule.has(clubId)) schedule.set(clubId, []);
      schedule.get(clubId).push(match);
    }
  }

  const indexOf = (clubId, matchId) =>
    (schedule.get(String(clubId)) || []).findIndex(m => String(m._id) === String(matchId));

  const records = new Map();

  const recordFor = (playerId, clubId) => {
    const key = String(playerId);

    if (!records.has(key)) {
      records.set(key, {
        player: key,
        club: String(clubId),
        yellow: 0,
        red: 0,
        accumulated: 0,
        nextFree: 0,
        bans: []
      });
    }

    return records.get(key);
  };

  const addBan = (record, matchIndex, length, reason, match) => {
    if (matchIndex < 0) return;

    const start = Math.max(matchIndex + 1, record.nextFree);
    const end = start + length - 1;

    record.nextFree = end + 1;
    record.bans.push({
      reason,
      matches: length,
      startIndex: start,
      endIndex: end,
      triggerMatch: String(match._id),
      triggerRound: match.round || '',
      triggerKickoff: match.kickoff || null
    });
  };

  for (const match of matches) {
    // Cards only count once the match is over.
    if (match.status !== 'completed') continue;

    const perPlayer = new Map();

    for (const event of match.events || []) {
      if (!event.player || !['yellow_card', 'red_card'].includes(event.type)) continue;

      const key = String(event.player);

      if (!perPlayer.has(key)) {
        perPlayer.set(key, { club: event.club, yellows: 0, reds: 0 });
      }

      const entry = perPlayer.get(key);
      if (event.type === 'yellow_card') entry.yellows++;
      else entry.reds++;
    }

    for (const [playerId, entry] of perPlayer) {
      const clubId = entry.club || match.homeClub;
      const record = recordFor(playerId, clubId);
      const index = indexOf(clubId, match._id);

      record.yellow += entry.yellows;
      record.red += entry.reds;

      if (entry.reds > 0) {
        addBan(record, index, activeRules.redCardSuspensionMatches, 'Red card', match);
      } else if (entry.yellows >= 2) {
        addBan(record, index, activeRules.redCardSuspensionMatches, 'Two yellow cards in one match', match);
      } else if (entry.yellows === 1) {
        record.accumulated += 1;

        if (record.accumulated % activeRules.yellowCardsForSuspension === 0) {
          addBan(
            record,
            index,
            activeRules.yellowSuspensionMatches,
            `${activeRules.yellowCardsForSuspension} yellow cards`,
            match
          );
        }
      }
    }
  }

  // Work out what has been served and what is still to come.
  for (const record of records.values()) {
    const list = schedule.get(record.club) || [];

    record.bans = record.bans.map(ban => {
      const range = list.slice(ban.startIndex, ban.endIndex + 1);
      const served = range.filter(m => m.status === 'completed').length;
      const remaining = ban.matches - served;
      const next = range.find(m => m.status !== 'completed') || null;

      return {
        ...ban,
        served,
        remaining,
        active: remaining > 0,
        blockedMatches: range.map(m => String(m._id)),
        nextMatch: next
          ? { id: String(next._id), kickoff: next.kickoff, round: next.round || '' }
          : null
      };
    });

    record.suspended = record.bans.some(ban => ban.active);
  }

  return { rules: activeRules, records: [...records.values()] };
}

/** Attaches player and club details to raw records. */
async function describe(records) {
  if (!records.length) return [];

  const players = await Player.find({
    _id: { $in: records.map(r => r.player).filter(id => mongoose.isValidObjectId(id)) }
  })
    .select('fullName jerseyNumber position profilePicture club')
    .populate('club', 'name logo');

  const byId = new Map(players.map(p => [String(p._id), p]));

  return records
    .map(record => {
      const player = byId.get(record.player);
      if (!player) return null;

      return {
        playerId: record.player,
        name: player.fullName,
        jerseyNumber: player.jerseyNumber || '',
        position: player.position || '',
        photo: player.profilePicture || '',
        club: player.club ? { _id: player.club._id, name: player.club.name, logo: player.club.logo || '' } : null,
        yellowCards: record.yellow,
        redCards: record.red,
        suspended: record.suspended,
        bans: record.bans.filter(ban => ban.active).map(ban => ({
          reason: ban.reason,
          matches: ban.matches,
          remaining: ban.remaining,
          nextMatch: ban.nextMatch,
          triggerRound: ban.triggerRound
        }))
      };
    })
    .filter(Boolean);
}

/** Public competition discipline page. */
export async function publicDiscipline(competitionId) {
  const { rules, records } = await computeDiscipline(competitionId);
  const described = await describe(records);

  return {
    rules: {
      enabled: rules.enabled,
      yellowCardsForSuspension: rules.yellowCardsForSuspension,
      yellowSuspensionMatches: rules.yellowSuspensionMatches,
      redCardSuspensionMatches: rules.redCardSuspensionMatches
    },
    suspended: described.filter(item => item.suspended),
    cards: described.sort(
      (a, b) =>
        b.redCards - a.redCards ||
        b.yellowCards - a.yellowCards ||
        a.name.localeCompare(b.name)
    )
  };
}

/** Players who may NOT play in this match (used to validate lineups). */
export async function suspendedForMatch(match) {
  const { records } = await computeDiscipline(match.competition);
  const matchId = String(match._id);
  const blocked = [];

  for (const record of records) {
    for (const ban of record.bans) {
      if (ban.blockedMatches.includes(matchId)) {
        blocked.push({ playerId: record.player, club: record.club, reason: ban.reason });
        break;
      }
    }
  }

  return blocked;
}

/** All currently suspended players of one club, across competitions. */
export async function clubSuspensions(clubId) {
  const competitionIds = await Match.distinct('competition', {
    $or: [{ homeClub: clubId }, { awayClub: clubId }],
    stage: { $in: COUNTED_STAGES }
  });

  const rules = await getDisciplineRules();
  const found = [];

  for (const competitionId of competitionIds) {
    const { records } = await computeDiscipline(competitionId, rules);

    for (const record of records) {
      if (record.club === String(clubId) && record.suspended) {
        found.push({ ...record, competition: String(competitionId) });
      }
    }
  }

  if (!found.length) return [];

  const competitions = await Competition.find({ _id: { $in: [...new Set(found.map(f => f.competition))] } }).select('name');
  const names = new Map(competitions.map(c => [String(c._id), c.name]));
  const described = await describe(found);

  return described.map(item => {
    const source = found.find(f => f.player === item.playerId);

    return {
      ...item,
      competition: { _id: source.competition, name: names.get(source.competition) || 'Competition' }
    };
  });
}

/** Every active suspension on the platform (Super Admin overview). */
export async function allActiveSuspensions() {
  const rules = await getDisciplineRules();
  const competitions = await Competition.find({ format: { $ne: 'friendly' }, status: { $ne: 'draft' } }).select('name');
  const out = [];

  for (const competition of competitions) {
    const { records } = await computeDiscipline(competition._id, rules);
    const suspended = records.filter(record => record.suspended);
    const described = await describe(suspended);

    described.forEach(item =>
      out.push({ ...item, competition: { _id: competition._id, name: competition.name } })
    );
  }

  return out;
}
