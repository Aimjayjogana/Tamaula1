
import React, { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  Users,
  Trophy,
  CalendarDays,
  RefreshCw,
  Check,
  X,
  Clock,
  Shield,
  LogOut,
  ArrowUpRight,
  UserRound,
  ClipboardList,
  ArrowLeftRight,
  MapPin,
  AlertCircle
  , MessageSquare,
  ShieldAlert
} from 'lucide-react';

import { api, downloadFile, goToPayment } from './api';
import SubscriptionGate from './SubscriptionGate';
import Messages, { useUnreadMessages } from './Messages';
import ClubBadge from './ClubBadge';
import { ShareResultButton } from './ResultCard';
import MatchSheetButton from './MatchSheetButton';
import { formatNaira } from './SubscriptionPricing';
import './ClubDashboard.css';

const styles = {
  page: {
    minHeight: '100vh',
    background: '#f0f3f9',
    color: '#151a27',
    padding: '30px 4%',
    fontFamily: 'inherit'
  },
  container: {
    maxWidth: '1400px',
    margin: '0 auto'
  },
  stats: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
    gap: '16px',
    marginBottom: '26px'
  },
  stat: {
    background: '#fff',
    padding: '22px',
    borderRadius: '15px',
    border: '1px solid #e0e6ef'
  },
  statIcon: {
    width: '42px',
    height: '42px',
    borderRadius: '12px',
    background: '#e6ecf5',
    color: '#1e3461',
    display: 'grid',
    placeItems: 'center',
    marginBottom: '15px'
  },
  statNumber: {
    display: 'block',
    fontSize: '29px',
    fontWeight: 800,
    marginBottom: '4px'
  },
  statLabel: {
    color: '#707681',
    fontSize: '12px',
    fontWeight: 700,
    letterSpacing: '1px'
  },
  layout: {
    display: 'grid',
    gridTemplateColumns: '230px minmax(0, 1fr)',
    gap: '22px',
    alignItems: 'start'
  },
  sidebar: {
    background: '#17213c',
    color: '#fff',
    borderRadius: '16px',
    padding: '15px',
    position: 'sticky',
    top: '20px'
  },
  navButton: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '13px 12px',
    border: 0,
    borderRadius: '9px',
    background: 'transparent',
    color: '#d2d9e7',
    cursor: 'pointer',
    textAlign: 'left',
    fontWeight: 650,
    marginBottom: '5px'
  },
  activeNav: {
    background: '#ebae5e',
    color: '#17213c'
  },
  content: {
    minWidth: 0
  },
  panel: {
    background: '#fff',
    border: '1px solid #e0e6ef',
    borderRadius: '15px',
    padding: '22px',
    marginBottom: '20px'
  },
  panelTitle: {
    fontSize: '19px',
    fontWeight: 800,
    margin: '0 0 17px'
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
    gap: '15px'
  },
  card: {
    border: '1px solid #e2e7ef',
    borderRadius: '12px',
    padding: '17px',
    background: '#fff'
  },
  badge: {
    display: 'inline-block',
    borderRadius: '30px',
    padding: '5px 10px',
    fontSize: '11px',
    fontWeight: 800,
    background: '#e7ecf5',
    color: '#1f3664',
    textTransform: 'capitalize'
  },
  tableWrap: {
    overflowX: 'auto'
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    minWidth: '620px'
  },
  th: {
    textAlign: 'left',
    color: '#707681',
    fontSize: '11px',
    letterSpacing: '1px',
    padding: '13px 10px',
    borderBottom: '1px solid #e2e7f0'
  },
  td: {
    padding: '14px 10px',
    borderBottom: '1px solid #e7ecf5',
    fontSize: '13px'
  },
  empty: {
    padding: '35px 15px',
    textAlign: 'center',
    color: '#707681'
  },
  muted: {
    color: '#707681',
    fontSize: '14px'
  },
  button: {
    border: 0,
    borderRadius: '9px',
    padding: '11px 16px',
    cursor: 'pointer',
    fontWeight: 700,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px'
  },
  primary: {
    background: '#17254d',
    color: '#fff'
  },
  light: {
    background: '#e6eaf1',
    color: '#17254d'
  },
  danger: {
    background: '#fee9e7',
    color: '#a52e28'
  },
  error: {
    background: '#fff0ef',
    color: '#a52e28',
    border: '1px solid #ffd5d1',
    padding: '13px',
    borderRadius: '9px',
    marginBottom: '15px',
    fontSize: '13px'
  },
  success: {
    background: '#edf8ed',
    color: '#245b35',
    border: '1px solid #d2ead2',
    padding: '13px',
    borderRadius: '9px',
    marginBottom: '15px',
    fontSize: '13px'
  }
};

