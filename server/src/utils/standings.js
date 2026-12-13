import Competition from '../models/Competition.js';
import Match from '../models/Match.js';
import CompetitionRegistration from '../models/CompetitionRegistration.js';

/**
 * League table / group tables for a competition.
 *
 * Returns a flat array of rows (so existing screens keep working).
 * For group competitions every row also carries its `group` letter and
 * rows are ordered group by group. Friendly competitions have no table.
 */
export async function calculateStandings(competitionId) {
  const competition = await Competition.findById(competitionId).select('format');

  if (!competition || competition.format === 'friendly') return [];

  const isGroups = competition.format === 'groups';

  const registrations = await CompetitionRegistration.find({
    competition: competitionId,
    status: 'approved'
  }).populate('club', 'name logo');

  const rows = new Map(
    registrations
      .filter(registration => registration.club)
      .map(registration => [
        String(registration.club._id),
        {
          club: registration.club,
          group: isGroups ? registration.group || null : undefined,
          played: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          goalDifference: 0,
          points: 0
        }
      ])
  );

  // Only matches that count towards the table.
  const countedStages = isGroups ? ['group'] : ['league'];

  const matches = await Match.find({
    competition: competitionId,
    status: 'completed',
    stage: { $in: countedStages }
  });

  for (const match of matches) {
    const home = rows.get(String(match.homeClub));
    const away = rows.get(String(match.awayClub));

    if (!home || !away) continue;

    home.played++;
    away.played++;

    home.goalsFor += match.homeScore;
    home.goalsAgainst += match.awayScore;
    away.goalsFor += match.awayScore;
    away.goalsAgainst += match.homeScore;

    if (match.homeScore > match.awayScore) {
      home.wins++;
      home.points += 3;
      away.losses++;
    } else if (match.homeScore < match.awayScore) {
      away.wins++;
      away.points += 3;
      home.losses++;
    } else {
      home.draws++;
      away.draws++;
      home.points++;
      away.points++;
    }
  }

  const table = [...rows.values()];

  table.forEach(row => {
    row.goalDifference = row.goalsFor - row.goalsAgainst;
  });

  table.sort((x, y) => {
    if (isGroups) {
      const byGroup = String(x.group || '~').localeCompare(String(y.group || '~'));
      if (byGroup) return byGroup;
    }

    return (
      y.points - x.points ||
      y.goalDifference - x.goalDifference ||
      y.goalsFor - x.goalsFor ||
      String(x.club.name).localeCompare(String(y.club.name))
    );
  });

  return table;
}
