import Competition from '../models/Competition.js';
import CompetitionRegistration from '../models/CompetitionRegistration.js';
import Match from '../models/Match.js';
import { calculateStandings } from './standings.js';
import { groupLetter, isPowerOfTwo, knockoutRoundName } from './competitionFormat.js';

export class FixtureError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// ---------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------

export function shuffle(items) {
  const array = [...items];

  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }

  return array;
}

/**
 * Round-robin schedule using the circle method.
 * Returns an array of rounds; each round is an array of [home, away].
 */
export function roundRobin(ids, homeAndAway = true) {
  const teams = [...ids];

  if (teams.length < 2) return [];

  if (teams.length % 2 === 1) teams.push(null); // bye

  const n = teams.length;
  const rounds = [];

  for (let round = 0; round < n - 1; round++) {
    const pairs = [];

    for (let i = 0; i < n / 2; i++) {
      const a = teams[i];
      const b = teams[n - 1 - i];

      if (a === null || b === null) continue;

      // Alternate home/away so no club has long home or away runs.
      const swap = (round + i) % 2 === 1;
      pairs.push(swap ? [b, a] : [a, b]);
    }

    rounds.push(pairs);

    // Rotate everything except the first team.
    teams.splice(1, 0, teams.pop());
  }

  if (!homeAndAway) return rounds;

  const secondLeg = rounds.map(pairs => pairs.map(([home, away]) => [away, home]));

  return [...rounds, ...secondLeg];
}

export function matchWinner(match) {
  if (match.status !== 'completed') return null;

  if (match.homeScore > match.awayScore) return String(match.homeClub);
  if (match.awayScore > match.homeScore) return String(match.awayClub);

  if (
    match.homePenalties !== null &&
    match.homePenalties !== undefined &&
    match.awayPenalties !== null &&
    match.awayPenalties !== undefined &&
    match.homePenalties !== match.awayPenalties
  ) {
    return match.homePenalties > match.awayPenalties
      ? String(match.homeClub)
      : String(match.awayClub);
  }

  return null;
}

function kickoffFor(roundIndex, startDate, intervalDays) {
  const date = new Date(startDate);
  date.setDate(date.getDate() + roundIndex * intervalDays);
  return date;
}

function resolveSchedule({ startDate, intervalDays }, competition) {
  const base = startDate || competition.startDate || new Date(Date.now() + 7 * 86400000);
  const start = new Date(base);

  if (Number.isNaN(start.getTime())) {
    throw new FixtureError('The start date is not valid.');
  }

  const interval = Number(intervalDays ?? 7);

  if (!Number.isInteger(interval) || interval < 1 || interval > 60) {
    throw new FixtureError('Days between matchdays must be a whole number from 1 to 60.');
  }

  return { start, interval };
}

async function approvedRegistrations(competitionId) {
  return CompetitionRegistration.find({
    competition: competitionId,
    status: 'approved'
  }).populate('club', 'name status');
}

async function clearScheduled(competitionId, stage, replace) {
  const existing = await Match.find({ competition: competitionId, stage });

  if (!existing.length) return;

  if (!replace) {
    throw new FixtureError(
      'Fixtures already exist. Choose "replace" to regenerate them.',
      409
    );
  }

  if (existing.some(match => match.status !== 'scheduled')) {
    throw new FixtureError(
      'Some matches have already started or finished, so the fixtures cannot be regenerated.',
      409
    );
  }

  await Match.deleteMany({ competition: competitionId, stage });
}

// ---------------------------------------------------------------
// LEAGUE
// ---------------------------------------------------------------

export async function generateLeagueFixtures(competition, options = {}) {
  if (competition.format !== 'league') {
    throw new FixtureError('This competition is not a league.');
  }

  const registrations = await approvedRegistrations(competition._id);
  const clubIds = registrations.filter(r => r.club?.status === 'approved').map(r => r.club._id);

  if (clubIds.length < 2) {
    throw new FixtureError('At least 2 approved clubs are needed to create league fixtures.');
  }

  const { start, interval } = resolveSchedule(options, competition);

  await clearScheduled(competition._id, 'league', options.replace === true);

  const rounds = roundRobin(shuffle(clubIds), competition.homeAndAway);

  const docs = [];

  rounds.forEach((pairs, index) => {
    pairs.forEach(([home, away]) => {
      docs.push({
        competition: competition._id,
        homeClub: home,
        awayClub: away,
        kickoff: kickoffFor(index, start, interval),
        round: `Matchday ${index + 1}`,
        stage: 'league'
      });
    });
  });

  await Match.insertMany(docs);

  return { matches: docs.length, rounds: rounds.length };
}