const sections = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'players', label: 'Player management', icon: Users },
  { id: 'competitions', label: 'Competitions', icon: Trophy },
  { id: 'matches', label: 'Fixtures & results', icon: CalendarDays },
  { id: 'transfers', label: 'Transfers', icon: ArrowLeftRight },
  { id: 'messages', label: 'Messages', icon: MessageSquare }
];

function formatDate(date) {
  if (!date) return 'Date not set';

  return new Date(date).toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function Status({ value }) {
  return <span style={styles.badge}>{value || 'pending'}</span>;
}

function getId(value) {
  return String(value?._id || value || '');
}

export default function ClubDashboard() {
  const [section, setSection] = useState('overview');
  const unreadMessages = useUnreadMessages();

  const [club, setClub] = useState(null);
  const [players, setPlayers] = useState([]);
  const [competitions, setCompetitions] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [matches, setMatches] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [suspensions, setSuspensions] = useState([]);
  const [blockedForMatch, setBlockedForMatch] = useState([]);
  const [gate, setGate] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const [lineupMatch, setLineupMatch] = useState(null);
  const [selectedPlayers, setSelectedPlayers] = useState([]);

  const user = JSON.parse(
    localStorage.getItem('tamaula_user') || 'null'
  );

  const clubId = getId(club?._id || user?.club);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const results = await Promise.all([
        api('/club/players'),
        api('/club/competitions'),
        api('/club/matches'),
        api('/transfers'),
        api('/club/profile'),
        api('/payments/competition/history').catch(() => ({ payments: [] })),
        api('/club/suspensions').catch(() => ({ suspensions: [] }))
      ]);

      setGate(null);
      setPayments(results[5]?.payments || []);
      setSuspensions(results[6]?.suspensions || []);

      setPlayers(Array.isArray(results[0]) ? results[0] : []);
      setCompetitions(results[1]?.competitions || []);
      setRegistrations(results[1]?.registrations || []);
      setMatches(Array.isArray(results[2]) ? results[2] : []);
      setTransfers(Array.isArray(results[3]) ? results[3] : []);
      setClub(results[4] || null);
    } catch (e) {
      // 402 = the club must pay or renew its subscription first.
      if (e.status === 402 && e.data?.subscriptionRequired) {
        setGate(e.data);
      } else {
        setError(e.message || 'Unable to load club dashboard data.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function decidePlayer(id, status) {
    setBusy(true);
    setError('');
    setNotice('');

    try {
      await api(`/club/players/${id}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });

      setNotice(
        status === 'approved'
          ? 'Player approved successfully.'
          : 'Player application rejected.'
      );

      await loadDashboard();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function registerCompetition(competition) {
    const id = competition._id;

    setBusy(true);
    setError('');
    setNotice('');

    try {
      // Paid competitions go through Paystack.
      if (Number(competition.registrationFee) > 0) {
        const result = await api('/payments/competition/initialize', {
          method: 'POST',
          body: JSON.stringify({ competitionId: id })
        });

        if (!result.authorizationUrl) {
          throw new Error('Payment page could not be opened. Please try again.');
        }

        goToPayment(result.authorizationUrl);
        return;
      }

      await api(`/club/competitions/${id}/register`, {
        method: 'POST',
        body: JSON.stringify({})
      });

      setNotice('Competition registration submitted.');
      await loadDashboard();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  // Transfer decisions now use the dedicated /api/transfers route.
  async function decideTransfer(id, decision) {
    setBusy(true);
    setError('');
    setNotice('');

    try {
      await api(`/transfers/${id}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision })
      });

      setNotice(
        decision === 'approved'
          ? 'Incoming transfer approved successfully.'
          : 'Incoming transfer rejected.'
      );

      await loadDashboard();
    } catch (e) {
      setError(e.message || 'Unable to update transfer request.');
    } finally {
      setBusy(false);
    }
  }

  const suspensionOf = playerId =>
    suspensions.find(item => String(item.playerId) === String(playerId));

  const blockedReason = playerId =>
    blockedForMatch.find(item => String(item.playerId) === String(playerId))?.reason;

  function openLineup(match) {
    setLineupMatch(match);
    setSelectedPlayers([]);
    setBlockedForMatch([]);
    setError('');
    setNotice('');

    // Who is suspended for THIS match (cannot be picked).
    api(`/club/matches/${match._id}/suspended`)
      .then(data => setBlockedForMatch(data.suspended || []))
      .catch(() => setBlockedForMatch([]));
  }

  function toggleLineupPlayer(playerId) {
    setSelectedPlayers(current =>
      current.includes(playerId)
        ? current.filter(id => id !== playerId)
        : [...current, playerId]
    );
  }

  async function submitLineup(e) {
    e.preventDefault();

    if (!selectedPlayers.length) {
      setError('Select at least one approved player.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');

    try {
      await api(`/club/matches/${lineupMatch._id}/lineup`, {
        method: 'PUT',
        body: JSON.stringify({
          players: selectedPlayers.map(playerId => ({
            player: playerId,
            position: '',
            isStarter: true
          }))
        })
      });

      setNotice('Match lineup submitted successfully.');
      setLineupMatch(null);
      setSelectedPlayers([]);
      await loadDashboard();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    localStorage.removeItem('tamaula_token');
    localStorage.removeItem('tamaula_user');
    window.dispatchEvent(new Event('tamaula-auth-change'));
    window.location.href = '/';
  }

  const pendingPlayers = players.filter(
    player => player.status === 'pending'
  );

  const approvedPlayers = players.filter(
    player => player.status === 'approved'
  );

  const incomingTransfers = transfers.filter(transfer =>
    getId(transfer.toClub) === clubId
  );

  const outgoingTransfers = transfers.filter(transfer =>
    getId(transfer.fromClub) === clubId
  );

  const pendingIncomingTransfers = incomingTransfers.filter(
    transfer => transfer.status === 'pending'
  );

  const upcomingMatches = matches.filter(
    match =>
      match.status === 'scheduled' ||
      match.status === 'live'
  );

  const registeredCompetitionIds = registrations.map(registration =>
    getId(registration.competition)
  );

  function renderOverview() {
    return (
      <>
        {suspensions.length > 0 && (
          <div
            style={{
              display: 'flex',
              gap: 12,
              alignItems: 'flex-start',
              background: '#fdecea',
              border: '1px solid #f3b6af',
              color: '#7a1b13',
              borderRadius: 12,
              padding: '14px 16px',
              marginBottom: 18
            }}
          >
            <ShieldAlert size={22} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>
                {suspensions.length} suspended player{suspensions.length === 1 ? '' : 's'}
              </strong>
              <div style={{ fontSize: 13, marginTop: 4, lineHeight: 1.6 }}>
                {suspensions.map(item => (
                  <div key={item.playerId}>
                    {item.name} - {item.bans[0]?.reason}, {item.bans.reduce((n, b) => n + b.remaining, 0)} match(es) to
                    serve ({item.competition?.name})
                  </div>
                ))}
                They cannot be selected in a lineup until the ban is served.
              </div>
            </div>
          </div>
        )}

        <div style={styles.stats}>
          {[
            [Users, approvedPlayers.length, 'APPROVED PLAYERS'],
            [Clock, pendingPlayers.length, 'PENDING APPLICATIONS'],
            [Trophy, registrations.length, 'COMPETITION ENTRIES'],
            [CalendarDays, upcomingMatches.length, 'UPCOMING MATCHES']
          ].map(([Icon, number, label]) => (
            <div style={styles.stat} key={label}>
              <div style={styles.statIcon}>
                <Icon size={21} />
              </div>
              <strong style={styles.statNumber}>{number}</strong>
              <span style={styles.statLabel}>{label}</span>
            </div>
          ))}
        </div>

        <div style={styles.panel}>
          <h2 style={styles.panelTitle}>Pending player applications</h2>

          {pendingPlayers.length === 0 ? (
            <div style={styles.empty}>
              No pending player applications.
            </div>
          ) : (
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>PLAYER</th>
                    <th style={styles.th}>POSITION</th>
                    <th style={styles.th}>JERSEY</th>
                    <th style={styles.th}>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingPlayers.slice(0, 5).map(player => (
                    <tr key={player._id}>
                      <td style={styles.td}>
                        <strong>{player.fullName}</strong>
                      </td>
                      <td style={styles.td}>
                        {player.position || 'Not set'}
                      </td>
                      <td style={styles.td}>
                        {player.jerseyNumber || '—'}
                      </td>
                      <td style={styles.td}>
                        <button
                          style={{
                            ...styles.button,
                            ...styles.primary
                          }}
                          disabled={busy}
                          onClick={() =>
                            decidePlayer(player._id, 'approved')
                          }
                        >
                          <Check size={14} /> Approve
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div style={styles.panel}>
          <h2 style={styles.panelTitle}>Upcoming matches</h2>

          {upcomingMatches.length === 0 ? (
            <div style={styles.empty}>No upcoming matches.</div>
          ) : (
            <div style={styles.grid}>
              {upcomingMatches.slice(0, 4).map(match => (
                <div style={styles.card} key={match._id}>
                  <Status value={match.status} />
                  <h3 style={{ margin: '13px 0 7px', fontSize: '15px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <ClubBadge club={match.homeClub} size={28} />
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#8a96b0' }}>VS</span>
                      <ClubBadge club={match.awayClub} size={28} />
                    </div>
                  </h3>
                  <p style={styles.muted}>
                    {match.competition?.name || 'Competition'}
                  </p>
                  <p style={styles.muted}>
                    <CalendarDays
                      size={14}
                      style={{ verticalAlign: 'middle' }}
                    />
                    {' '}{formatDate(match.kickoff)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={styles.panel}>
          <h2 style={styles.panelTitle}>Incoming transfer requests</h2>

          <p style={{ ...styles.muted, marginBottom: '15px' }}>
            Transfer requests waiting for your club's decision.
          </p>

          {pendingIncomingTransfers.length === 0 ? (
            <div style={styles.empty}>
              No incoming transfer requests awaiting your decision.
            </div>
          ) : (
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>PLAYER</th>
                    <th style={styles.th}>FROM CLUB</th>
                    <th style={styles.th}>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingIncomingTransfers.slice(0, 5).map(transfer => (
                    <tr key={transfer._id}>
                      <td style={styles.td}>
                        <strong>
                          {transfer.player?.fullName || 'Player'}
                        </strong>
                      </td>
                      <td style={styles.td}>
                        <ClubBadge club={transfer.fromClub} size={24} fallback="Free agent" />
                      </td>
                      <td style={styles.td}>
                        <button
                          style={{ ...styles.button, ...styles.light }}
                          onClick={() => setSection('transfers')}
                        >
                          Review request
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </>
    );
  }

  function renderPlayers() {
    return (
      <div style={styles.panel}>
        <h2 style={styles.panelTitle}>Player management</h2>

        <p style={{ ...styles.muted, marginBottom: '20px' }}>
          Review applications and manage players registered under your club.
        </p>

        {players.length === 0 ? (
          <div style={styles.empty}>
            No players are registered with your club yet.
          </div>
        ) : (
          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>PLAYER</th>
                  <th style={styles.th}>POSITION</th>
                  <th style={styles.th}>JERSEY</th>
                  <th style={styles.th}>STATUS</th>
                  <th style={styles.th}>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {players.map(player => (
                  <tr key={player._id}>
                    <td style={styles.td}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px'
                        }}
                      >
                        {player.profilePicture ? (
                          <img
                            src={player.profilePicture}
                            alt={player.fullName}
                            className="club-player-avatar"
                          />
                        ) : (
                          <div className="club-player-avatar-fallback">
                            <UserRound size={18} />
                          </div>
                        )}

                        <div>
                          <strong>{player.fullName}</strong>
                          <div style={styles.muted}>
                            {player.user?.email || ''}
                          </div>

                          {suspensionOf(player._id) && (
                            <span
                              style={{
                                display: 'inline-block',
                                marginTop: 4,
                                background: '#fdecea',
                                color: '#b42318',
                                border: '1px solid #f3b6af',
                                borderRadius: 99,
                                padding: '2px 9px',
                                fontSize: 11,
                                fontWeight: 800
                              }}
                            >
                              SUSPENDED - {suspensionOf(player._id).bans.reduce((n, b) => n + b.remaining, 0)} match(es)
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td style={styles.td}>
                      {player.position || 'Not set'}
                    </td>

                    <td style={styles.td}>
                      {player.jerseyNumber || '—'}
                    </td>

                    <td style={styles.td}>
                      <Status value={player.status} />
                    </td>

                    <td style={styles.td}>
                      {player.status === 'pending' ? (
                        <div style={{ display: 'flex', gap: '7px' }}>
                          <button
                            style={{
                              ...styles.button,
                              ...styles.primary
                            }}
                            disabled={busy}
                            onClick={() =>
                              decidePlayer(player._id, 'approved')
                            }
                          >
                            <Check size={14} />
                          </button>

                          <button
                            style={{
                              ...styles.button,
                              ...styles.danger
                            }}
                            disabled={busy}
                            onClick={() =>
                              decidePlayer(player._id, 'rejected')
                            }
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <span style={styles.muted}>
                          No action available
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  function renderCompetitions() {
    return (
      <div style={styles.panel}>
        <h2 style={styles.panelTitle}>Available competitions</h2>

        <p style={{ ...styles.muted, marginBottom: '20px' }}>
          Explore active competitions and submit an entry for your club.
        </p>

        {competitions.length === 0 ? (
          <div style={styles.empty}>
            There are no active competitions currently.
          </div>
        ) : (
          <div style={styles.grid}>
            {competitions.map(competition => {
              const alreadyRegistered = registeredCompetitionIds.includes(
                String(competition._id)
              );

              return (
                <div style={styles.card} key={competition._id}>
                  <div style={styles.statIcon}>
                    <Trophy size={21} />
                  </div>

                  <h3 style={{ margin: '10px 0' }}>
                    {competition.name}
                  </h3>

                  <p style={styles.muted}>
                    {competition.description || 'TAMAULA competition'}
                  </p>

                  <p style={styles.muted}>
                    Season: {competition.season || 'Not specified'}
                  </p>

                  <p style={styles.muted}>
                    Registration deadline:{' '}
                    {formatDate(competition.registrationDeadline)}
                  </p>

                  <p style={styles.muted}>
                    Registration fee:{' '}
                    {Number(competition.registrationFee) > 0
                      ? formatNaira(competition.registrationFee)
                      : 'Free'}
                  </p>

                  {alreadyRegistered ? (
                    <button
                      style={{ ...styles.button, ...styles.light }}
                      disabled
                    >
                      <Check size={15} /> Registration submitted
                    </button>
                  ) : (
                    <button
                      style={{ ...styles.button, ...styles.primary }}
                      disabled={busy}
                      onClick={() => registerCompetition(competition)}
                    >
                      {Number(competition.registrationFee) > 0
                        ? `Pay ${formatNaira(competition.registrationFee)} & register`
                        : 'Apply for competition'}
                      <ArrowUpRight size={15} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div style={{ marginTop: '25px' }}>
          <h3>My competition registrations</h3>

          {registrations.length === 0 ? (
            <p style={styles.muted}>
              You have not submitted any competition entries.
            </p>
          ) : (
            registrations.map(registration => (
              <div
                key={registration._id}
                style={{
                  ...styles.card,
                  marginTop: '10px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap'
                }}
              >
                <strong>
                  {registration.competition?.name || 'Competition'}
                </strong>
                <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  {(() => {
                    const paid = payments.find(
                      payment =>
                        payment.status === 'success' &&
                        getId(payment.registration) === getId(registration._id)
                    );

                    return paid ? (
                      <button
                        type="button"
                        style={{ ...styles.button, ...styles.light }}
                        onClick={() =>
                          downloadFile(
                            `/payments/competition/receipt/${paid.id}`,
                            `TAMAULA-Receipt-${paid.reference}.pdf`
                          ).catch(e => setError(e.message))
                        }
                      >
                        Receipt
                      </button>
                    ) : null;
                  })()}
                  <Status value={registration.status} />
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  function renderMatches() {
    return (
      <div style={styles.panel}>
        <h2 style={styles.panelTitle}>Fixtures & results</h2>

        {matches.length === 0 ? (
          <div style={styles.empty}>Your club has no fixtures yet.</div>
        ) : (
          <div style={styles.grid}>
            {matches.map(match => (
              <div style={styles.card} key={match._id}>
                <Status value={match.status} />

                <h3 style={{ margin: '14px 0 8px', fontSize: '15px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <ClubBadge club={match.homeClub} size={28} />
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#8a96b0' }}>VS</span>
                      <ClubBadge club={match.awayClub} size={28} />
                    </div>
                </h3>

                <p style={styles.muted}>
                  {match.competition?.name || 'Competition'}
                </p>

                <p style={styles.muted}>
                  <CalendarDays
                    size={14}
                    style={{ verticalAlign: 'middle' }}
                  />
                  {' '}{formatDate(match.kickoff)}
                </p>

                <p style={styles.muted}>
                  <MapPin
                    size={14}
                    style={{ verticalAlign: 'middle' }}
                  />
                  {' '}{match.venue || 'Venue not specified'}
                </p>

                {match.status === 'completed' && (
                  <h2 style={{ fontSize: '24px', margin: '12px 0' }}>
                    {match.homeScore} - {match.awayScore}
                  </h2>
                )}

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 }}>
                  <button
                    style={{
                      ...styles.button,
                      ...styles.primary
                    }}
                    onClick={() => openLineup(match)}
                    disabled={match.status === 'completed'}
                  >
                    <ClipboardList size={15} />
                    Submit lineup
                  </button>

                  <MatchSheetButton matchId={match._id} style={{ color: '#1c3b81' }} />

                  {(match.status === 'completed' || match.status === 'live') && (
                    <ShareResultButton match={match} style={{ color: '#1c3b81' }} />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  function renderTransferTable(items, type) {
    if (items.length === 0) {
      return (
        <div style={styles.empty}>
          {type === 'incoming'
            ? 'No incoming transfer requests.'
            : 'You have not submitted any outgoing transfer requests.'}
        </div>
      );
    }

    return (
      <div style={styles.tableWrap}>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>PLAYER</th>
              <th style={styles.th}>FROM CLUB</th>
              <th style={styles.th}>TO CLUB</th>
              <th style={styles.th}>STATUS</th>
              <th style={styles.th}>DECISION</th>
            </tr>
          </thead>

          <tbody>
            {items.map(transfer => {
              const isIncoming = type === 'incoming';

              const myDecision = isIncoming
                ? transfer.toDecision
                : transfer.fromDecision;

              return (
                <tr key={transfer._id}>
                  <td style={styles.td}>
                    <strong>
                      {transfer.player?.fullName || 'Player'}
                    </strong>
                  </td>

                  <td style={styles.td}>
                    <ClubBadge club={transfer.fromClub} size={24} fallback="Free agent" />
                  </td>

                  <td style={styles.td}>
                    <ClubBadge club={transfer.toClub} size={24} fallback="Not specified" />
                  </td>

                  <td style={styles.td}>
                    <Status value={transfer.status} />
                  </td>

                  <td style={styles.td}>
                    {isIncoming && transfer.status === 'pending' ? (
                      <div style={{ display: 'flex', gap: '7px' }}>
                        <button
                          style={{
                            ...styles.button,
                            ...styles.primary
                          }}
                          disabled={busy}
                          title="Approve transfer"
                          onClick={() =>
                            decideTransfer(transfer._id, 'approved')
                          }
                        >
                          <Check size={14} />
                          Approve
                        </button>

                        <button
                          style={{
                            ...styles.button,
                            ...styles.danger
                          }}
                          disabled={busy}
                          title="Reject transfer"
                          onClick={() =>
                            decideTransfer(transfer._id, 'rejected')
                          }
                        >
                          <X size={14} />
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span style={styles.muted}>
                        {myDecision || transfer.status || 'Pending'}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  function renderTransfers() {
    return (
      <>
        <div style={styles.panel}>
          <h2 style={styles.panelTitle}>Incoming transfer requests</h2>

          <p style={{ ...styles.muted, marginBottom: '20px' }}>
            These are players other clubs have requested to transfer to your
            club. Review each request and approve or reject it.
          </p>

          {renderTransferTable(incomingTransfers, 'incoming')}
        </div>

        <div style={styles.panel}>
          <h2 style={styles.panelTitle}>Outgoing transfer requests</h2>

          <p style={{ ...styles.muted, marginBottom: '20px' }}>
            These are transfer requests your club has submitted to other
            clubs. You can monitor their decisions here.
          </p>

          {renderTransferTable(outgoingTransfers, 'outgoing')}
        </div>
      </>
    );
  }

  if (gate) {
    return <SubscriptionGate reason={gate} onRefresh={loadDashboard} />;
  }

  if (loading) {
    return (
      <main style={styles.page}>
        <div
          style={styles.container}
          className="club-loading"
        >
          <p>Loading your club dashboard...</p>
        </div>
      </main>
    );
  }

  return (
    <main style={styles.page} className="club-dashboard">
      <div style={styles.container}>
        <header className="club-topbar">
          <div className="club-identity">
            <div className="club-logo">
              {club?.logo ? (
                <img
                  src={club.logo}
                  alt={`${club.name || 'Club'} logo`}
                  onError={e => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <Shield size={32} />
              )}
            </div>

            <div>
              <div className="club-brand-label">
                TAMAULA · CLUB WORKSPACE
              </div>

              <h1 className="club-title">
                {club?.name || 'Club Dashboard'}
                <span>.</span>
              </h1>

              <p className="club-subtitle">
                <MapPin size={14} />
                {club?.lga || 'Location not set'}
                {club?.homeGround ? ` · ${club.homeGround}` : ''}
              </p>
            </div>
          </div>

          <div className="club-topbar-actions">
            <div className="club-manager">
              <span className="club-manager-avatar">
                <UserRound size={17} />
              </span>

              <div>
                <strong>{user?.name || 'Club Manager'}</strong>
                <small>Club Manager</small>
              </div>
            </div>

            <button
              className="club-action-button refresh-button"
              onClick={loadDashboard}
            >
              <RefreshCw size={16} />
              Refresh
            </button>

            <button
              className="club-action-button logout-button"
              onClick={logout}
            >
              <LogOut size={16} />
              Sign out
            </button>
          </div>
        </header>

        {error && (
          <div style={styles.error}>
            <AlertCircle
              size={16}
              style={{ verticalAlign: 'middle' }}
            />
            {' '}{error}
          </div>
        )}

        {notice && (
          <div style={styles.success}>
            <Check
              size={16}
              style={{ verticalAlign: 'middle' }}
            />
            {' '}{notice}
          </div>
        )}

        <div
          style={styles.layout}
          className="club-dashboard-layout"
        >
          <aside
            style={styles.sidebar}
            className="club-sidebar"
          >
            <div className="club-sidebar-heading">
              CLUB MENU
            </div>

            {sections.map(item => {
              const Icon = item.icon;
              const active = section === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => setSection(item.id)}
                  className={`club-nav-button ${active ? 'active' : ''}`}
                  style={{
                    ...styles.navButton,
                    ...(active ? styles.activeNav : {})
                  }}
                >
                  <Icon size={18} />
                  {item.label}
                  {item.id === 'messages' && unreadMessages > 0 && (
                    <span
                      style={{
                        marginLeft: 'auto',
                        background: '#e03131',
                        color: '#fff',
                        borderRadius: 99,
                        fontSize: 11,
                        fontWeight: 800,
                        padding: '2px 8px'
                      }}
                    >
                      {unreadMessages}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="club-sidebar-footer">
              <Shield size={15} />
              Club account
            </div>
          </aside>

          <section
            style={styles.content}
            className="club-dashboard-content"
          >
            {section === 'overview' && renderOverview()}
            {section === 'players' && renderPlayers()}
            {section === 'competitions' && renderCompetitions()}
            {section === 'matches' && renderMatches()}
            {section === 'transfers' && renderTransfers()}
            {section === 'messages' && (
              <div>
                <h2 style={{ margin: '0 0 6px' }}>Messages</h2>
                <p style={{ margin: '0 0 16px', color: '#5a606c' }}>
                  Message the administrators, your LGA admin, other clubs and your own
                  players. Use it to arrange friendly matches too.
                </p>
                <Messages theme="light" />
              </div>
            )}
          </section>
        </div>

        {lineupMatch && (
          <div className="club-modal-overlay">
            <div className="club-modal">
              <div className="club-modal-header">
                <h2>Submit match lineup</h2>

                <button
                  style={{
                    ...styles.button,
                    ...styles.danger
                  }}
                  onClick={() => setLineupMatch(null)}
                >
                  <X size={17} />
                </button>
              </div>

              <p style={styles.muted}>
                <ClubBadge club={lineupMatch.homeClub} size={22} />{' '}
                <span style={{ fontWeight: 800 }}>vs</span>{' '}
                <ClubBadge club={lineupMatch.awayClub} size={22} />
              </p>

              <form onSubmit={submitLineup}>
                <p style={{ fontWeight: 700, fontSize: '13px' }}>
                  Select approved players
                </p>

                {approvedPlayers.length === 0 ? (
                  <p style={styles.muted}>
                    You need approved players before submitting a lineup.
                  </p>
                ) : (
                  approvedPlayers.map(player => (
                    <label
                      key={player._id}
                      className="club-lineup-player"
                    >
                      <input
                        type="checkbox"
                        disabled={Boolean(blockedReason(player._id))}
                        checked={selectedPlayers.includes(player._id)}
                        onChange={() =>
                          toggleLineupPlayer(player._id)
                        }
                      />

                      <span style={blockedReason(player._id) ? { opacity: 0.6 } : undefined}>
                        <strong>{player.fullName}</strong>
                        <small>
                          {player.position || 'Position not set'}
                          {' · Jersey '}
                          {player.jerseyNumber || '—'}
                        </small>
                        {blockedReason(player._id) && (
                          <small style={{ color: '#b42318', fontWeight: 800 }}>
                            SUSPENDED: {blockedReason(player._id)}. Cannot play in this match.
                          </small>
                        )}
                      </span>
                    </label>
                  ))
                )}

                <p style={styles.muted}>
                  {selectedPlayers.length} player(s) selected.
                </p>

                <button
                  type="submit"
                  style={{
                    ...styles.button,
                    ...styles.primary,
                    width: '100%',
                    marginTop: '12px'
                  }}
                  disabled={busy || approvedPlayers.length === 0}
                >
                  {busy ? 'Submitting...' : 'Submit lineup'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
