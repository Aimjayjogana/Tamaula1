import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Banknote, Search, RefreshCw, AlertCircle, Check, X, Undo2, BadgeCheck, Clock3, CircleOff } from 'lucide-react';
import { api } from './api';
import ClubBadge, { Avatar } from './ClubBadge';
import { formatNaira, periodLabel } from './SubscriptionPricing';

/* =====================================================
   SUPER ADMIN: CLUB PAYMENTS
   See which clubs have paid, and record payments made
   outside Paystack (cash, bank transfer, POS) or give a
   club free access. Mistakes can be undone exactly.
===================================================== */

const METHODS = [
  { id: 'cash', label: 'Cash' },
  { id: 'bank_transfer', label: 'Bank transfer' },
  { id: 'pos', label: 'POS' },
  { id: 'other', label: 'Other' },
  { id: 'complimentary', label: 'Free (complimentary)' }
];

const METHOD_NAMES = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  pos: 'POS',
  other: 'Other',
  complimentary: 'Complimentary'
};

const day = value =>
  value ? new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

const css = `
.cp-tabs { display:flex; gap:8px; flex-wrap:wrap; margin:0 0 14px; }
.cp-tab { background:transparent; border:1px solid var(--ad-border); color:var(--ad-muted); border-radius:99px; padding:8px 14px; font:inherit; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; gap:7px; align-items:center; }
.cp-tab b { background:rgba(255,255,255,.08); border-radius:99px; padding:1px 8px; font-size:11px; }
.cp-tab.active { background:#f0a53a; color:#0a1533; border-color:#f0a53a; }
.cp-tab.active b { background:rgba(10,21,51,.15); }
.cp-search { position:relative; max-width:360px; margin-bottom:14px; }
.cp-search svg { position:absolute; left:12px; top:12px; color:var(--ad-muted); }
.cp-search input { width:100%; padding:11px 12px 11px 38px; background:var(--ad-panel); color:var(--ad-text); border:1px solid var(--ad-border); border-radius:9px; font:inherit; font-size:14px; }
.cp-pill { display:inline-flex; align-items:center; gap:6px; font-size:11px; font-weight:800; padding:4px 10px; border-radius:99px; white-space:nowrap; }
.cp-pill.active { background:rgba(80,200,120,.16); color:#7be3a1; }
.cp-pill.expired { background:rgba(255,107,107,.16); color:#ff9a9a; }
.cp-pill.unpaid { background:rgba(160,170,190,.18); color:#c3cce0; }
.cp-btn { background:#f0a53a; color:#0a1533; border:0; border-radius:7px; padding:9px 13px; font:inherit; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; gap:6px; align-items:center; white-space:nowrap; }
.cp-btn.ghost { background:transparent; color:var(--ad-text); border:1px solid var(--ad-border); }
.cp-btn.ghost:hover { border-color:#ff8a80; color:#ff8a80; }
.cp-btn:disabled { opacity:.55; cursor:not-allowed; }
.cp-actions { display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-end; }
.cp-sub { display:block; color:var(--ad-muted); font-size:12px; margin-top:2px; }
.cp-overlay { position:fixed; inset:0; z-index:300; background:rgba(3,8,24,.78); display:grid; place-items:center; padding:16px; overflow-y:auto; }
.cp-dialog { width:min(94vw,520px); background:var(--ad-panel); color:var(--ad-text); border:1px solid var(--ad-border); border-radius:16px; padding:20px; display:grid; gap:14px; box-shadow:0 30px 80px rgba(0,0,0,.55); }
.cp-dialog h3 { margin:0; font-size:18px; }
.cp-dialog label { display:grid; gap:6px; font-size:11px; font-weight:800; letter-spacing:.04em; text-transform:uppercase; color:var(--ad-muted); }
.cp-dialog input, .cp-dialog textarea { background:var(--ad-bg); color:var(--ad-text); border:1px solid var(--ad-border); border-radius:8px; padding:11px; font:inherit; font-size:14px; text-transform:none; letter-spacing:0; font-weight:500; }
.cp-methods { display:flex; gap:8px; flex-wrap:wrap; }
.cp-method { border:1px solid var(--ad-border); background:transparent; color:var(--ad-text); border-radius:8px; padding:9px 12px; font:inherit; font-size:12px; font-weight:800; cursor:pointer; text-transform:none; letter-spacing:0; }
.cp-method.on { border-color:#f0a53a; background:rgba(240,165,58,.16); color:#f0a53a; }
.cp-row2 { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
.cp-summary { background:rgba(36,165,215,.1); border:1px solid rgba(36,165,215,.35); border-radius:10px; padding:12px 14px; font-size:13px; line-height:1.6; }
.cp-warn { background:rgba(255,107,107,.1); border:1px solid rgba(255,107,107,.4); border-radius:10px; padding:12px 14px; font-size:13px; line-height:1.6; }
.cp-foot { display:flex; gap:10px; justify-content:flex-end; flex-wrap:wrap; }
@media (max-width:560px) { .cp-row2 { grid-template-columns:1fr; } }
`;

