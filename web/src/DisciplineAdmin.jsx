import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, RefreshCw, AlertCircle, Check, Save } from 'lucide-react';
import { api } from './api';
import ClubBadge from './ClubBadge';

/* =====================================================
   SUPER ADMIN: DISCIPLINE
   Rules for automatic suspensions + everyone currently
   suspended. Bans are worked out from recorded cards, so
   fixing a wrongly recorded card lifts the ban by itself.
===================================================== */

function when(value) {
  if (!value) return 'Not scheduled yet';
  return new Date(value).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function DisciplineAdmin() {
  const [form, setForm] = useState({ enabled: true, yellowCardsForSuspension: '3', yellowSuspensionMatches: '1', redCardSuspensionMatches: '1' });
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [rules, suspensions] = await Promise.all([api('/admin/settings/discipline'), api('/admin/discipline/suspensions')]);

      setForm({
        enabled: rules.rules.enabled,
        yellowCardsForSuspension: String(rules.rules.yellowCardsForSuspension),
        yellowSuspensionMatches: String(rules.rules.yellowSuspensionMatches),
        redCardSuspensionMatches: String(rules.rules.redCardSuspensionMatches)
      });
      setList(suspensions.suspensions || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');

    try {
      const result = await api('/admin/settings/discipline', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: form.enabled,
          yellowCardsForSuspension: form.yellowCardsForSuspension,
          yellowSuspensionMatches: form.yellowSuspensionMatches,
          redCardSuspensionMatches: form.redCardSuspensionMatches
        })
      });

      setMessage(result.message);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  const number = (key, min, max) => (
    <input
      type="number"
      min={min}
      max={max}
      required
      value={form[key]}
      onChange={e => setForm({ ...form, [key]: e.target.value })}
    />
  );

  return (
    <>
      <div className="admin-section-heading">
        <div>
          <span className="admin-kicker">FAIR PLAY</span>
          <h2>Discipline and suspensions</h2>
          <p>
            Suspensions are automatic. When a match is completed, cards decide who is banned, and suspended players
            cannot be picked in a club's lineup. Friendly matches never count.
          </p>
        </div>

        <button type="button" className="admin-refresh" onClick={load} disabled={loading}>
          <RefreshCw size={16} />
          <span>Reload</span>
        </button>
      </div>

      {error && (
        <div className="admin-alert error">
          <AlertCircle size={18} /> {error}
        </div>
      )}
      {message && (
        <div className="admin-alert success">
          <Check size={18} /> {message}
        </div>
      )}

      <div className="admin-form-card">
        <h3>
          <ShieldAlert size={19} /> Suspension rules
        </h3>

        <form className="admin-form" onSubmit={save}>
          <label style={{ display: 'flex', flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'flex-start' }} className="wide">
            <input
              type="checkbox"
              style={{ width: 'auto' }}
              checked={form.enabled}
              onChange={e => setForm({ ...form, enabled: e.target.checked })}
            />
            Automatic suspensions are ON
          </label>

          <label>
            Yellow cards before a ban
            {number('yellowCardsForSuspension', 1, 10)}
          </label>

          <label>
            Ban after those yellow cards (matches)
            {number('yellowSuspensionMatches', 1, 5)}
          </label>

          <label>
            Red card ban (matches)
            {number('redCardSuspensionMatches', 1, 10)}
          </label>

          <p className="wide" style={{ margin: 0, fontSize: 12, color: 'var(--ad-muted)', lineHeight: 1.6 }}>
            Yellow cards are counted per competition. A red card, or two yellow cards in the same match, is a
            dismissal and carries the red card ban (the yellows of a dismissal are not counted again). Bans are served
            in the club's next matches of that competition.
          </p>

          <div className="wide">
            <button className="admin-primary" type="submit" disabled={saving}>
              <Save size={14} /> {saving ? 'Saving...' : 'Save rules'}
            </button>
          </div>
        </form>
      </div>

      <div className="admin-section-heading" style={{ marginTop: 26 }}>
        <div>
          <h2>Currently suspended ({list.length})</h2>
        </div>
      </div>

      {!list.length ? (
        <div className="admin-empty">{loading ? 'Loading...' : 'Nobody is suspended right now.'}</div>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Player</th>
                <th>Club</th>
                <th>Competition</th>
                <th>Reason</th>
                <th>Still to serve</th>
                <th>Next match</th>
              </tr>
            </thead>
            <tbody>
              {list.map(item => (
                <tr key={`${item.competition._id}-${item.playerId}`}>
                  <td>
                    <b>{item.name}</b>
                    {item.jerseyNumber ? <small style={{ display: 'block', opacity: 0.65 }}>#{item.jerseyNumber}</small> : null}
                  </td>
                  <td>
                    <ClubBadge club={item.club} size={26} />
                  </td>
                  <td>{item.competition.name}</td>
                  <td>{item.bans[0]?.reason}</td>
                  <td>
                    {item.bans.reduce((sum, ban) => sum + ban.remaining, 0)} match
                    {item.bans.reduce((sum, ban) => sum + ban.remaining, 0) === 1 ? '' : 'es'}
                  </td>
                  <td>{when(item.bans[0]?.nextMatch?.kickoff)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