// ---------------------------------------------------------------
// GROUPS
// ---------------------------------------------------------------

export async function drawGroups(competition) {
  if (competition.format !== 'groups') {
    throw new FixtureError('This competition does not use groups.');
  }

  const existing = await Match.countDocuments({
    competition: competition._id,
    stage: { $in: ['group', 'knockout'] }
  });

  if (existing) {
    throw new FixtureError(
      'Matches already exist, so the groups can no longer be redrawn.',
      409
    );
  }

  const registrations = (await approvedRegistrations(competition._id)).filter(
    r => r.club?.status === 'approved'
  );

  const { groupCount } = competition.groupSettings;

  if (registrations.length < groupCount * 2) {
    throw new FixtureError(
      `At least ${groupCount * 2} approved clubs are needed for ${groupCount} groups (2 per group).`
    );
  }

  const shuffled = shuffle(registrations);

  // Deal clubs like cards so groups differ in size by at most one.
  await Promise.all(
    shuffled.map((registration, index) => {
      registration.group = groupLetter(index % groupCount);
      return registration.save();
    })
  );

  return { clubs: shuffled.length, groups: groupCount };
}

export async function assignGroups(competition, assignments) {
  if (competition.format !== 'groups') {
    throw new FixtureError('This competition does not use groups.');
  }

  const existing = await Match.countDocuments({
    competition: competition._id,
    stage: { $in: ['group', 'knockout'] }
  });

  if (existing) {
    throw new FixtureError('Matches already exist, so groups can no longer be changed.', 409);
  }

  if (!Array.isArray(assignments) || !assignments.length) {
    throw new FixtureError('Provide the group for each club.');
  }

  const allowed = new Set(
    Array.from({ length: competition.groupSettings.groupCount }, (_, i) => groupLetter(i))
  );

  const registrations = await approvedRegistrations(competition._id);
  const byId = new Map(registrations.map(r => [String(r._id), r]));

  for (const item of assignments) {
    const registration = byId.get(String(item?.registrationId));
    const group = String(item?.group || '').trim().toUpperCase();

    if (!registration) throw new FixtureError('One of the clubs is not part of this competition.');
    if (!allowed.has(group)) throw new FixtureError(`Group ${group || '?'} does not exist.`);

    registration.group = group;
    await registration.save();
  }

  return { updated: assignments.length };
}

export async function generateGroupFixtures(competition, options = {}) {
  if (competition.format !== 'groups') {
    throw new FixtureError('This competition does not use groups.');
  }

  const registrations = (await approvedRegistrations(competition._id)).filter(
    r => r.club?.status === 'approved'
  );

  if (registrations.some(r => !r.group)) {
    throw new FixtureError('Draw the groups first so every club has a group.');
  }

  const groups = new Map();

  registrations.forEach(registration => {
    if (!groups.has(registration.group)) groups.set(registration.group, []);
    groups.get(registration.group).push(registration.club._id);
  });

  for (const [letter, clubs] of groups) {
    if (clubs.length < 2) {
      throw new FixtureError(`Group ${letter} needs at least 2 clubs.`);
    }
  }

  const { start, interval } = resolveSchedule(options, competition);

  await clearScheduled(competition._id, 'group', options.replace === true);

  const docs = [];
  let longest = 0;

  for (const [letter, clubs] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const rounds = roundRobin(shuffle(clubs), competition.homeAndAway);
    longest = Math.max(longest, rounds.length);

    rounds.forEach((pairs, index) => {
      pairs.forEach(([home, away]) => {
        docs.push({
          competition: competition._id,
          homeClub: home,
          awayClub: away,
          kickoff: kickoffFor(index, start, interval),
          round: `Matchday ${index + 1}`,
          stage: 'group',
          group: letter
        });
      });
    });
  }

  await Match.insertMany(docs);

  return { matches: docs.length, groups: groups.size, matchdays: longest };
}

// ---------------------------------------------------------------
// KNOCKOUT (single leg; a draw is settled on penalties)
// ---------------------------------------------------------------

