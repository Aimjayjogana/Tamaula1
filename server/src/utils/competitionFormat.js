/**
 * Helpers for the three competition formats:
 *   league   - Premier League / La Liga style table
 *   groups   - Champions League style groups + knockout
 *   friendly - friendly matches, no table
 */

export const COMPETITION_FORMATS = ['league', 'groups', 'friendly'];

export function isPowerOfTwo(n) {
  return Number.isInteger(n) && n >= 2 && (n & (n - 1)) === 0;
}

function asBool(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

/**
 * Validates the format-related fields of a create/update request.
 * Returns { fields } on success or { error } with a message.
 * `existing` (optional) supplies current values for partial updates.
 */
export function parseFormatFields(body = {}, existing = null) {
  const format = body.format ?? existing?.format ?? 'league';

  if (!COMPETITION_FORMATS.includes(format)) {
    return { error: 'Competition format must be league, groups or friendly.' };
  }

  const fields = {
    format,
    homeAndAway: asBool(body.homeAndAway, existing?.homeAndAway ?? true)
  };

  if (format === 'groups') {
    const current = existing?.groupSettings || {};

    const groupCount = Number(body.groupCount ?? current.groupCount ?? 2);
    const advancePerGroup = Number(body.advancePerGroup ?? current.advancePerGroup ?? 2);
    const hasKnockout = asBool(body.hasKnockout, current.hasKnockout ?? true);

    if (!Number.isInteger(groupCount) || groupCount < 1 || groupCount > 16) {
      return { error: 'Number of groups must be a whole number from 1 to 16.' };
    }

    if (!Number.isInteger(advancePerGroup) || advancePerGroup < 1 || advancePerGroup > 8) {
      return { error: 'Clubs advancing per group must be a whole number from 1 to 8.' };
    }

    if (hasKnockout && !isPowerOfTwo(groupCount * advancePerGroup)) {
      return {
        error:
          'For a knockout stage, groups x clubs advancing must be 2, 4, 8 or 16 (for example 4 groups with 2 advancing).'
      };
    }

    fields.groupSettings = { groupCount, advancePerGroup, hasKnockout };
  }

  return { fields };
}

/**
 * Decides the stage (and group) for a match created by an admin.
 */
export function resolveMatchStage(competition, body = {}) {
  if (competition.format === 'friendly') {
    return { stage: 'friendly', group: null };
  }

  if (competition.format === 'groups') {
    const stage = body.stage === 'knockout' ? 'knockout' : 'group';
    const group = stage === 'group' && body.group
      ? String(body.group).trim().toUpperCase().slice(0, 2)
      : null;

    return { stage, group };
  }

  return { stage: 'league', group: null };
}

export function groupLetter(index) {
  return String.fromCharCode(65 + index);
}

export function knockoutRoundName(teamCount) {
  if (teamCount === 2) return 'Final';
  if (teamCount === 4) return 'Semi-final';
  if (teamCount === 8) return 'Quarter-final';
  return `Round of ${teamCount}`;
}
