
import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Shield,
  Users,
  Trophy,
  CalendarDays,
  UserCheck,
  Plus,
  RefreshCw,
  LogOut,
  MapPin,
  Clock,
  CheckCircle2,
  XCircle,
  Menu,
  X,
  ChevronRight,
  AlertCircle,
  ClipboardList,
  Flag,
  UserMinus,
  MessageSquare
} from 'lucide-react';

import { api } from '../api';
import CompetitionManager, { CompetitionFormatFields, emptyFormatFields } from '../CompetitionManager';
import Messages from '../Messages';
import ClubBadge, { ClubSelect, Avatar } from '../ClubBadge';
import MatchSheetButton from '../MatchSheetButton';
import { ShareResultButton } from '../ResultCard';
import { useUnreadMessages } from '../Messages';

/* =====================================================
   HELPERS
===================================================== */

const initialSummary = {
  totalClubs: 0,
  approvedClubs: 0,
  pendingClubs: 0,
  totalPlayers: 0,
  totalCompetitions: 0,
  activeCompetitions: 0,
  totalMatches: 0,
  activeCallUps: 0
};

function recordsFrom(response, keys = []) {
  if (Array.isArray(response)) return response;

  for (const key of keys) {
    if (Array.isArray(response?.[key])) return response[key];
  }

  return [];
}