function pairQualifiers(qualifiers, groupCount, advancePerGroup) {
  // qualifiers: [{ club, group, rank }]
  if (advancePerGroup === 2 && groupCount >= 2) {
    const winners = qualifiers.filter(q => q.rank === 1).sort((a, b) => a.group.localeCompare(b.group));
    const runnersUp = qualifiers.filter(q => q.rank === 2).sort((a, b) => a.group.localeCompare(b.group));

    // Winner of group i plays runner-up of the next group, so clubs
    // from the same group do not meet in the first round.
    return winners.map((winner, i) => [winner.club, runnersUp[(i + 1) % runnersUp.length].club]);
  }

  // General case: best seed against the weakest seed.
  const seeded = [...qualifiers].sort((a, b) => a.rank - b.rank || a.group.localeCompare(b.group));
  const pairs = [];

  for (let i = 0; i < seeded.length / 2; i++) {
    pairs.push([seeded[i].club, seeded[seeded.length - 1 - i].club]);
  }

  return pairs;
}

function latestKnockoutRound(matches) {
  const sorted = [...matches].sort((a, b) => a.createdAt - b.createdAt || a._id.toString().localeCompare(b._id.toString()));
  if (!sorted.length) return [];

  const lastRound = sorted[sorted.length - 1].round;
  return sorted.filter(match => match.round === lastRound);
}

export async function advanceKnockout(competition, options = {}) {
  if (competition.format !== 'groups') {
    throw new FixtureError('This competition does not use groups.');
  }

  const { groupCount, advancePerGroup, hasKnockout } = competition.groupSettings;

  if (!hasKnockout) {
    throw new FixtureError('This competition has no knockout stage.');
  }

  const { start, interval } = resolveSchedule(options, competition);

  const knockoutMatches = await Match.find({
    competition: competition._id,
    stage: 'knockout'
  });

  // ---- First knockout round: built from the group tables ----
  if (!knockoutMatches.length) {
    const groupMatches = await Match.find({ competition: competition._id, stage: 'group' });

    if (!groupMatches.length) {
      throw new FixtureError('Generate and play the group stage first.');
    }

    if (groupMatches.some(match => match.status !== 'completed')) {
      throw new FixtureError('All group matches must be completed before the knockout stage.');
    }

    const table = await calculateStandings(competition._id);
    const qualifiers = [];

    for (let g = 0; g < groupCount; g++) {
      const letter = groupLetter(g);
      const rows = table.filter(row => row.group === letter);

      if (rows.length < advancePerGroup) {
        throw new FixtureError(`Group ${letter} does not have ${advancePerGroup} clubs to advance.`);
      }

      rows.slice(0, advancePerGroup).forEach((row, index) => {
        qualifiers.push({ club: row.club._id, group: letter, rank: index + 1 });
      });
    }

    if (!isPowerOfTwo(qualifiers.length)) {
      throw new FixtureError('The number of qualifying clubs must be 2, 4, 8 or 16.');
    }

    const pairs = pairQualifiers(qualifiers, groupCount, advancePerGroup);
    const round = knockoutRoundName(qualifiers.length);

    await Match.insertMany(
      pairs.map(([home, away]) => ({
        competition: competition._id,
        homeClub: home,
        awayClub: away,
        kickoff: start,
        round,
        stage: 'knockout'
      }))
    );

    return { round, matches: pairs.length, champion: null };
  }

  // ---- Later rounds: built from the winners of the latest round ----
  const current = latestKnockoutRound(knockoutMatches);

  if (current.some(match => match.status !== 'completed')) {
    throw new FixtureError('Finish every match in the current knockout round first.');
  }

  const winners = [];

  for (const match of current) {
    const winner = matchWinner(match);

    if (!winner) {
      throw new FixtureError(
        'A knockout match ended level. Record the penalty shoot-out result first.'
      );
    }

    winners.push(winner);
  }

  if (winners.length === 1) {
    return { round: current[0].round, matches: 0, champion: winners[0] };
  }

  const round = knockoutRoundName(winners.length);
  const pairs = [];

  for (let i = 0; i < winners.length; i += 2) {
    pairs.push([winners[i], winners[i + 1]]);
  }

  await Match.insertMany(
    pairs.map(([home, away]) => ({
      competition: competition._id,
      homeClub: home,
      awayClub: away,
      kickoff: kickoffFor(1, current[0].kickoff || start, interval),
      round,
      stage: 'knockout'
    }))
  );

  return { round, matches: pairs.length, champion: null };
}

export async function getChampion(competitionId) {
  const competition = await Competition.findById(competitionId);

  if (!competition || competition.format !== 'groups') return null;

  const matches = await Match.find({ competition: competitionId, stage: 'knockout' });
  const last = latestKnockoutRound(matches);

  if (last.length !== 1 || last[0].round !== 'Final') return null;

  return matchWinner(last[0]);
}