export default function ClubSubscriptions() {
  const [data, setData] = useState({ clubs: [], counts: { all: 0, active: 0, expired: 0, unpaid: 0 } });
  const [pricing, setPricing] = useState(null);
  const [state, setState] = useState('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [payFor, setPayFor] = useState(null);
  const [undoFor, setUndoFor] = useState(null);

  const timer = useRef(null);

  const load = useCallback(async (q, s) => {
    setLoading(true);
    setError('');

    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (s && s !== 'all') params.set('state', s);

      const [clubs, settings] = await Promise.all([
        api(`/admin/subscriptions/clubs?${params.toString()}`),
        api('/admin/settings/subscription')
      ]);

      setData(clubs);
      setPricing(settings.pricing);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => load(query, state), query ? 300 : 0);
    return () => clearTimeout(timer.current);
  }, [query, state, load]);

  const reload = () => load(query, state);

  return (
    <>
      <style>{css}</style>

      <div className="admin-section-heading">
        <div>
          <span className="admin-kicker">PAYMENTS</span>
          <h2>Club payments</h2>
          <p>
            See which clubs have paid. When a club pays you in cash, by bank transfer or at a POS, record it here and
            the club is activated immediately. You can also give a club free access.
          </p>
        </div>

        <button type="button" className="admin-refresh" onClick={reload} disabled={loading}>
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

      <div className="cp-tabs" role="tablist">
        {[
          ['all', 'All clubs', data.counts.all],
          ['active', 'Active', data.counts.active],
          ['expired', 'Expired', data.counts.expired],
          ['unpaid', 'Not paid yet', data.counts.unpaid]
        ].map(([id, label, count]) => (
          <button
            type="button"
            key={id}
            role="tab"
            aria-selected={state === id}
            className={`cp-tab ${state === id ? 'active' : ''}`}
            onClick={() => setState(id)}
          >
            {label} <b>{count}</b>
          </button>
        ))}
      </div>

      <div className="cp-search">
        <Search size={16} />
        <input placeholder="Search clubs..." value={query} maxLength={60} onChange={e => setQuery(e.target.value)} />
      </div>

      {!data.clubs.length ? (
        <div className="admin-empty">{loading ? 'Loading clubs...' : 'No clubs found.'}</div>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Club</th>
                <th>Subscription</th>
                <th>Last payment</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.clubs.map(club => (
                <tr key={club._id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <Avatar src={club.logo} name={club.name} size={38} alt="" />
                      <div style={{ minWidth: 0 }}>
                        <b style={{ fontSize: 14 }}>{club.name}</b>
                        <span className="cp-sub">{club.lga} LGA</span>
                      </div>
                    </div>
                  </td>

                  <td>
                    {club.state === 'active' && (
                      <span className="cp-pill active">
                        <BadgeCheck size={13} /> Active until {day(club.expiryDate)}
                      </span>
                    )}
                    {club.state === 'expired' && (
                      <span className="cp-pill expired">
                        <Clock3 size={13} /> Expired {day(club.expiryDate)}
                      </span>
                    )}
                    {club.state === 'unpaid' && (
                      <span className="cp-pill unpaid">
                        <CircleOff size={13} /> Not paid yet
                      </span>
                    )}
                  </td>

                  <td>
                    {club.lastPayment ? (
                      <>
                        {club.lastPayment.amount > 0 ? formatNaira(club.lastPayment.amount) : 'Free'}
                        <span className="cp-sub">
                          {club.lastPayment.provider === 'manual'
                            ? `${METHOD_NAMES[club.lastPayment.method] || 'Manual'}, recorded by ${club.lastPayment.recordedByName || 'admin'}`
                            : 'Paystack (online)'}
                          {club.lastPayment.paidAt ? ` - ${day(club.lastPayment.paidAt)}` : ''}
                        </span>
                      </>
                    ) : (
                      <span className="cp-sub">No payment yet</span>
                    )}
                  </td>

                  <td>
                    <div className="cp-actions">
                      <button type="button" className="cp-btn" onClick={() => setPayFor(club)}>
                        <Banknote size={14} /> Mark as paid
                      </button>

                      {club.canUndo && (
                        <button type="button" className="cp-btn ghost" onClick={() => setUndoFor(club)}>
                          <Undo2 size={14} /> Undo last
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {payFor && pricing && (
        <MarkPaidDialog
          club={payFor}
          pricing={pricing}
          onClose={() => setPayFor(null)}
          onDone={text => {
            setPayFor(null);
            setMessage(text);
            reload();
          }}
        />
      )}

      {undoFor && (
        <UndoDialog
          club={undoFor}
          onClose={() => setUndoFor(null)}
          onDone={text => {
            setUndoFor(null);
            setMessage(text);
            reload();
          }}
        />
      )}
    </>
  );
}

function useEscape(onClose) {
  useEffect(() => {
    const onKey = event => event.key === 'Escape' && onClose();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
}

function MarkPaidDialog({ club, pricing, onClose, onDone }) {
  const [method, setMethod] = useState('cash');
  const [amount, setAmount] = useState(String(pricing.amount));
  const [months, setMonths] = useState(String(pricing.durationMonths));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEscape(onClose);

  const free = method === 'complimentary';

  const preview = useMemo(() => {
    const m = Number(months);
    if (!Number.isInteger(m) || m < 1 || m > 36) return null;

    const active = club.state === 'active' && club.expiryDate && new Date(club.expiryDate) > new Date();
    const start = active ? new Date(club.expiryDate) : new Date();
    const end = new Date(start);
    end.setMonth(end.getMonth() + m);

    return { end, extends: active };
  }, [months, club]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      const result = await api(`/admin/subscriptions/clubs/${club._id}/mark-paid`, {
        method: 'POST',
        body: JSON.stringify({ method, amount: free ? 0 : amount, months, note })
      });

      onDone(result.message);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="cp-overlay" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <form className="cp-dialog" role="dialog" aria-modal="true" aria-label="Mark club as paid" onSubmit={submit}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <h3>Mark as paid</h3>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'transparent', border: 0, color: 'inherit', cursor: 'pointer' }}>
            <X size={20} />
          </button>
        </div>

        <ClubBadge club={club} size={40} />

        {error && (
          <div className="admin-alert error" style={{ margin: 0 }}>
            <AlertCircle size={16} /> {error}
          </div>
        )}

        <label>
          How did the club pay?
          <div className="cp-methods">
            {METHODS.map(item => (
              <button
                type="button"
                key={item.id}
                className={`cp-method ${method === item.id ? 'on' : ''}`}
                onClick={() => setMethod(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </label>

        <div className="cp-row2">
          <label>
            Amount received (₦)
            <input
              type="number"
              min="0"
              step="0.01"
              required={!free}
              disabled={free}
              value={free ? '0' : amount}
              onChange={e => setAmount(e.target.value)}
            />
          </label>

          <label>
            Period (months)
            <input type="number" min="1" max="36" step="1" required value={months} onChange={e => setMonths(e.target.value)} />
          </label>
        </div>

        <span style={{ fontSize: 12, opacity: 0.7, marginTop: -6 }}>
          Current price: {formatNaira(pricing.amount)} per {periodLabel(pricing.durationMonths)}.
        </span>

        <label>
          Receipt number or note (optional)
          <textarea rows={2} maxLength={300} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Bank transfer ref 0045-2211, received by Musa" />
        </label>

        {preview && (
          <div className="cp-summary">
            {club.name} will be active until{' '}
            <b>{preview.end.toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })}</b>
            {preview.extends ? ' (added to the time they already have).' : '.'}
            <br />
            The club is told by message and email.
          </div>
        )}

        <div className="cp-foot">
          <button type="button" className="cp-btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="cp-btn" disabled={busy || !preview}>
            <Check size={14} /> {busy ? 'Saving...' : 'Confirm payment'}
          </button>
        </div>
      </form>
    </div>
  );
}

function UndoDialog({ club, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEscape(onClose);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      const result = await api(`/admin/subscriptions/clubs/${club._id}/undo`, {
        method: 'POST',
        body: JSON.stringify({ reason })
      });

      onDone(result.message);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="cp-overlay" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <form className="cp-dialog" role="dialog" aria-modal="true" aria-label="Undo payment" onSubmit={submit}>
        <h3>Undo the last manual payment</h3>

        <ClubBadge club={club} size={40} />

        <div className="cp-warn">
          The club goes back exactly to how it was before that payment was recorded
          {club.state === 'active' ? ', so it may lose access right away' : ''}. The club is told by message and email.
        </div>

        {error && (
          <div className="admin-alert error" style={{ margin: 0 }}>
            <AlertCircle size={16} /> {error}
          </div>
        )}

        <label>
          Reason
          <textarea
            required
            rows={2}
            maxLength={300}
            value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder="e.g. Transfer did not arrive / recorded for the wrong club"
          />
        </label>

        <div className="cp-foot">
          <button type="button" className="cp-btn ghost" onClick={onClose}>
            Keep payment
          </button>
          <button className="cp-btn" disabled={busy || !reason.trim()} style={{ background: '#ff6b6b', color: '#fff' }}>
            <Undo2 size={14} /> {busy ? 'Undoing...' : 'Undo payment'}
          </button>
        </div>
      </form>
    </div>
  );
}
