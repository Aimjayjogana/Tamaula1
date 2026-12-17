import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Trophy,
  Users,
  CalendarDays,
  Table2,
  Settings,
  Shuffle,
  Swords,
  RefreshCw,
  AlertCircle,
  Check,
  Crown,
  Handshake
} from 'lucide-react';
import { api } from './api';
import { formatNaira } from './SubscriptionPricing';
import ClubBadge, { ClubSelect } from './ClubBadge';
import MatchSheetButton from './MatchSheetButton';
import { ShareResultButton } from './ResultCard';

/* =====================================================
   COMPETITION MANAGER
   One place to run every competition format:
     league   - everyone plays everyone
     groups   - group stage + knockout (Champions League style)
     friendly - friendly matches between any approved clubs

   apiBase:
     /admin/competition-tools      (Super Admin)
     /lga-admin/competition-tools  (LGA Admin)
===================================================== */

export const FORMAT_LABELS = {
  league: 'League',
  groups: 'Groups + Knockout',
  friendly: 'Friendly'
};

function dateInput(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

function when(value) {
  if (!value) return 'Date to be confirmed';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? 'Date to be confirmed'
    : d.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
}

const css = `
.cm { --cm-bg:#0b1226; --cm-panel:#111b36; --cm-border:#25335a; --cm-text:#e9eef9; --cm-muted:#9aa9c8; --cm-accent:#f0a53a; --cm-accent-text:#0a1533; --cm-danger:#ff8a80; color:var(--cm-text); }
.cm.light { --cm-bg:#f4f7fb; --cm-panel:#ffffff; --cm-border:#dbe4f2; --cm-text:#14213d; --cm-muted:#5a6b8c; --cm-accent:#1c3b81; --cm-accent-text:#ffffff; --cm-danger:#b42318; }
.cm * { box-sizing:border-box; }
.cm h3 { margin:0 0 4px; font-size:18px; }
.cm p.cm-sub { margin:0 0 16px; color:var(--cm-muted); font-size:13px; line-height:1.5; }
.cm-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(250px,1fr)); gap:12px; margin-bottom:22px; }
.cm-card { background:var(--cm-panel); border:1px solid var(--cm-border); border-radius:10px; padding:14px; cursor:pointer; text-align:left; color:inherit; font:inherit; display:grid; gap:6px; }
.cm-card:hover { border-color:var(--cm-accent); }
.cm-card.active { border-color:var(--cm-accent); box-shadow:0 0 0 1px var(--cm-accent); }
.cm-card b { font-size:15px; }
.cm-card small { color:var(--cm-muted); }
.cm-badge { display:inline-block; padding:3px 9px; border-radius:99px; font-size:10px; font-weight:800; letter-spacing:.04em; text-transform:uppercase; background:rgba(70,175,232,.15); color:var(--cm-accent); width:fit-content; }
.cm.light .cm-badge { background:#e2e7f0; }
.cm-badge.groups { background:rgba(255,193,7,.16); color:#e0a800; }
.cm-badge.friendly { background:rgba(100,181,246,.16); color:#4aa3e8; }
.cm-panel { background:var(--cm-panel); border:1px solid var(--cm-border); border-radius:12px; padding:18px; }
.cm-tabs { display:flex; gap:6px; flex-wrap:wrap; margin:14px 0 18px; }
.cm-tab { background:transparent; border:1px solid var(--cm-border); color:var(--cm-muted); border-radius:8px; padding:9px 13px; font:inherit; font-size:12px; font-weight:700; cursor:pointer; display:inline-flex; gap:7px; align-items:center; }
.cm-tab.active { background:var(--cm-accent); color:var(--cm-accent-text); border-color:var(--cm-accent); }
.cm-form { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:12px; }
.cm-form label { display:grid; gap:6px; font-size:11px; font-weight:800; letter-spacing:.03em; color:var(--cm-muted); text-transform:uppercase; }
.cm-form input, .cm-form select, .cm-form textarea { background:var(--cm-bg); color:var(--cm-text); border:1px solid var(--cm-border); border-radius:7px; padding:11px; font:inherit; font-size:14px; text-transform:none; letter-spacing:0; font-weight:500; }
.cm-form .wide { grid-column:1 / -1; }
.cm-check { display:flex !important; align-items:center; gap:8px !important; text-transform:none !important; font-size:13px !important; color:var(--cm-text) !important; }
.cm-check input { width:auto; }
.cm-btn { background:var(--cm-accent); color:var(--cm-accent-text); border:0; border-radius:7px; padding:11px 16px; font:inherit; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; gap:7px; align-items:center; }
.cm-btn.ghost { background:transparent; color:var(--cm-text); border:1px solid var(--cm-border); }
.cm-btn:disabled { opacity:.55; cursor:not-allowed; }
.cm-actions { display:flex; gap:10px; flex-wrap:wrap; margin-top:14px; align-items:center; }
.cm-alert { display:flex; gap:8px; align-items:center; padding:11px 13px; border-radius:8px; margin-bottom:14px; font-size:13px; border:1px solid var(--cm-border); }
.cm-alert.error { color:var(--cm-danger); border-color:var(--cm-danger); }
.cm-alert.ok { color:var(--cm-accent); border-color:var(--cm-accent); }
.cm-round { margin:18px 0 8px; font-size:12px; font-weight:800; color:var(--cm-muted); text-transform:uppercase; letter-spacing:.05em; }
.cm-match { display:grid; grid-template-columns:1fr auto 1fr; gap:10px; align-items:center; padding:11px 12px; border:1px solid var(--cm-border); border-radius:8px; margin-bottom:8px; font-size:14px; }
.cm-match .away { text-align:right; }
.cm-score { font-weight:900; font-size:16px; min-width:64px; text-align:center; }
.cm-meta { grid-column:1 / -1; color:var(--cm-muted); font-size:11px; display:flex; gap:12px; flex-wrap:wrap; align-items:center; }
.cm-pens { grid-column:1 / -1; display:flex; gap:8px; align-items:center; flex-wrap:wrap; font-size:12px; }
.cm-pens input { width:64px; background:var(--cm-bg); color:var(--cm-text); border:1px solid var(--cm-border); border-radius:6px; padding:7px; }
.cm-table { width:100%; border-collapse:collapse; font-size:13px; margin-bottom:18px; }
.cm-table th, .cm-table td { padding:9px 8px; border-bottom:1px solid var(--cm-border); text-align:center; }
.cm-table th:nth-child(2), .cm-table td:nth-child(2) { text-align:left; }
.cm-table th { color:var(--cm-muted); font-size:10px; text-transform:uppercase; letter-spacing:.04em; }
.cm-scroll { overflow-x:auto; }
.cm-group-head { font-weight:900; margin:14px 0 6px; }
.cm-champion { display:flex; gap:10px; align-items:center; padding:14px; border:1px solid var(--cm-accent); border-radius:10px; margin-bottom:16px; font-weight:800; }
.cm-empty { padding:22px; text-align:center; color:var(--cm-muted); border:1px dashed var(--cm-border); border-radius:10px; }
`;

export default function CompetitionManager({ apiBase, theme = 'dark' }) {
  const [list, setList] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [overview, setOverview] = useState(null);
  const [tab, setTab] = useState('setup');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [edit, setEdit] = useState(null);
  const [schedule, setSchedule] = useState({ startDate: '', intervalDays: '7', replace: false });
  const [allClubs, setAllClubs] = useState([]);
  const [friendly, setFriendly] = useState({ homeClub: '', awayClub: '', kickoff: '', venue: '' });
  const [penalties, setPenalties] = useState({});

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api(apiBase);
      setList(data.competitions || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  const loadOverview = useCallback(
    async id => {
      if (!id) return;
      try {
        const data = await api(`${apiBase}/${id}/overview`);
        setOverview(data);
        const c = data.competition;
        setEdit({
          name: c.name || '',
          season: c.season || '',
          status: c.status,
          registrationFee: String(c.registrationFee ?? 0),
          startDate: dateInput(c.startDate),
          endDate: dateInput(c.endDate),
          registrationDeadline: dateInput(c.registrationDeadline),
          description: c.description || '',
          groupCount: String(c.groupSettings?.groupCount ?? 2),
          advancePerGroup: String(c.groupSettings?.advancePerGroup ?? 2),
          hasKnockout: c.groupSettings?.hasKnockout !== false,
          homeAndAway: c.homeAndAway !== false
        });
      } catch (e) {
        setError(e.message);
      }
    },
    [apiBase]
  );

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    api('/public/clubs')
      .then(data => setAllClubs(Array.isArray(data) ? data : []))
      .catch(() => setAllClubs([]));
  }, []);

  function choose(id) {
    setSelectedId(id);
    setOverview(null);
    setMessage('');
    setError('');
    setTab('setup');
    loadOverview(id);
  }

  async function run(label, fn) {
    setBusy(label);
    setError('');
    setMessage('');

    try {
      const result = await fn();
      if (result?.message) setMessage(result.message);
      await Promise.all([loadOverview(selectedId), loadList()]);
    } catch (e) {
      setError(e.message || 'Something went wrong.');
    } finally {
      setBusy('');
    }
  }

  const competition = overview?.competition;
  const format = competition?.format;

  const tabs = useMemo(() => {
    if (!format) return [];
    const base = [{ id: 'setup', label: 'Setup & fee', icon: Settings }];

    if (format === 'league') {
      base.push({ id: 'fixtures', label: 'Fixtures', icon: CalendarDays }, { id: 'tables', label: 'Table', icon: Table2 });
    }

    if (format === 'groups') {
      base.push(
        { id: 'groups', label: 'Groups', icon: Users },
        { id: 'fixtures', label: 'Fixtures & knockout', icon: Swords },
        { id: 'tables', label: 'Group tables', icon: Table2 }
      );
    }

    if (format === 'friendly') {
      base.push({ id: 'friendlies', label: 'Friendly matches', icon: Handshake });
    }

    return base;
  }, [format]);

  // ---------- actions ----------
  const saveSetup = e => {
    e.preventDefault();

    run('save', () =>
      api(`${apiBase}/${selectedId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: edit.name,
          season: edit.season,
          status: edit.status,
          registrationFee: edit.registrationFee,
          startDate: edit.startDate,
          endDate: edit.endDate,
          registrationDeadline: edit.registrationDeadline,
          description: edit.description,
          ...(format === 'groups'
            ? {
                groupCount: edit.groupCount,
                advancePerGroup: edit.advancePerGroup,
                hasKnockout: edit.hasKnockout
              }
            : {}),
          ...(format !== 'friendly' ? { homeAndAway: edit.homeAndAway } : {})
        })
      })
    );
  };

  const drawGroups = () => run('draw', () => api(`${apiBase}/${selectedId}/draw`, { method: 'POST' }));

  const setGroup = (registrationId, group) =>
    run('group', () =>
      api(`${apiBase}/${selectedId}/groups`, {
        method: 'PUT',
        body: JSON.stringify({ assignments: [{ registrationId, group }] })
      })
    );

  const generateFixtures = () =>
    run('fixtures', () =>
      api(`${apiBase}/${selectedId}/fixtures`, {
        method: 'POST',
        body: JSON.stringify({
          startDate: schedule.startDate || undefined,
          intervalDays: Number(schedule.intervalDays) || 7,
          replace: schedule.replace
        })
      })
    );

  const advanceKnockout = () =>
    run('knockout', () =>
      api(`${apiBase}/${selectedId}/knockout/advance`, {
        method: 'POST',
        body: JSON.stringify({
          startDate: schedule.startDate || undefined,
          intervalDays: Number(schedule.intervalDays) || 7
        })
      })
    );

  const savePenalties = match =>
    run('pens', () =>
      api(`${apiBase}/${selectedId}/matches/${match._id}/penalties`, {
        method: 'PATCH',
        body: JSON.stringify({
          homePenalties: Number(penalties[match._id]?.home),
          awayPenalties: Number(penalties[match._id]?.away)
        })
      })
    );

  const addFriendly = e => {
    e.preventDefault();

    run('friendly', async () => {
      const result = await api(`${apiBase}/${selectedId}/friendlies`, {
        method: 'POST',
        body: JSON.stringify(friendly)
      });
      setFriendly({ homeClub: '', awayClub: '', kickoff: '', venue: '' });
      return result;
    });
  };

  // ---------- fixtures grouped for display ----------
  const matchesByRound = useMemo(() => {
    const groups = new Map();

    (overview?.matches || []).forEach(match => {
      const key = [match.stage, match.group || '', match.round || 'Fixtures'].join('|');
      if (!groups.has(key)) {
        groups.set(key, { stage: match.stage, group: match.group, round: match.round || 'Fixtures', items: [] });
      }
      groups.get(key).items.push(match);
    });

    const order = { league: 0, group: 1, knockout: 2, friendly: 3 };

    return [...groups.values()].sort(
      (a, b) =>
        (order[a.stage] ?? 9) - (order[b.stage] ?? 9) ||
        String(a.group || '').localeCompare(String(b.group || '')) ||
        String(a.round).localeCompare(String(b.round), undefined, { numeric: true })
    );
  }, [overview]);

  const tableGroups = useMemo(() => {
    const map = new Map();
    (overview?.standings || []).forEach(row => {
      const key = row.group || '';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(row);
    });
    return [...map.entries()];
  }, [overview]);

  function renderMatch(match) {
    const level = match.status === 'completed' && match.homeScore === match.awayScore;
    const needsPens = match.stage === 'knockout' && (match.status !== 'completed' || level);
    const hasPens = match.homePenalties !== null && match.homePenalties !== undefined;

    return (
      <div className="cm-match" key={match._id}>
        <span><ClubBadge club={match.homeClub} size={26} fallback="TBC" /></span>
        <span className="cm-score">
          {match.status === 'completed' || match.status === 'live'
            ? `${match.homeScore} - ${match.awayScore}`
            : 'vs'}
        </span>
        <span className="away"><ClubBadge club={match.awayClub} size={26} reverse fallback="TBC" /></span>

        <div className="cm-meta">
          <span>{when(match.kickoff)}</span>
          <span>{match.status}</span>
          {match.group && <span>Group {match.group}</span>}
          {hasPens && (
            <span>
              Penalties {match.homePenalties} - {match.awayPenalties}
            </span>
          )}

          <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8, flexWrap: 'wrap' }}>
            <MatchSheetButton matchId={match._id} />
            {(match.status === 'completed' || match.status === 'live') && <ShareResultButton match={match} label="Share" />}
          </span>
        </div>

        {needsPens && match.stage === 'knockout' && match.homeScore === match.awayScore && !hasPens && (
          <div className="cm-pens">
            <b>Penalty shoot-out:</b>
            <input
              type="number"
              min="0"
              placeholder="Home"
              value={penalties[match._id]?.home ?? ''}
              onChange={e =>
                setPenalties({ ...penalties, [match._id]: { ...penalties[match._id], home: e.target.value } })
              }
            />
            <input
              type="number"
              min="0"
              placeholder="Away"
              value={penalties[match._id]?.away ?? ''}
              onChange={e =>
                setPenalties({ ...penalties, [match._id]: { ...penalties[match._id], away: e.target.value } })
              }
            />
            <button type="button" className="cm-btn ghost" onClick={() => savePenalties(match)} disabled={busy === 'pens'}>
              Save
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------- render ----------
  return (
    <div className={`cm ${theme === 'light' ? 'light' : ''}`}>
      <style>{css}</style>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h3>Manage competitions</h3>
          <p className="cm-sub">
            Leagues, group-and-knockout cups and friendly matches in one place. Pick a competition to manage its fee,
            groups, fixtures and tables.
          </p>
        </div>

        <button type="button" className="cm-btn ghost" onClick={loadList} disabled={loading}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && (
        <div className="cm-alert error">
          <AlertCircle size={16} /> {error}
        </div>
      )}
      {message && (
        <div className="cm-alert ok">
          <Check size={16} /> {message}
        </div>
      )}

      {loading ? (
        <div className="cm-empty">Loading competitions...</div>
      ) : !list.length ? (
        <div className="cm-empty">No competitions yet. Create one above, then manage it here.</div>
      ) : (
        <div className="cm-grid">
          {list.map(item => (
            <button
              type="button"
              key={item._id}
              className={`cm-card ${selectedId === item._id ? 'active' : ''}`}
              onClick={() => choose(item._id)}
            >
              <span className={`cm-badge ${item.format}`}>{FORMAT_LABELS[item.format] || 'League'}</span>
              <b>{item.name}</b>
              <small>
                {item.season || 'No season'} - {item.status}
              </small>
              <small>
                {item.format === 'friendly'
                  ? `${item.matchCount} friendly matches`
                  : `${item.approvedClubs} clubs - ${item.completedMatches}/${item.matchCount} matches played`}
              </small>
              {item.format !== 'friendly' && (
                <small>{Number(item.registrationFee) > 0 ? `Entry fee ${formatNaira(item.registrationFee)}` : 'Free entry'}</small>
              )}
            </button>
          ))}
        </div>
      )}

      {selectedId && !overview && !error && <div className="cm-empty">Loading competition...</div>}

      {overview && competition && (
        <div className="cm-panel">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <Trophy size={20} />
            <h3 style={{ margin: 0 }}>{competition.name}</h3>
            <span className={`cm-badge ${format}`}>{FORMAT_LABELS[format]}</span>
          </div>

          {overview.champion && (
            <div className="cm-champion" style={{ marginTop: 14 }}>
              <Crown size={20} /> Champion: <ClubBadge club={overview.champion} size={32} />
            </div>
          )}

          <div className="cm-tabs">
            {tabs.map(item => {
              const Icon = item.icon;
              return (
                <button
                  type="button"
                  key={item.id}
                  className={`cm-tab ${tab === item.id ? 'active' : ''}`}
                  onClick={() => setTab(item.id)}
                >
                  <Icon size={14} /> {item.label}
                </button>
              );
            })}
          </div>

          {/* ---------- SETUP ---------- */}
          {tab === 'setup' && edit && (
            <form className="cm-form" onSubmit={saveSetup}>
              <label>
                Name
                <input required value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} />
              </label>
              <label>
                Season
                <input value={edit.season} onChange={e => setEdit({ ...edit, season: e.target.value })} />
              </label>
              <label>
                Status
                <select value={edit.status} onChange={e => setEdit({ ...edit, status: e.target.value })}>
                  <option value="draft">Draft (hidden)</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                </select>
              </label>

              {format !== 'friendly' && (
                <label>
                  Entry fee (₦)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={edit.registrationFee}
                    onChange={e => setEdit({ ...edit, registrationFee: e.target.value })}
                  />
                </label>
              )}

              <label>
                Start date
                <input type="date" value={edit.startDate} onChange={e => setEdit({ ...edit, startDate: e.target.value })} />
              </label>
              <label>
                End date
                <input type="date" value={edit.endDate} onChange={e => setEdit({ ...edit, endDate: e.target.value })} />
              </label>
              {format !== 'friendly' && (
                <label>
                  Registration deadline
                  <input
                    type="date"
                    value={edit.registrationDeadline}
                    onChange={e => setEdit({ ...edit, registrationDeadline: e.target.value })}
                  />
                </label>
              )}

              {format === 'groups' && (
                <>
                  <label>
                    Number of groups
                    <input
                      type="number"
                      min="1"
                      max="16"
                      value={edit.groupCount}
                      onChange={e => setEdit({ ...edit, groupCount: e.target.value })}
                    />
                  </label>
                  <label>
                    Clubs advancing per group
                    <input
                      type="number"
                      min="1"
                      max="8"
                      value={edit.advancePerGroup}
                      onChange={e => setEdit({ ...edit, advancePerGroup: e.target.value })}
                    />
                  </label>
                  <label className="cm-check">
                    <input
                      type="checkbox"
                      checked={edit.hasKnockout}
                      onChange={e => setEdit({ ...edit, hasKnockout: e.target.checked })}
                    />
                    Knockout stage after the groups
                  </label>
                </>
              )}

              {format !== 'friendly' && (
                <label className="cm-check">
                  <input
                    type="checkbox"
                    checked={edit.homeAndAway}
                    onChange={e => setEdit({ ...edit, homeAndAway: e.target.checked })}
                  />
                  Home and away (two legs)
                </label>
              )}

              <label className="wide">
                Description
                <textarea rows={3} value={edit.description} onChange={e => setEdit({ ...edit, description: e.target.value })} />
              </label>

              <div className="wide cm-actions">
                <button className="cm-btn" disabled={busy === 'save'}>
                  {busy === 'save' ? 'Saving...' : 'Save changes'}
                </button>
                <span className="cm-sub" style={{ margin: 0 }}>
                  A new entry fee applies to clubs that pay from now on. Clubs that already paid keep their payment.
                </span>
              </div>
            </form>
          )}

          {/* ---------- GROUPS ---------- */}
          {tab === 'groups' && (
            <>
              <p className="cm-sub">
                Only approved clubs can be drawn. Draw randomly, then adjust any club by hand before generating
                fixtures. Groups lock once fixtures exist.
              </p>

              <div className="cm-actions" style={{ marginTop: 0, marginBottom: 14 }}>
                <button
                  type="button"
                  className="cm-btn"
                  onClick={drawGroups}
                  disabled={busy === 'draw' || !overview.flags.canDrawGroups}
                >
                  <Shuffle size={14} /> {busy === 'draw' ? 'Drawing...' : 'Draw groups randomly'}
                </button>
              </div>

              {!overview.clubs.length ? (
                <div className="cm-empty">No approved clubs have entered yet. Approve entries first.</div>
              ) : (
                <div className="cm-scroll">
                  <table className="cm-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Club</th>
                        <th>Group</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.clubs.map((item, index) => (
                        <tr key={item.registrationId}>
                          <td>{index + 1}</td>
                          <td><ClubBadge club={item.club} size={26} /></td>
                          <td>
                            <select
                              value={item.group || ''}
                              disabled={!overview.flags.canDrawGroups || busy === 'group'}
                              onChange={e => e.target.value && setGroup(item.registrationId, e.target.value)}
                              style={{ background: 'transparent', color: 'inherit', border: '1px solid var(--cm-border)', borderRadius: 6, padding: 6 }}
                            >
                              <option value="">Not drawn</option>
                              {Array.from({ length: competition.groupSettings?.groupCount || 2 }, (_, i) =>
                                String.fromCharCode(65 + i)
                              ).map(letter => (
                                <option key={letter} value={letter}>
                                  Group {letter}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* ---------- FIXTURES ---------- */}
          {tab === 'fixtures' && (
            <>
              <div className="cm-form" style={{ marginBottom: 6 }}>
                <label>
                  First matchday date
                  <input type="date" value={schedule.startDate} onChange={e => setSchedule({ ...schedule, startDate: e.target.value })} />
                </label>
                <label>
                  Days between matchdays
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={schedule.intervalDays}
                    onChange={e => setSchedule({ ...schedule, intervalDays: e.target.value })}
                  />
                </label>
                <label className="cm-check">
                  <input type="checkbox" checked={schedule.replace} onChange={e => setSchedule({ ...schedule, replace: e.target.checked })} />
                  Replace existing fixtures (only if none played)
                </label>
              </div>

              <div className="cm-actions" style={{ marginTop: 0 }}>
                <button type="button" className="cm-btn" onClick={generateFixtures} disabled={busy === 'fixtures'}>
                  <CalendarDays size={14} /> {busy === 'fixtures' ? 'Creating...' : format === 'league' ? 'Generate league fixtures' : 'Generate group fixtures'}
                </button>

                {format === 'groups' && competition.groupSettings?.hasKnockout && (
                  <button
                    type="button"
                    className="cm-btn ghost"
                    onClick={advanceKnockout}
                    disabled={busy === 'knockout'}
                    title="Creates the first knockout round once the groups are finished, then each next round"
                  >
                    <Swords size={14} /> {overview.flags.hasKnockout ? 'Create next knockout round' : 'Start knockout stage'}
                  </button>
                )}
              </div>

              <p className="cm-sub" style={{ marginTop: 12 }}>
                Enter scores and goal events in the Match centre. Knockout matches that finish level need a penalty
                result before the next round can be created.
              </p>

              {!matchesByRound.length ? (
                <div className="cm-empty">No fixtures yet.</div>
              ) : (
                matchesByRound.map(group => (
                  <div key={`${group.stage}-${group.group}-${group.round}`}>
                    <div className="cm-round">
                      {group.stage === 'knockout' ? 'Knockout - ' : group.stage === 'group' ? `Group ${group.group} - ` : ''}
                      {group.round}
                    </div>
                    {group.items.map(match => renderMatch(match))}
                  </div>
                ))
              )}
            </>
          )}

          {/* ---------- TABLES ---------- */}
          {tab === 'tables' && (
            <>
              {!tableGroups.length || !overview.standings.length ? (
                <div className="cm-empty">No approved clubs yet.</div>
              ) : (
                tableGroups.map(([group, rows]) => (
                  <div key={group || 'all'}>
                    {group && <div className="cm-group-head">Group {group}</div>}
                    <div className="cm-scroll">
                      <table className="cm-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Club</th>
                            <th>P</th>
                            <th>W</th>
                            <th>D</th>
                            <th>L</th>
                            <th>GF</th>
                            <th>GA</th>
                            <th>GD</th>
                            <th>Pts</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row, index) => (
                            <tr key={row.club._id}>
                              <td>{index + 1}</td>
                              <td><ClubBadge club={row.club} size={26} /></td>
                              <td>{row.played}</td>
                              <td>{row.wins}</td>
                              <td>{row.draws}</td>
                              <td>{row.losses}</td>
                              <td>{row.goalsFor}</td>
                              <td>{row.goalsAgainst}</td>
                              <td>{row.goalDifference}</td>
                              <td>
                                <b>{row.points}</b>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {/* ---------- FRIENDLIES ---------- */}
          {tab === 'friendlies' && (
            <>
              <form className="cm-form" onSubmit={addFriendly}>
                <label>
                  Home club
                  <ClubSelect
                    required
                    clubs={allClubs}
                    value={friendly.homeClub}
                    placeholder="Select club"
                    disabledIds={[friendly.awayClub].filter(Boolean)}
                    onChange={id => setFriendly({ ...friendly, homeClub: id })}
                  />
                </label>
                <label>
                  Away club
                  <ClubSelect
                    required
                    clubs={allClubs}
                    value={friendly.awayClub}
                    placeholder="Select club"
                    disabledIds={[friendly.homeClub].filter(Boolean)}
                    onChange={id => setFriendly({ ...friendly, awayClub: id })}
                  />
                </label>
                <label>
                  Kick-off
                  <input type="datetime-local" value={friendly.kickoff} onChange={e => setFriendly({ ...friendly, kickoff: e.target.value })} />
                </label>
                <label>
                  Venue
                  <input value={friendly.venue} maxLength={120} onChange={e => setFriendly({ ...friendly, venue: e.target.value })} />
                </label>
                <div className="wide cm-actions" style={{ marginTop: 0 }}>
                  <button className="cm-btn" disabled={busy === 'friendly'}>
                    <Handshake size={14} /> {busy === 'friendly' ? 'Scheduling...' : 'Schedule friendly'}
                  </button>
                </div>
              </form>

              <p className="cm-sub" style={{ marginTop: 12 }}>
                Friendlies need no registration or entry fee, and do not affect any league table. Clubs can message each
                other from their dashboards to arrange them.
              </p>

              {(overview.matches || []).length ? (
                (overview.matches || []).map(match => renderMatch(match))
              ) : (
                <div className="cm-empty">No friendly matches scheduled yet.</div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}


/**
 * Format fields for the "create competition" forms.
 * Renders plain <label> blocks so it adopts the surrounding form's styling.
 * `form` needs: format, homeAndAway, groupCount, advancePerGroup, hasKnockout.
 */
export function CompetitionFormatFields({ form, setForm, allowFriendly = true }) {
  const set = patch => setForm({ ...form, ...patch });

  return (
    <>
      <label>
        Competition format
        <select value={form.format} onChange={e => set({ format: e.target.value })}>
          <option value="league">League (everyone plays everyone)</option>
          <option value="groups">Groups + knockout (Champions League style)</option>
          {allowFriendly && <option value="friendly">Friendly matches</option>}
        </select>
      </label>

      {form.format !== 'friendly' && (
        <label>
          Matches between clubs
          <select value={form.homeAndAway ? 'two' : 'one'} onChange={e => set({ homeAndAway: e.target.value === 'two' })}>
            <option value="two">Home and away (two legs)</option>
            <option value="one">Single match</option>
          </select>
        </label>
      )}

      {form.format === 'groups' && (
        <>
          <label>
            Number of groups
            <input type="number" min="1" max="16" value={form.groupCount} onChange={e => set({ groupCount: e.target.value })} />
          </label>

          <label>
            Clubs advancing per group
            <input
              type="number"
              min="1"
              max="8"
              value={form.advancePerGroup}
              onChange={e => set({ advancePerGroup: e.target.value })}
            />
          </label>

          <label>
            Knockout stage
            <select value={form.hasKnockout ? 'yes' : 'no'} onChange={e => set({ hasKnockout: e.target.value === 'yes' })}>
              <option value="yes">Yes (groups x advancing must be 2, 4, 8 or 16)</option>
              <option value="no">No, groups only</option>
            </select>
          </label>
        </>
      )}
    </>
  );
}

export const emptyFormatFields = {
  format: 'league',
  homeAndAway: true,
  groupCount: '2',
  advancePerGroup: '2',
  hasKnockout: true
};