function formatDate(value) {
  if (!value) return 'Not set';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Not set';

  return date.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function getId(value) {
  if (!value) return '';
  return typeof value === 'object' ? value._id || value.id || '' : value;
}

function getPlayerName(player) {
  return player?.fullName || player?.name || 'Unknown player';
}

function getClubName(club) {
  return club?.name || 'Unknown club';
}

/* =====================================================
   MAIN DASHBOARD
===================================================== */

export default function LgaAdminDashboard() {
  const [activeTab, setActiveTab] = useState('overview');
  const unreadMessages = useUnreadMessages();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [summary, setSummary] = useState(initialSummary);
  const [clubs, setClubs] = useState([]);
  const [players, setPlayers] = useState([]);
  const [competitions, setCompetitions] = useState([]);
  const [matches, setMatches] = useState([]);
  const [callUps, setCallUps] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [showCompetitionForm, setShowCompetitionForm] = useState(false);
  const [showMatchForm, setShowMatchForm] = useState(false);
  const [showCallUpForm, setShowCallUpForm] = useState(false);

  const [competitionForm, setCompetitionForm] = useState({
    ...emptyFormatFields,
    name: '',
    description: '',
    season: '',
    startDate: '',
    endDate: '',
    registrationDeadline: '',
    registrationFee: '0',
    approvedClubsOnly: true,
    activeSubscriptionRequired: true
  });

  const [matchForm, setMatchForm] = useState({
    competition: '',
    homeClub: '',
    awayClub: '',
    kickoff: '',
    venue: '',
    round: ''
  });

  const [callUpForm, setCallUpForm] = useState({
    player: '',
    squadName: '',
    category: 'Senior',
    startDate: '',
    endDate: '',
    notes: ''
  });

  const [submitting, setSubmitting] = useState(false);
  const [releasingId, setReleasingId] = useState('');

  const [clubSearch, setClubSearch] = useState('');
  const [playerSearch, setPlayerSearch] = useState('');

  const storedUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('tamaula_user') || 'null');
    } catch {
      return null;
    }
  })();

  const adminName = storedUser?.name || 'LGA Administrator';
  const adminLga = storedUser?.lga || 'Assigned LGA';

  /* =====================================================
     LOAD DASHBOARD DATA
  ===================================================== */

  const loadDashboard = useCallback(async (showRefresh = false) => {
    if (showRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError('');

    try {
      const [
        summaryResult,
        clubsResult,
        playersResult,
        competitionsResult,
        matchesResult,
        callUpsResult
      ] = await Promise.all([
        api('/lga-admin/summary'),
        api('/lga-admin/clubs'),
        api('/lga-admin/players'),
        api('/lga-admin/competitions'),
        api('/lga-admin/matches'),
        api('/lga-admin/call-ups')
      ]);

      setSummary({
        ...initialSummary,
        ...(summaryResult?.summary || summaryResult || {})
      });

      setClubs(recordsFrom(clubsResult, ['clubs']));
      setPlayers(recordsFrom(playersResult, ['players']));
      setCompetitions(recordsFrom(competitionsResult, ['competitions']));
      setMatches(recordsFrom(matchesResult, ['matches']));
      setCallUps(recordsFrom(callUpsResult, ['callUps', 'callups']));
    } catch (err) {
      setError(err.message || 'Unable to load your LGA dashboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  /* =====================================================
     NOTIFICATIONS
  ===================================================== */

  function showMessage(message) {
    setNotice(message);

    window.setTimeout(() => {
      setNotice('');
    }, 4500);
  }

  function changeTab(tab) {
    setActiveTab(tab);
    setSidebarOpen(false);
    setError('');
  }

  /* =====================================================
     CREATE COMPETITION
  ===================================================== */

  async function createCompetition(e) {
    e.preventDefault();

    if (!competitionForm.name.trim()) {
      setError('Enter a competition name.');
      return;
    }

    if (
      competitionForm.startDate &&
      competitionForm.endDate &&
      new Date(competitionForm.endDate) < new Date(competitionForm.startDate)
    ) {
      setError('The competition end date cannot be before its start date.');
      return;
    }

    if (
      competitionForm.registrationDeadline &&
      competitionForm.startDate &&
      new Date(competitionForm.registrationDeadline) >
        new Date(competitionForm.startDate)
    ) {
      setError('The registration deadline cannot be after the start date.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      await api('/lga-admin/competitions', {
        method: 'POST',
        body: JSON.stringify({
          name: competitionForm.name,
          description: competitionForm.description,
          season: competitionForm.season,
          startDate: competitionForm.startDate || null,
          endDate: competitionForm.endDate || null,
          registrationDeadline:
            competitionForm.registrationDeadline || null,
          registrationFee: Number(competitionForm.registrationFee || 0),
          format: competitionForm.format,
          homeAndAway: competitionForm.homeAndAway,
          groupCount: competitionForm.groupCount,
          advancePerGroup: competitionForm.advancePerGroup,
          hasKnockout: competitionForm.hasKnockout,
          eligibility: {
            approvedClubsOnly: competitionForm.approvedClubsOnly,
            activeSubscriptionRequired:
              competitionForm.activeSubscriptionRequired
          }
        })
      });

      setCompetitionForm({
        ...emptyFormatFields,
        name: '',
        description: '',
        season: '',
        startDate: '',
        endDate: '',
        registrationDeadline: '',
        registrationFee: '0',
        approvedClubsOnly: true,
        activeSubscriptionRequired: true
      });

      setShowCompetitionForm(false);
      showMessage('LGA competition created successfully.');
      await loadDashboard(true);
    } catch (err) {
      setError(err.message || 'Could not create competition.');
    } finally {
      setSubmitting(false);
    }
  }

  /* =====================================================
     CREATE MATCH
  ===================================================== */

  async function createMatch(e) {
    e.preventDefault();

    if (!matchForm.competition || !matchForm.homeClub || !matchForm.awayClub) {
      setError('Select a competition and both participating clubs.');
      return;
    }

    if (matchForm.homeClub === matchForm.awayClub) {
      setError('A club cannot play against itself.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      await api('/lga-admin/matches', {
        method: 'POST',
        body: JSON.stringify({
          competition: matchForm.competition,
          homeClub: matchForm.homeClub,
          awayClub: matchForm.awayClub,
          kickoff: matchForm.kickoff || null,
          venue: matchForm.venue,
          round: matchForm.round
        })
      });

      setMatchForm({
        competition: '',
        homeClub: '',
        awayClub: '',
        kickoff: '',
        venue: '',
        round: ''
      });

      setShowMatchForm(false);
      showMessage('Match scheduled successfully.');
      await loadDashboard(true);
    } catch (err) {
      setError(err.message || 'Could not schedule match.');
    } finally {
      setSubmitting(false);
    }
  }

  /* =====================================================
     CREATE PLAYER CALL-UP
  ===================================================== */

  async function createCallUp(e) {
    e.preventDefault();

    if (!callUpForm.player || !callUpForm.squadName.trim()) {
      setError('Select a player and enter the squad name.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      await api('/lga-admin/call-ups', {
        method: 'POST',
        body: JSON.stringify({
          player: callUpForm.player,
          squadName: callUpForm.squadName,
          category: callUpForm.category,
          startDate: callUpForm.startDate || null,
          endDate: callUpForm.endDate || null,
          notes: callUpForm.notes
        })
      });

      setCallUpForm({
        player: '',
        squadName: '',
        category: 'Senior',
        startDate: '',
        endDate: '',
        notes: ''
      });

      setShowCallUpForm(false);
      showMessage('Player selected for the LGA squad.');
      await loadDashboard(true);
    } catch (err) {
      setError(err.message || 'Could not create player call-up.');
    } finally {
      setSubmitting(false);
    }
  }

  /* =====================================================
     RELEASE PLAYER CALL-UP
  ===================================================== */

  async function releaseCallUp(id) {
    const confirmed = window.confirm(
      'Are you sure you want to release this player from the LGA squad?'
    );

    if (!confirmed) return;

    setReleasingId(id);
    setError('');

    try {
      await api(`/lga-admin/call-ups/${id}/release`, {
        method: 'PATCH',
        body: JSON.stringify({
          releaseNotes: 'Released by LGA Administrator'
        })
      });

      showMessage('Player released from the LGA squad.');
      await loadDashboard(true);
    } catch (err) {
      setError(err.message || 'Could not release player.');
    } finally {
      setReleasingId('');
    }
  }

  /* =====================================================
     NAVIGATION
  ===================================================== */

  const navigation = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'clubs', label: 'Clubs', icon: Shield },
    { id: 'players', label: 'Players', icon: Users },
    { id: 'competitions', label: 'Competitions', icon: Trophy },
    { id: 'matches', label: 'Matches', icon: CalendarDays },
    { id: 'callups', label: 'LGA Call-ups', icon: UserCheck },
    { id: 'messages', label: 'Messages', icon: MessageSquare }
  ];

  /* =====================================================
     SHARED COMPONENTS
  ===================================================== */

  function StatCard({ label, value, icon: Icon, color, description }) {
    return (
      <div className="lga-stat-card">
        <div
          className="lga-stat-icon"
          style={{ background: `${color}18`, color }}
        >
          <Icon size={21} />
        </div>

        <div className="lga-stat-value">{value ?? 0}</div>
        <div className="lga-stat-label">{label}</div>
        {description && (
          <div className="lga-stat-description">{description}</div>
        )}
      </div>
    );
  }

  function EmptyState({ icon: Icon, title, description }) {
    return (
      <div className="lga-empty">
        <div className="lga-empty-icon">
          <Icon size={28} />
        </div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    );
  }

  function SectionHeading({ eyebrow, title, description, action }) {
    return (
      <div className="lga-section-heading">
        <div>
          <span className="lga-eyebrow">{eyebrow}</span>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </div>
    );
  }

  function StatusBadge({ status }) {
    const normalized = String(status || 'unknown').toLowerCase();

    return (
      <span className={`lga-status lga-status-${normalized}`}>
        {normalized.replaceAll('_', ' ')}
      </span>
    );
  }

  function SearchBox({ value, onChange, placeholder }) {
    return (
      <div className="lga-search">
        <input
          type="search"
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
        />
      </div>
    );
  }

  /* =====================================================
     OVERVIEW
  ===================================================== */

  function Overview() {
    const recentMatches = [...matches]
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .slice(0, 5);

    const activeCallUps = callUps.filter(item => item.status === 'active');

    return (
      <>
        <SectionHeading
          eyebrow="LGA ADMINISTRATION"
          title={`Welcome, ${adminName}`}
          description={`Manage grassroots football activities in ${adminLga} Local Government Area.`}
          action={
            <button
              className="lga-button lga-button-light"
              onClick={() => loadDashboard(true)}
              disabled={refreshing}
              type="button"
            >
              <RefreshCw size={16} className={refreshing ? 'lga-spin' : ''} />
              Refresh
            </button>
          }
        />

        <div className="lga-location-banner">
          <div className="lga-location-icon">
            <MapPin size={21} />
          </div>
          <div>
            <strong>{adminLga} LGA</strong>
            <span>Your administrator access is limited to this LGA.</span>
          </div>
          <Shield size={23} />
        </div>

        <div className="lga-stats-grid">
          <StatCard
            label="Total Clubs"
            value={summary.totalClubs}
            icon={Shield}
            color="#2563eb"
            description={`${summary.approvedClubs || 0} approved`}
          />

          <StatCard
            label="Registered Players"
            value={summary.totalPlayers}
            icon={Users}
            color="#0f388a"
            description="Players in your LGA"
          />

          <StatCard
            label="Competitions"
            value={summary.totalCompetitions}
            icon={Trophy}
            color="#a16207"
            description={`${summary.activeCompetitions || 0} active`}
          />

          <StatCard
            label="Matches"
            value={summary.totalMatches}
            icon={CalendarDays}
            color="#7c3aed"
            description="LGA competition matches"
          />

          <StatCard
            label="Active Call-ups"
            value={summary.activeCallUps}
            icon={UserCheck}
            color="#db2777"
            description="Players representing your LGA"
          />

          <StatCard
            label="Pending Clubs"
            value={summary.pendingClubs}
            icon={Clock}
            color="#d97706"
            description="Awaiting Super Admin review"
          />
        </div>

        <div className="lga-overview-grid">
          <div className="lga-panel">
            <div className="lga-panel-heading">
              <div>
                <h3>Recent matches</h3>
                <p>Your LGA competition fixtures</p>
              </div>
              <button
                type="button"
                className="lga-text-button"
                onClick={() => changeTab('matches')}
              >
                View all <ChevronRight size={15} />
              </button>
            </div>

            {recentMatches.length ? (
              <div className="lga-recent-list">
                {recentMatches.map(match => (
                  <div className="lga-recent-match" key={match._id}>
                    <div className="lga-match-teams">
                      <strong><ClubBadge club={match.homeClub} size={26} /></strong>
                      <span>vs</span>
                      <strong><ClubBadge club={match.awayClub} size={26} /></strong>
                    </div>

                    <div className="lga-recent-meta">
                      <span>{formatDate(match.kickoff)}</span>
                      <StatusBadge status={match.status} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={CalendarDays}
                title="No matches yet"
                description="Matches created for your LGA competitions will appear here."
              />
            )}
          </div>

          <div className="lga-panel">
            <div className="lga-panel-heading">
              <div>
                <h3>Active LGA squad</h3>
                <p>Players currently called up</p>
              </div>
              <button
                type="button"
                className="lga-text-button"
                onClick={() => changeTab('callups')}
              >
                View all <ChevronRight size={15} />
              </button>
            </div>

            {activeCallUps.length ? (
              <div className="lga-recent-list">
                {activeCallUps.slice(0, 5).map(item => (
                  <div className="lga-callup-person" key={item._id}>
                    <div className="lga-avatar">
                      {getPlayerName(item.player).charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <strong>{getPlayerName(item.player)}</strong>
                      <span>{item.squadName || 'LGA squad'}</span>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={UserCheck}
                title="No active call-ups"
                description="Select players from clubs in your LGA to build an LGA squad."
              />
            )}
          </div>
        </div>

        <div className="lga-quick-actions">
          <h3>Quick actions</h3>

          <div className="lga-quick-grid">
            <button
              type="button"
              onClick={() => {
                setShowCompetitionForm(true);
                changeTab('competitions');
              }}
            >
              <Trophy size={20} />
              <span>Create competition</span>
              <Plus size={17} />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowMatchForm(true);
                changeTab('matches');
              }}
            >
              <CalendarDays size={20} />
              <span>Schedule match</span>
              <Plus size={17} />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowCallUpForm(true);
                changeTab('callups');
              }}
            >
              <UserCheck size={20} />
              <span>Select LGA player</span>
              <Plus size={17} />
            </button>
          </div>
        </div>
      </>
    );
  }

  /* =====================================================
     CLUBS
  ===================================================== */

  function ClubsPage() {
    const filtered = clubs.filter(club =>
      [
        club.name,
        club.lga,
        club.homeGround,
        club.contactEmail
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(clubSearch.toLowerCase())
    );

    return (
      <>
        <SectionHeading
          eyebrow="LGA CLUB DIRECTORY"
          title="Clubs"
          description={`View football clubs registered in ${adminLga}. Club approval is handled by the Super Admin.`}
        />

        <div className="lga-toolbar">
          {SearchBox({
            value: clubSearch,
            onChange: setClubSearch,
            placeholder: 'Search clubs...'
          })}
          <span className="lga-record-count">{filtered.length} clubs</span>
        </div>

        {filtered.length ? (
          <div className="lga-table-wrap">
            <table className="lga-table">
              <thead>
                <tr>
                  <th>Club</th>
                  <th>Home ground</th>
                  <th>Status</th>
                  <th>Subscription</th>
                </tr>
              </thead>

              <tbody>
                {filtered.map(club => (
                  <tr key={club._id}>
                    <td>
                      <div className="lga-table-person">
                        <Avatar src={club.logo} name={club.name} size={42} alt="" />
                        <div>
                          <strong>{club.name}</strong>
                          <span>{club.contactEmail || club.contactPhone || 'No contact details'}</span>
                        </div>
                      </div>
                    </td>

                    <td>{club.homeGround || 'Not provided'}</td>
                    <td><StatusBadge status={club.status} /></td>
                    <td><StatusBadge status={club.subscriptionStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={Shield}
            title="No clubs found"
            description="There are no matching clubs in your LGA."
          />
        )}
      </>
    );
  }

  /* =====================================================
     PLAYERS
  ===================================================== */

  function PlayersPage() {
    const filtered = players.filter(player => {
      const clubName = getClubName(player.club);

      return [
        getPlayerName(player),
        player.position,
        player.username,
        clubName
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(playerSearch.toLowerCase());
    });

    return (
      <>
        <SectionHeading
          eyebrow="PLAYER DIRECTORY"
          title="Players"
          description={`Players registered with clubs in ${adminLga}.`}
        />

        <div className="lga-toolbar">
          {SearchBox({
            value: playerSearch,
            onChange: setPlayerSearch,
            placeholder: 'Search players by name, club or position...'
          })}
          <span className="lga-record-count">{filtered.length} players</span>
        </div>

        {filtered.length ? (
          <div className="lga-table-wrap">
            <table className="lga-table">
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Club</th>
                  <th>Position</th>
                  <th>Jersey</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {filtered.map(player => (
                  <tr key={player._id}>
                    <td>
                      <div className="lga-table-person">
                        <div className="lga-avatar">
                          {player.profilePicture ? (
                            <img src={player.profilePicture} alt="" />
                          ) : (
                            getPlayerName(player).charAt(0).toUpperCase()
                          )}
                        </div>
                        <div>
                          <strong>{getPlayerName(player)}</strong>
                          <span>{player.username || player.email || 'Player'}</span>
                        </div>
                      </div>
                    </td>

                    <td><ClubBadge club={player.club} size={24} fallback="Unknown club" /></td>
                    <td>{player.position || 'Not specified'}</td>
                    <td>{player.jerseyNumber ? `#${player.jerseyNumber}` : '—'}</td>
                    <td><StatusBadge status={player.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={Users}
            title="No players found"
            description="Players belonging to clubs in your LGA will appear here."
          />
        )}
      </>
    );
  }

  /* =====================================================
     COMPETITIONS
  ===================================================== */

  function CompetitionsPage() {
    return (
      <>
        <SectionHeading
          eyebrow="LGA COMPETITION MANAGEMENT"
          title="Competitions"
          description={`Create and manage competitions for ${adminLga}. These competitions remain within your LGA.`}
          action={
            <button
              type="button"
              className="lga-button lga-button-primary"
              onClick={() => setShowCompetitionForm(v => !v)}
            >
              <Plus size={17} />
              New competition
            </button>
          }
        />

        {showCompetitionForm && (
          <form className="lga-form-panel" onSubmit={createCompetition}>
            <div className="lga-form-heading">
              <div>
                <h3>Create LGA competition</h3>
                <p>The backend assigns your LGA automatically.</p>
              </div>
              <button
                type="button"
                className="lga-icon-button"
                onClick={() => setShowCompetitionForm(false)}
                aria-label="Close form"
              >
                <X size={19} />
              </button>
            </div>

            <div className="lga-form-grid">
              <label>
                Competition name *
                <input
                  required
                  value={competitionForm.name}
                  onChange={e => setCompetitionForm({
                    ...competitionForm,
                    name: e.target.value
                  })}
                  placeholder="e.g. Local Government League"
                />
              </label>

              <label>
                Season
                <input
                  value={competitionForm.season}
                  onChange={e => setCompetitionForm({
                    ...competitionForm,
                    season: e.target.value
                  })}
                  placeholder="e.g. 2026/2027"
                />
              </label>

              <label>
                Start date
                <input
                  type="date"
                  value={competitionForm.startDate}
                  onChange={e => setCompetitionForm({
                    ...competitionForm,
                    startDate: e.target.value
                  })}
                />
              </label>

              <label>
                End date
                <input
                  type="date"
                  value={competitionForm.endDate}
                  onChange={e => setCompetitionForm({
                    ...competitionForm,
                    endDate: e.target.value
                  })}
                />
              </label>

              <label>
                Registration deadline
                <input
                  type="date"
                  value={competitionForm.registrationDeadline}
                  onChange={e => setCompetitionForm({
                    ...competitionForm,
                    registrationDeadline: e.target.value
                  })}
                />
              </label>

              <label>
                Registration fee (₦)
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={competitionForm.registrationFee}
                  onChange={e => setCompetitionForm({
                    ...competitionForm,
                    registrationFee: e.target.value
                  })}
                />
              </label>

              <CompetitionFormatFields
                form={competitionForm}
                setForm={setCompetitionForm}
              />

              <label className="lga-full-field">
                Description
                <textarea
                  rows="3"
                  value={competitionForm.description}
                  onChange={e => setCompetitionForm({
                    ...competitionForm,
                    description: e.target.value
                  })}
                  placeholder="Describe the competition..."
                />
              </label>
            </div>

            <div className="lga-checkbox-group">
              <label>
                <input
                  type="checkbox"
                  checked={competitionForm.approvedClubsOnly}
                  onChange={e => setCompetitionForm({
                    ...competitionForm,
                    approvedClubsOnly: e.target.checked
                  })}
                />
                Only approved clubs can register
              </label>

              <label>
                <input
                  type="checkbox"
                  checked={competitionForm.activeSubscriptionRequired}
                  onChange={e => setCompetitionForm({
                    ...competitionForm,
                    activeSubscriptionRequired: e.target.checked
                  })}
                />
                Require active club subscription
              </label>
            </div>

            <div className="lga-form-actions">
              <button
                type="button"
                className="lga-button lga-button-light"
                onClick={() => setShowCompetitionForm(false)}
              >
                Cancel
              </button>

              <button
                className="lga-button lga-button-primary"
                disabled={submitting}
                type="submit"
              >
                {submitting ? 'Creating...' : 'Create competition'}
              </button>
            </div>
          </form>
        )}

        {competitions.length ? (
          <div className="lga-card-grid">
            {competitions.map(competition => (
              <article className="lga-competition-card" key={competition._id}>
                <div className="lga-competition-card-top">
                  <div className="lga-competition-icon">
                    <Trophy size={22} />
                  </div>
                  <StatusBadge status={competition.status} />
                </div>

                <span className="lga-eyebrow">
                  LGA COMPETITION
                </span>

                <h3>{competition.name}</h3>

                {competition.description && (
                  <p>{competition.description}</p>
                )}

                <div className="lga-competition-details">
                  <span>
                    <CalendarDays size={15} />
                    {competition.season || 'Season not set'}
                  </span>
                  <span>
                    <Clock size={15} />
                    Starts: {formatDate(competition.startDate)}
                  </span>
                  <span>
                    <Flag size={15} />
                    Fee: ₦{Number(competition.registrationFee || 0).toLocaleString('en-NG')}
                  </span>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Trophy}
            title="No LGA competitions yet"
            description="Create your first competition for clubs in your Local Government Area."
          />
        )}

        <div style={{ marginTop: 28 }}>
          <CompetitionManager
            apiBase="/lga-admin/competition-tools"
            theme="light"
          />
        </div>
      </>
    );
  }

  /* =====================================================
     MATCHES
  ===================================================== */

  function MatchesPage() {
    return (
      <>
        <SectionHeading
          eyebrow="FIXTURES AND RESULTS"
          title="Matches"
          description={`Schedule matches for competitions in ${adminLga}.`}
          action={
            <button
              type="button"
              className="lga-button lga-button-primary"
              onClick={() => setShowMatchForm(v => !v)}
            >
              <Plus size={17} />
              Schedule match
            </button>
          }
        />

        {showMatchForm && (
          <form className="lga-form-panel" onSubmit={createMatch}>
            <div className="lga-form-heading">
              <div>
                <h3>Schedule a match</h3>
                <p>Select an LGA competition and two approved clubs.</p>
              </div>

              <button
                type="button"
                className="lga-icon-button"
                onClick={() => setShowMatchForm(false)}
                aria-label="Close form"
              >
                <X size={19} />
              </button>
            </div>

            <div className="lga-form-grid">
              <label className="lga-full-field">
                Competition *
                <select
                  required
                  value={matchForm.competition}
                  onChange={e => setMatchForm({
                    ...matchForm,
                    competition: e.target.value
                  })}
                >
                  <option value="">Choose competition</option>
                  {competitions.map(item => (
                    <option key={item._id} value={item._id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Home club *
                <ClubSelect
                  required
                  clubs={clubs.filter(club => club.status === 'approved')}
                  value={matchForm.homeClub}
                  placeholder="Choose home club"
                  disabledIds={[matchForm.awayClub].filter(Boolean)}
                  onChange={id => setMatchForm({
                    ...matchForm,
                    homeClub: id
                  })}
                />
              </label>

              <label>
                Away club *
                <ClubSelect
                  required
                  clubs={clubs.filter(club => club.status === 'approved')}
                  value={matchForm.awayClub}
                  placeholder="Choose away club"
                  disabledIds={[matchForm.homeClub].filter(Boolean)}
                  onChange={id => setMatchForm({
                    ...matchForm,
                    awayClub: id
                  })}
                />
              </label>

              <label>
                Kickoff date and time
                <input
                  type="datetime-local"
                  value={matchForm.kickoff}
                  onChange={e => setMatchForm({
                    ...matchForm,
                    kickoff: e.target.value
                  })}
                />
              </label>

              <label>
                Round
                <input
                  value={matchForm.round}
                  onChange={e => setMatchForm({
                    ...matchForm,
                    round: e.target.value
                  })}
                  placeholder="e.g. Matchday 1"
                />
              </label>

              <label className="lga-full-field">
                Venue
                <input
                  value={matchForm.venue}
                  onChange={e => setMatchForm({
                    ...matchForm,
                    venue: e.target.value
                  })}
                  placeholder="Enter match venue"
                />
              </label>
            </div>

            <div className="lga-form-actions">
              <button
                type="button"
                className="lga-button lga-button-light"
                onClick={() => setShowMatchForm(false)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="lga-button lga-button-primary"
                disabled={submitting}
              >
                {submitting ? 'Scheduling...' : 'Schedule match'}
              </button>
            </div>
          </form>
        )}

        {matches.length ? (
          <div className="lga-match-list">
            {matches.map(match => (
              <article className="lga-match-card" key={match._id}>
                <div className="lga-match-competition">
                  {match.competition?.name || 'LGA competition'}
                  <StatusBadge status={match.status} />
                </div>

                <div className="lga-match-main">
                  <div className="lga-match-club">
                    <ClubBadge club={match.homeClub} size={52} stacked />
                  </div>

                  <div className="lga-match-score">
                    {match.status === 'completed' || match.status === 'live'
                      ? `${match.homeScore ?? 0} - ${match.awayScore ?? 0}`
                      : 'VS'}
                  </div>

                  <div className="lga-match-club">
                    <ClubBadge club={match.awayClub} size={52} stacked />
                  </div>
                </div>

                <div className="lga-match-footer">
                  <span>
                    <CalendarDays size={15} />
                    {formatDate(match.kickoff)}
                  </span>
                  <span>
                    <MapPin size={15} />
                    {match.venue || 'Venue TBA'}
                  </span>
                  <span>{match.round || 'Round TBA'}</span>

                  <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8, flexWrap: 'wrap' }}>
                    <MatchSheetButton matchId={match._id} style={{ color: '#1c3b81' }} />
                    {(match.status === 'completed' || match.status === 'live') && (
                      <ShareResultButton match={match} style={{ color: '#1c3b81' }} />
                    )}
                  </span>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={CalendarDays}
            title="No matches scheduled"
            description="Create a match under one of your LGA competitions."
          />
        )}
      </>
    );
  }

  /* =====================================================
     PLAYER CALL-UPS
  ===================================================== */

  function CallUpsPage() {
    const activeCallUps = callUps.filter(item => item.status === 'active');
    const previousCallUps = callUps.filter(item => item.status !== 'active');

    return (
      <>
        <SectionHeading
          eyebrow="LGA REPRESENTATIVE SQUAD"
          title="Player call-ups"
          description={`Select players from clubs in ${adminLga} to represent the Local Government Area. This does not transfer their club registration.`}
          action={
            <button
              type="button"
              className="lga-button lga-button-primary"
              onClick={() => setShowCallUpForm(v => !v)}
            >
              <Plus size={17} />
              Select player
            </button>
          }
        />

        {showCallUpForm && (
          <form className="lga-form-panel" onSubmit={createCallUp}>
            <div className="lga-form-heading">
              <div>
                <h3>Select a player</h3>
                <p>The player's original club registration will remain unchanged.</p>
              </div>

              <button
                type="button"
                className="lga-icon-button"
                onClick={() => setShowCallUpForm(false)}
                aria-label="Close form"
              >
                <X size={19} />
              </button>
            </div>

            <div className="lga-form-grid">
              <label className="lga-full-field">
                Player *
                <select
                  required
                  value={callUpForm.player}
                  onChange={e => setCallUpForm({
                    ...callUpForm,
                    player: e.target.value
                  })}
                >
                  <option value="">Choose a player</option>

                  {players
                    .filter(player =>
                      !activeCallUps.some(
                        item => getId(item.player) === player._id
                      )
                    )
                    .map(player => (
                      <option key={player._id} value={player._id}>
                        {getPlayerName(player)} — {getClubName(player.club)}
                      </option>
                    ))}
                </select>
              </label>

              <label>
                Squad name *
                <input
                  required
                  value={callUpForm.squadName}
                  onChange={e => setCallUpForm({
                    ...callUpForm,
                    squadName: e.target.value
                  })}
                  placeholder="e.g. Kano Municipal Senior Team"
                />
              </label>

              <label>
                Category
                <select
                  value={callUpForm.category}
                  onChange={e => setCallUpForm({
                    ...callUpForm,
                    category: e.target.value
                  })}
                >
                  <option value="Senior">Senior</option>
                  <option value="U-17">Under 17</option>
                  <option value="U-20">Under 20</option>
                  <option value="U-23">Under 23</option>
                  <option value="Women">Women</option>
                  <option value="Other">Other</option>
                </select>
              </label>

              <label>
                Start date
                <input
                  type="date"
                  value={callUpForm.startDate}
                  onChange={e => setCallUpForm({
                    ...callUpForm,
                    startDate: e.target.value
                  })}
                />
              </label>

              <label>
                Expected end date
                <input
                  type="date"
                  value={callUpForm.endDate}
                  onChange={e => setCallUpForm({
                    ...callUpForm,
                    endDate: e.target.value
                  })}
                />
              </label>

              <label className="lga-full-field">
                Notes
                <textarea
                  rows="3"
                  value={callUpForm.notes}
                  onChange={e => setCallUpForm({
                    ...callUpForm,
                    notes: e.target.value
                  })}
                  placeholder="Additional selection information..."
                />
              </label>
            </div>

            <div className="lga-form-actions">
              <button
                type="button"
                className="lga-button lga-button-light"
                onClick={() => setShowCallUpForm(false)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="lga-button lga-button-primary"
                disabled={submitting}
              >
                {submitting ? 'Selecting...' : 'Confirm selection'}
              </button>
            </div>
          </form>
        )}

        <div className="lga-callup-summary">
          <div>
            <strong>{activeCallUps.length}</strong>
            <span>Active selections</span>
          </div>
          <div>
            <strong>{previousCallUps.length}</strong>
            <span>Previous selections</span>
          </div>
        </div>

        {activeCallUps.length ? (
          <div className="lga-table-wrap">
            <table className="lga-table">
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Original club</th>
                  <th>Squad</th>
                  <th>Category</th>
                  <th>Selected</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {activeCallUps.map(item => (
                  <tr key={item._id}>
                    <td>
                      <div className="lga-table-person">
                        <div className="lga-avatar">
                          {getPlayerName(item.player).charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <strong>{getPlayerName(item.player)}</strong>
                          <span>Active LGA call-up</span>
                        </div>
                      </div>
                    </td>

                    <td><ClubBadge club={item.originalClub || item.player?.club} size={24} fallback="Unknown club" /></td>
                    <td>{item.squadName}</td>
                    <td>{item.category || 'Senior'}</td>
                    <td>{formatDate(item.startDate || item.createdAt)}</td>
                    <td>
                      <button
                        type="button"
                        className="lga-release-button"
                        onClick={() => releaseCallUp(item._id)}
                        disabled={releasingId === item._id}
                      >
                        <UserMinus size={15} />
                        {releasingId === item._id ? 'Releasing...' : 'Release'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={UserCheck}
            title="No active player call-ups"
            description="Select eligible players from your LGA clubs to represent your LGA."
          />
        )}

        {previousCallUps.length > 0 && (
          <div className="lga-history-section">
            <h3>Previous call-ups</h3>

            <div className="lga-table-wrap">
              <table className="lga-table">
                <thead>
                  <tr>
                    <th>Player</th>
                    <th>Original club</th>
                    <th>Squad</th>
                    <th>Period started</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {previousCallUps.map(item => (
                    <tr key={item._id}>
                      <td>{getPlayerName(item.player)}</td>
                      <td><ClubBadge club={item.originalClub || item.player?.club} size={24} fallback="Unknown club" /></td>
                      <td>{item.squadName}</td>
                      <td>{formatDate(item.startDate || item.createdAt)}</td>
                      <td><StatusBadge status={item.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </>
    );
  }

  /* =====================================================
     CONTENT ROUTER
  ===================================================== */

  function renderContent() {
    switch (activeTab) {
      case 'clubs':
        return ClubsPage();

      case 'players':
        return PlayersPage();

      case 'competitions':
        return CompetitionsPage();

      case 'matches':
        return MatchesPage();

      case 'callups':
        return CallUpsPage();

      case 'messages':
        return (
          <>
            {SectionHeading({
              eyebrow: 'COMMUNICATION',
              title: 'Messages',
              description:
                'Message the Super Admin, other LGA admins, and the clubs and players in your LGA.'
            })}
            <Messages theme="light" />
          </>
        );

      default:
        return Overview();
    }
  }

  /* =====================================================
     LOADING STATE
  ===================================================== */

  if (loading) {
    return (
      <div className="lga-loading-screen">
        <div className="lga-loading-spinner" />
        <h3>Loading LGA dashboard...</h3>
        <p>Preparing your local football administration workspace.</p>
      </div>
    );
  }

  /* =====================================================
     MAIN LAYOUT
  ===================================================== */

  return (
    <div className="lga-dashboard">
      <style>{`
        .lga-dashboard {
          --lga-primary: #0d317a;
          --lga-primary-dark: #112459;
          --lga-ink: #171c2b;
          --lga-muted: #707681;
          --lga-border: #e1e6ef;
          --lga-bg: #f3f6fa;
          min-height: 100vh;
          background: var(--lga-bg);
          color: var(--lga-ink);
          font-family: inherit;
        }

        .lga-dashboard * { box-sizing: border-box; }

        .lga-layout {
          display: grid;
          grid-template-columns: 250px minmax(0, 1fr);
          min-height: 100vh;
        }

        .lga-sidebar {
          background: #10172b;
          color: white;
          padding: 25px 17px;
          display: flex;
          flex-direction: column;
          min-height: 100vh;
        }

        .lga-brand {
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 0 8px 28px;
          border-bottom: 1px solid rgba(255,255,255,.12);
        }

        .lga-brand-mark {
          width: 42px;
          height: 42px;
          display: grid;
          place-items: center;
          border-radius: 12px;
          background: #1444a4;
          color: white;
          font-weight: 900;
          font-size: 23px;
        }

        img.lga-brand-mark {
          background: transparent;
          object-fit: contain;
          border-radius: 50%;
        }

        .lga-match-club .cb-name { font-weight: 800; white-space: normal; text-align: center; }
        .lga-match-teams .cb-name { font-weight: 800; }
        .lga-match-footer { flex-wrap: wrap; }

        .lga-brand strong {
          display: block;
          font-size: 17px;
          letter-spacing: 1px;
        }

        .lga-brand small {
          display: block;
          color: #a3afc6;
          font-size: 9px;
          letter-spacing: 1.1px;
          margin-top: 3px;
        }

        .lga-sidebar-label {
          color: #8994ab;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.5px;
          padding: 27px 10px 12px;
        }

        .lga-nav {
          display: grid;
          gap: 5px;
        }

        .lga-nav button {
          display: flex;
          align-items: center;
          gap: 12px;
          border: 0;
          width: 100%;
          background: transparent;
          color: #c0c7d4;
          padding: 12px 11px;
          border-radius: 9px;
          text-align: left;
          font-size: 13px;
          cursor: pointer;
          transition: .2s;
        }

        .lga-unread-badge {
          margin-left: auto;
          background: #e03131;
          color: #fff;
          border-radius: 99px;
          font-size: 11px;
          font-weight: 800;
          padding: 2px 8px;
        }

        .lga-nav button:hover,
        .lga-nav button.active {
          background: #1b2748;
          color: white;
        }

        .lga-nav button.active {
          box-shadow: inset 3px 0 #2458c1;
        }

        .lga-sidebar-bottom {
          margin-top: auto;
          border-top: 1px solid rgba(255,255,255,.12);
          padding: 18px 8px 0;
        }

        .lga-sidebar-user {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 17px;
        }

        .lga-sidebar-user-avatar {
          width: 36px;
          height: 36px;
          display: grid;
          place-items: center;
          border-radius: 50%;
          background: #233c6d;
          font-weight: 800;
        }

        .lga-sidebar-user strong {
          display: block;
          font-size: 12px;
        }

        .lga-sidebar-user span {
          display: block;
          color: #99a4ba;
          font-size: 11px;
          margin-top: 3px;
        }

        .lga-main { min-width: 0; }

        .lga-topbar {
          height: 76px;
          padding: 0 30px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: white;
          border-bottom: 1px solid var(--lga-border);
        }

        .lga-topbar-left {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .lga-topbar h2 {
          font-size: 16px;
          margin: 0;
        }

        .lga-topbar p {
          font-size: 11px;
          color: var(--lga-muted);
          margin: 4px 0 0;
        }

        .lga-topbar-right {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .lga-topbar-location {
          display: flex;
          align-items: center;
          gap: 7px;
          color: var(--lga-primary);
          font-weight: 700;
          font-size: 12px;
          background: #eaeef6;
          padding: 9px 12px;
          border-radius: 30px;
        }

        .lga-content {
          max-width: 1500px;
          margin: 0 auto;
          padding: 32px;
        }

        .lga-eyebrow {
          display: block;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.5px;
          color: var(--lga-primary);
          margin-bottom: 9px;
        }

        .lga-section-heading {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 20px;
          margin-bottom: 25px;
        }

        .lga-section-heading h2 {
          font-size: clamp(23px, 3vw, 31px);
          margin: 0;
          letter-spacing: -.8px;
        }

        .lga-section-heading p {
          margin: 8px 0 0;
          font-size: 13px;
          color: var(--lga-muted);
          line-height: 1.6;
        }

        .lga-location-banner {
          display: flex;
          align-items: center;
          gap: 14px;
          background: #eaeef6;
          border: 1px solid #d5dce9;
          border-radius: 13px;
          padding: 15px 18px;
          margin-bottom: 23px;
        }

        .lga-location-icon {
          width: 42px;
          height: 42px;
          display: grid;
          place-items: center;
          border-radius: 11px;
          background: white;
          color: var(--lga-primary);
        }

        .lga-location-banner strong,
        .lga-location-banner span { display: block; }

        .lga-location-banner strong { font-size: 13px; }

        .lga-location-banner span {
          font-size: 11px;
          color: var(--lga-muted);
          margin-top: 4px;
        }

        .lga-location-banner > svg {
          margin-left: auto;
          color: var(--lga-primary);
        }

        .lga-stats-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 15px;
          margin-bottom: 22px;
        }

        .lga-stat-card {
          background: white;
          border: 1px solid var(--lga-border);
          border-radius: 13px;
          padding: 19px;
          min-width: 0;
        }

        .lga-stat-icon {
          width: 40px;
          height: 40px;
          display: grid;
          place-items: center;
          border-radius: 11px;
          margin-bottom: 14px;
        }

        .lga-stat-value {
          font-size: 29px;
          line-height: 1;
          font-weight: 850;
          letter-spacing: -1px;
        }

        .lga-stat-label {
          font-size: 12px;
          font-weight: 750;
          margin-top: 8px;
        }

        .lga-stat-description {
          font-size: 10px;
          color: var(--lga-muted);
          margin-top: 5px;
        }

        .lga-overview-grid {
          display: grid;
          grid-template-columns: 1.2fr .8fr;
          gap: 17px;
          margin-bottom: 22px;
        }

        .lga-panel {
          background: white;
          border: 1px solid var(--lga-border);
          border-radius: 13px;
          padding: 20px;
          min-width: 0;
        }

        .lga-panel-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin-bottom: 17px;
        }

        .lga-panel-heading h3,
        .lga-quick-actions h3,
        .lga-history-section h3 {
          margin: 0;
          font-size: 15px;
        }

        .lga-panel-heading p {
          font-size: 11px;
          color: var(--lga-muted);
          margin: 5px 0 0;
        }

        .lga-text-button {
          border: 0;
          background: transparent;
          color: var(--lga-primary);
          display: flex;
          align-items: center;
          gap: 3px;
          font-size: 11px;
          font-weight: 800;
          cursor: pointer;
        }

        .lga-recent-list { display: grid; }

        .lga-recent-match {
          padding: 13px 0;
          border-top: 1px solid var(--lga-border);
        }

        .lga-match-teams {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          font-size: 11px;
        }

        .lga-match-teams span { color: var(--lga-muted); }

        .lga-recent-meta {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          margin-top: 9px;
          color: var(--lga-muted);
          font-size: 10px;
        }

        .lga-callup-person {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 0;
          border-top: 1px solid var(--lga-border);
        }

        .lga-callup-person > div:nth-child(2) { flex: 1; min-width: 0; }

        .lga-callup-person strong,
        .lga-callup-person span { display: block; }

        .lga-callup-person strong { font-size: 12px; }

        .lga-callup-person span {
          font-size: 10px;
          color: var(--lga-muted);
          margin-top: 3px;
        }

        .lga-avatar {
          flex: 0 0 36px;
          width: 36px;
          height: 36px;
          border-radius: 50%;
          display: grid;
          place-items: center;
          background: #e7ecf5;
          color: var(--lga-primary);
          font-size: 13px;
          font-weight: 800;
          overflow: hidden;
        }

        .lga-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .lga-quick-actions {
          background: white;
          border: 1px solid var(--lga-border);
          border-radius: 13px;
          padding: 20px;
        }

        .lga-quick-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
          margin-top: 16px;
        }

        .lga-quick-grid button {
          display: flex;
          align-items: center;
          gap: 9px;
          min-width: 0;
          border: 1px solid var(--lga-border);
          background: #fbfcfd;
          color: var(--lga-ink);
          border-radius: 10px;
          padding: 14px;
          cursor: pointer;
          text-align: left;
          font-size: 11px;
          font-weight: 750;
        }

        .lga-quick-grid button > svg:first-child { color: var(--lga-primary); }
        .lga-quick-grid button > svg:last-child { margin-left: auto; }
        .lga-quick-grid button:hover { border-color: var(--lga-primary); }

        .lga-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          border: 0;
          border-radius: 8px;
          padding: 11px 15px;
          font: inherit;
          font-size: 12px;
          font-weight: 750;
          cursor: pointer;
          transition: .2s;
        }

        .lga-button:disabled {
          opacity: .6;
          cursor: not-allowed;
        }

        .lga-button-primary {
          background: var(--lga-primary);
          color: white;
        }

        .lga-button-primary:hover:not(:disabled) {
          background: var(--lga-primary-dark);
        }

        .lga-button-light {
          background: white;
          color: var(--lga-ink);
          border: 1px solid var(--lga-border);
        }

        .lga-icon-button {
          border: 0;
          background: #edf1f7;
          color: var(--lga-ink);
          width: 35px;
          height: 35px;
          border-radius: 8px;
          display: grid;
          place-items: center;
          cursor: pointer;
        }

        .lga-toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 15px;
          margin-bottom: 17px;
        }

        .lga-search {
          width: min(100%, 400px);
        }

        .lga-search input,
        .lga-form-panel input,
        .lga-form-panel select,
        .lga-form-panel textarea {
          width: 100%;
          min-width: 0;
          border: 1px solid #dbe1eb;
          background: white;
          border-radius: 8px;
          padding: 11px 12px;
          font: inherit;
          font-size: 12px;
          color: var(--lga-ink);
          outline: none;
        }

        .lga-search input:focus,
        .lga-form-panel input:focus,
        .lga-form-panel select:focus,
        .lga-form-panel textarea:focus {
          border-color: var(--lga-primary);
          box-shadow: 0 0 0 3px rgba(13,49,122,.08);
        }

        .lga-record-count {
          color: var(--lga-muted);
          font-size: 11px;
          white-space: nowrap;
        }

        .lga-table-wrap {
          overflow-x: auto;
          background: white;
          border: 1px solid var(--lga-border);
          border-radius: 12px;
        }

        .lga-table {
          width: 100%;
          min-width: 700px;
          border-collapse: collapse;
          text-align: left;
        }

        .lga-table th {
          background: #f6f8fb;
          color: #676e7b;
          font-size: 10px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: .6px;
          padding: 14px 15px;
          white-space: nowrap;
        }

        .lga-table td {
          padding: 13px 15px;
          border-top: 1px solid var(--lga-border);
          font-size: 11px;
          color: #424855;
          white-space: nowrap;
        }

        .lga-table-person {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .lga-table-person strong,
        .lga-table-person span { display: block; }

        .lga-table-person strong { color: var(--lga-ink); font-size: 11px; }

        .lga-table-person span {
          color: var(--lga-muted);
          font-size: 10px;
          margin-top: 3px;
        }

        .lga-club-avatar {
          border-radius: 10px;
          background: #edf2ff;
          color: #3156a5;
        }

        .lga-status {
          display: inline-flex;
          align-items: center;
          border-radius: 30px;
          padding: 5px 8px;
          font-size: 9px;
          font-weight: 800;
          text-transform: capitalize;
          background: #eeeff1;
          color: #676c76;
          white-space: nowrap;
        }

        .lga-status-approved,
        .lga-status-active,
        .lga-status-completed,
        .lga-status-success {
          background: #e6f6ed;
          color: #087447;
        }

        .lga-status-pending,
        .lga-status-scheduled {
          background: #fff5df;
          color: #98600a;
        }

        .lga-status-rejected,
        .lga-status-failed,
        .lga-status-postponed,
        .lga-status-released {
          background: #ffeded;
          color: #b42332;
        }

        .lga-status-live {
          background: #ffe9e9;
          color: #c62828;
        }

        .lga-empty {
          padding: 42px 20px;
          text-align: center;
          background: white;
          border: 1px dashed #d7dee9;
          border-radius: 12px;
        }

        .lga-empty-icon {
          width: 55px;
          height: 55px;
          border-radius: 15px;
          display: grid;
          place-items: center;
          background: #ecf0f7;
          color: var(--lga-primary);
          margin: 0 auto 14px;
        }

        .lga-empty h3 { font-size: 14px; margin: 0; }

        .lga-empty p {
          color: var(--lga-muted);
          font-size: 11px;
          line-height: 1.7;
          max-width: 370px;
          margin: 8px auto 0;
        }

        .lga-form-panel {
          background: white;
          border: 1px solid var(--lga-border);
          border-radius: 13px;
          padding: 21px;
          margin-bottom: 22px;
        }

        .lga-form-heading {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 20px;
        }

        .lga-form-heading h3 { margin: 0; font-size: 16px; }

        .lga-form-heading p {
          margin: 5px 0 0;
          color: var(--lga-muted);
          font-size: 11px;
        }

        .lga-form-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 15px;
        }

        .lga-form-grid label {
          display: grid;
          gap: 7px;
          color: #515764;
          font-size: 11px;
          font-weight: 750;
          min-width: 0;
        }

        .lga-form-grid .lga-full-field { grid-column: 1 / -1; }

        .lga-form-panel textarea { resize: vertical; }

        .lga-checkbox-group {
          display: grid;
          gap: 12px;
          margin-top: 18px;
        }

        .lga-checkbox-group label {
          display: flex;
          align-items: center;
          gap: 9px;
          font-size: 11px;
          color: #515764;
        }

        .lga-checkbox-group input {
          width: 15px;
          height: 15px;
          accent-color: var(--lga-primary);
        }

        .lga-form-actions {
          display: flex;
          justify-content: flex-end;
          gap: 9px;
          margin-top: 20px;
        }

        .lga-card-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 15px;
        }

        .lga-competition-card {
          background: white;
          border: 1px solid var(--lga-border);
          border-radius: 12px;
          padding: 19px;
        }

        .lga-competition-card-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 17px;
        }

        .lga-competition-icon {
          width: 42px;
          height: 42px;
          border-radius: 11px;
          display: grid;
          place-items: center;
          color: #a16b0c;
          background: #fff5df;
        }

        .lga-competition-card h3 {
          font-size: 16px;
          margin: 0;
        }

        .lga-competition-card > p {
          color: var(--lga-muted);
          font-size: 11px;
          line-height: 1.6;
        }

        .lga-competition-details {
          display: grid;
          gap: 9px;
          margin-top: 17px;
          padding-top: 14px;
          border-top: 1px solid var(--lga-border);
        }

        .lga-competition-details span {
          display: flex;
          align-items: center;
          gap: 8px;
          color: var(--lga-muted);
          font-size: 11px;
        }

        .lga-competition-details svg { color: var(--lga-primary); }

        .lga-match-list {
          display: grid;
          gap: 13px;
        }

        .lga-match-card {
          background: white;
          border: 1px solid var(--lga-border);
          border-radius: 12px;
          padding: 17px;
        }

        .lga-match-competition {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          color: var(--lga-muted);
          font-size: 10px;
          font-weight: 750;
        }

        .lga-match-main {
          display: grid;
          grid-template-columns: 1fr auto 1fr;
          align-items: center;
          gap: 12px;
          padding: 20px 0;
        }

        .lga-match-club {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }

        .lga-match-club:last-child { justify-content: flex-end; }

        .lga-match-club strong {
          font-size: 12px;
          overflow-wrap: anywhere;
        }

        .lga-match-logo {
          flex: 0 0 37px;
          width: 37px;
          height: 37px;
          display: grid;
          place-items: center;
          border-radius: 10px;
          background: #e9eef6;
          color: var(--lga-primary);
          font-weight: 850;
        }

        .lga-match-score {
          font-size: 18px;
          font-weight: 900;
          white-space: nowrap;
        }

        .lga-match-footer {
          display: flex;
          flex-wrap: wrap;
          gap: 17px;
          border-top: 1px solid var(--lga-border);
          padding-top: 13px;
          color: var(--lga-muted);
          font-size: 10px;
        }

        .lga-match-footer span {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }

        .lga-callup-summary {
          display: flex;
          gap: 12px;
          margin-bottom: 17px;
        }

        .lga-callup-summary > div {
          flex: 1;
          background: white;
          border: 1px solid var(--lga-border);
          border-radius: 10px;
          padding: 15px;
        }

        .lga-callup-summary strong,
        .lga-callup-summary span { display: block; }

        .lga-callup-summary strong {
          font-size: 24px;
          font-weight: 850;
        }

        .lga-callup-summary span {
          font-size: 10px;
          color: var(--lga-muted);
          margin-top: 4px;
        }

        .lga-release-button {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          border: 1px solid #f1d2d2;
          color: #b42332;
          background: #fff5f5;
          border-radius: 7px;
          padding: 7px 9px;
          font-size: 10px;
          font-weight: 750;
          cursor: pointer;
        }

        .lga-release-button:disabled { opacity: .6; cursor: not-allowed; }

        .lga-history-section { margin-top: 27px; }

        .lga-history-section h3 { margin-bottom: 13px; }

        .lga-mobile-menu {
          display: none;
          border: 1px solid var(--lga-border);
          background: white;
          color: var(--lga-ink);
          border-radius: 8px;
          padding: 8px;
          cursor: pointer;
        }

        .lga-overlay { display: none; }

        .lga-alert {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 12px 14px;
          border-radius: 9px;
          font-size: 12px;
          margin-bottom: 18px;
        }

        .lga-alert-error {
          color: #a32332;
          background: #fff0f0;
          border: 1px solid #f3d0d0;
        }

        .lga-alert-success {
          color: #087447;
          background: #e9f8ef;
          border: 1px solid #ccebd8;
        }

        .lga-loading-screen {
          min-height: 70vh;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          color: var(--lga-ink);
          font-family: inherit;
          text-align: center;
          padding: 25px;
        }

        .lga-loading-screen h3 { margin: 17px 0 5px; }
        .lga-loading-screen p { color: var(--lga-muted); font-size: 12px; }

        .lga-loading-spinner {
          width: 39px;
          height: 39px;
          border: 3px solid #dbe1ec;
          border-top-color: var(--lga-primary);
          border-radius: 50%;
          animation: lga-rotate .8s linear infinite;
        }

        .lga-spin { animation: lga-rotate .8s linear infinite; }

        @keyframes lga-rotate {
          to { transform: rotate(360deg); }
        }

        .lga-toast {
          position: fixed;
          right: 22px;
          bottom: 22px;
          z-index: 1000;
          display: flex;
          align-items: center;
          gap: 9px;
          max-width: calc(100vw - 35px);
          background: #123b2d;
          color: white;
          padding: 13px 17px;
          border-radius: 10px;
          box-shadow: 0 8px 30px rgba(0,0,0,.18);
          font-size: 12px;
        }

        @media (max-width: 1050px) {
          .lga-stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .lga-content { padding: 25px 20px; }
        }

        @media (max-width: 800px) {
          .lga-layout { grid-template-columns: 1fr; }

          .lga-sidebar {
            position: fixed;
            z-index: 100;
            left: 0;
            top: 0;
            bottom: 0;
            width: 270px;
            min-height: 100vh;
            transform: translateX(-105%);
            transition: transform .25s ease;
          }

          .lga-sidebar.open { transform: translateX(0); }

          .lga-overlay {
            display: block;
            position: fixed;
            inset: 0;
            z-index: 90;
            background: rgba(0,0,0,.42);
            border: 0;
          }

          .lga-mobile-menu { display: grid; place-items: center; }

          .lga-topbar { padding: 0 17px; height: 68px; }
          .lga-content { padding: 23px 16px; }
          .lga-overview-grid { grid-template-columns: 1fr; }
          .lga-quick-grid { grid-template-columns: 1fr; }
          .lga-card-grid { grid-template-columns: 1fr; }
        }

        @media (max-width: 520px) {
          .lga-stats-grid { gap: 9px; }
          .lga-stat-card { padding: 13px; }
          .lga-stat-value { font-size: 24px; }
          .lga-stat-label { font-size: 10px; }
          .lga-stat-description { font-size: 9px; }
          .lga-section-heading { align-items: flex-start; flex-direction: column; }
          .lga-topbar-location { font-size: 10px; padding: 8px 9px; }
          .lga-topbar h2 { font-size: 13px; }
          .lga-topbar p { font-size: 10px; }
          .lga-form-grid { grid-template-columns: 1fr; }
          .lga-form-grid .lga-full-field { grid-column: auto; }
          .lga-toolbar { align-items: stretch; flex-direction: column; }
          .lga-search { width: 100%; }
          .lga-match-main { gap: 6px; }
          .lga-match-club { flex-direction: column; text-align: center; }
          .lga-match-club:last-child { flex-direction: column; }
          .lga-match-club strong { font-size: 10px; }
          .lga-match-score { font-size: 15px; }
          .lga-callup-summary strong { font-size: 20px; }
          .lga-content { padding: 20px 12px; }
          .lga-location-banner { padding: 12px; }
          .lga-location-banner span { max-width: 220px; line-height: 1.5; }
        }
      `}</style>

      <div className="lga-layout">
        {sidebarOpen && (
          <button
            type="button"
            className="lga-overlay"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close dashboard menu"
          />
        )}

        <aside className={`lga-sidebar ${sidebarOpen ? 'open' : ''}`}>
          <div className="lga-brand">
            <img className="lga-brand-mark" src="/brand.png" alt="TAMAULA logo" width="42" height="42" />
            <div>
              <strong>TAMAULA</strong>
              <small>LGA ADMINISTRATION</small>
            </div>
          </div>

          <div className="lga-sidebar-label">WORKSPACE</div>

          <nav className="lga-nav">
            {navigation.map(item => {
              const Icon = item.icon;

              return (
                <button
                  type="button"
                  key={item.id}
                  className={activeTab === item.id ? 'active' : ''}
                  onClick={() => changeTab(item.id)}
                >
                  <Icon size={18} />
                  {item.label}
                  {item.id === 'messages' && unreadMessages > 0 && (
                    <span className="lga-unread-badge">{unreadMessages}</span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="lga-sidebar-bottom">
            <div className="lga-sidebar-user">
              <div className="lga-sidebar-user-avatar">
                {adminName.charAt(0).toUpperCase()}
              </div>
              <div>
                <strong>{adminName}</strong>
                <span>{adminLga} LGA Admin</span>
              </div>
            </div>
          </div>
        </aside>

        <main className="lga-main">
          <header className="lga-topbar">
            <div className="lga-topbar-left">
              <button
                type="button"
                className="lga-mobile-menu"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open dashboard menu"
              >
                <Menu size={19} />
              </button>

              <div>
                <h2>LGA Administration</h2>
                <p>TAMAULA Football Management System</p>
              </div>
            </div>

            <div className="lga-topbar-right">
              <div className="lga-topbar-location">
                <MapPin size={15} />
                {adminLga}
              </div>
            </div>
          </header>

          <div className="lga-content">
            {error && (
              <div className="lga-alert lga-alert-error">
                <AlertCircle size={17} />
                {error}
                <button
                  type="button"
                  className="lga-icon-button"
                  onClick={() => setError('')}
                  aria-label="Dismiss error"
                  style={{ marginLeft: 'auto' }}
                >
                  <X size={15} />
                </button>
              </div>
            )}

            {notice && (
              <div className="lga-alert lga-alert-success">
                <CheckCircle2 size={17} />
                {notice}
              </div>
            )}

            {renderContent()}
          </div>
        </main>
      </div>

      {notice && (
        <div className="lga-toast">
          <CheckCircle2 size={17} />
          {notice}
        </div>
      )}
    </div>
  );
}
