
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity, Award, CalendarDays, Shield, Target, Footprints,
  AlertTriangle, ArrowUpRight, RefreshCw, Send, UserRound,
  LogOut, CheckCircle2, Clock, XCircle
} from 'lucide-react';
import { api } from './api';
import Messages, { useUnreadMessages } from './Messages';
import './PlayerDashboard.css';

function calculateAge(dateOfBirth) {
  if (!dateOfBirth) return '—';

  const birth = new Date(dateOfBirth);
  if (Number.isNaN(birth.getTime())) return '—';

  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();

  if (
    today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() &&
      today.getDate() < birth.getDate())
  ) {
    age--;
  }

  return age >= 0 ? age : '—';
}

function formatDate(date) {
  if (!date) return 'Date unavailable';

  const value = new Date(date);
  return Number.isNaN(value.getTime())
    ? 'Date unavailable'
    : value.toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
}

function transferStatus(status) {
  const value = String(status || 'pending').toLowerCase();

  if (value === 'approved' || value === 'accepted') {
    return { label: 'Approved', className: 'approved', Icon: CheckCircle2 };
  }

  if (value === 'rejected' || value === 'declined') {
    return { label: 'Rejected', className: 'rejected', Icon: XCircle };
  }

  return { label: 'Pending', className: 'pending', Icon: Clock };
}

export default function PlayerDashboard() {
  const navigate = useNavigate();
  const unreadMessages = useUnreadMessages();

  const [player, setPlayer] = useState(null);
  const [transfers, setTransfers] = useState([]);
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [transferError, setTransferError] = useState('');
  const [transferMessage, setTransferMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [destinationClub, setDestinationClub] = useState('');
  const [reason, setReason] = useState('');

  const stats = player?.stats || {};

  const statCards = [
    { label: 'Appearances', value: stats.appearances ?? 0, Icon: CalendarDays },
    { label: 'Goals', value: stats.goals ?? 0, Icon: Target },
    { label: 'Assists', value: stats.assists ?? 0, Icon: Footprints },
    { label: 'Yellow cards', value: stats.yellowCards ?? 0, Icon: AlertTriangle },
    { label: 'Red cards', value: stats.redCards ?? 0, Icon: Shield }
  ];

  const availableClubs = useMemo(() => {
    return clubs.filter(club =>
      String(club._id) !== String(player?.club?._id || player?.club || '')
    );
  }, [clubs, player]);

  async function loadDashboard() {
    setLoading(true);
    setError('');

    try {
      const [profileResult, transferResult, clubResult] = await Promise.all([
        api('/player/me'),
        api('/player/transfers'),
        api('/public/clubs')
      ]);

      setPlayer(profileResult || null);
      setTransfers(Array.isArray(transferResult) ? transferResult : []);

      const clubList = Array.isArray(clubResult)
        ? clubResult
        : clubResult?.clubs || [];

      setClubs(clubList);
    } catch (err) {
      setError(err.message || 'Unable to load your dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function submitTransfer(event) {
    event.preventDefault();
    setTransferError('');
    setTransferMessage('');

    if (!destinationClub) {
      setTransferError('Please select a destination club.');
      return;
    }

    setSubmitting(true);

    try {
      await api('/player/transfers', {
        method: 'POST',
        body: JSON.stringify({
          toClub: destinationClub,
          reason: reason.trim()
        })
      });

      setTransferMessage('Your transfer request has been submitted.');
      setDestinationClub('');
      setReason('');

      const updatedTransfers = await api('/player/transfers');
      setTransfers(Array.isArray(updatedTransfers) ? updatedTransfers : []);
    } catch (err) {
      setTransferError(err.message || 'Could not submit your transfer request.');
    } finally {
      setSubmitting(false);
    }
  }

  function signOut() {
    localStorage.removeItem('tamaula_token');
    localStorage.removeItem('tamaula_user');
    window.dispatchEvent(new Event('tamaula-auth-change'));
    navigate('/');
  }

  if (loading) {
    return (
      <main className="player-dashboard-page">
        <div className="player-dashboard-loading">
          <RefreshCw className="player-spin" size={25} />
          <p>Loading your player dashboard...</p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="player-dashboard-page">
        <div className="player-dashboard-message">
          <AlertTriangle size={30} />
          <h2>We couldn't load your dashboard</h2>
          <p>{error}</p>
          <button className="pd-primary-btn" onClick={loadDashboard}>
            <RefreshCw size={16} /> Try again
          </button>
        </div>
      </main>
    );
  }

  if (!player) {
    return (
      <main className="player-dashboard-page">
        <div className="player-dashboard-message">
          <UserRound size={32} />
          <h2>Player profile not found</h2>
          <p>Your account is signed in, but no player profile is linked to it.</p>
          <Link to="/" className="pd-primary-btn">Return home</Link>
        </div>
      </main>
    );
  }

  const clubName = player.club?.name || 'No club assigned';
  const age = calculateAge(player.dateOfBirth);
  const profileImage = player.profilePicture;

  return (
    <main className="player-dashboard-page">
      <div className="pd-container">

        <div className="pd-topbar">
          <div>
            <span className="pd-eyebrow">TAMAULA PLAYER WORKSPACE</span>
            <h1>Player dashboard<span>.</span></h1>
            <p>Manage your profile and follow your football progress.</p>
          </div>

          <button className="pd-signout" onClick={signOut}>
            <LogOut size={16} /> Sign out
          </button>
        </div>

        <section className="pd-profile-hero">
          <div className="pd-profile-main">
            <div className="pd-avatar">
              {profileImage ? (
                <img src={profileImage} alt={player.fullName} />
              ) : (
                <span>{(player.fullName || 'P').charAt(0).toUpperCase()}</span>
              )}
            </div>

            <div className="pd-profile-copy">
              <span className="pd-profile-label">PLAYER PROFILE</span>
              <h2>{player.fullName}</h2>
              <p>
                {player.position || 'Position not set'}
                {player.jerseyNumber ? ` · Jersey #${player.jerseyNumber}` : ''}
              </p>
              <div className="pd-club-line">
                <Shield size={15} />
                {clubName}
                {player.club?.lga ? ` · ${player.club.lga}` : ''}
              </div>
            </div>
          </div>

          <div className={`pd-player-status ${player.status || 'pending'}`}>
            <span />
            {player.status || 'pending'}
          </div>
        </section>

        <section className="pd-stat-grid">
          {statCards.map(({ label, value, Icon }) => (
            <article className="pd-stat-card" key={label}>
              <div className="pd-stat-icon"><Icon size={19} /></div>
              <strong>{value}</strong>
              <span>{label}</span>
            </article>
          ))}
        </section>

        <div className="pd-content-grid">
          <section className="pd-panel">
            <div className="pd-panel-heading">
              <div>
                <span className="pd-eyebrow">PLAYER INFORMATION</span>
                <h2>My profile</h2>
              </div>
              <UserRound size={20} />
            </div>

            <div className="pd-info-list">
              <div><span>Full name</span><strong>{player.fullName || '—'}</strong></div>
              <div><span>Username</span><strong>{player.username || 'Not set'}</strong></div>
              <div><span>Age</span><strong>{age === '—' ? 'Not provided' : `${age} years`}</strong></div>
              <div><span>Date of birth</span><strong>{formatDate(player.dateOfBirth)}</strong></div>
              <div><span>Gender</span><strong>{player.gender || '—'}</strong></div>
              <div><span>Position</span><strong>{player.position || 'Not set'}</strong></div>
              <div><span>Jersey number</span><strong>{player.jerseyNumber ? `#${player.jerseyNumber}` : '—'}</strong></div>
              <div><span>Current club</span><strong>{clubName}</strong></div>
            </div>

            <p className="pd-profile-note">
              Your profile details are displayed from your registered TAMAULA player record.
            </p>
          </section>

          <section className="pd-panel pd-transfer-panel">
            <div className="pd-panel-heading">
              <div>
                <span className="pd-eyebrow">CLUB MOVEMENT</span>
                <h2>Request a transfer</h2>
              </div>
              <ArrowUpRight size={20} />
            </div>

            <p className="pd-panel-description">
              Submit a request to move from your current club to another approved club.
            </p>

            <form onSubmit={submitTransfer} className="pd-transfer-form">
              <label>
                Destination club
                <select
                  value={destinationClub}
                  onChange={event => setDestinationClub(event.target.value)}
                  required
                >
                  <option value="">Choose an approved club</option>
                  {availableClubs.map(club => (
                    <option value={club._id} key={club._id}>
                      {club.name}{club.lga ? ` — ${club.lga}` : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Reason for transfer
                <textarea
                  value={reason}
                  onChange={event => setReason(event.target.value)}
                  placeholder="Explain why you want to transfer..."
                  rows="4"
                  maxLength="1000"
                />
              </label>

              {transferError && <div className="pd-alert error">{transferError}</div>}
              {transferMessage && <div className="pd-alert success">{transferMessage}</div>}

              <button className="pd-primary-btn" type="submit" disabled={submitting}>
                <Send size={16} />
                {submitting ? 'Submitting...' : 'Submit transfer request'}
              </button>
            </form>
          </section>
        </div>

        <section className="pd-panel pd-transfer-history">
          <div className="pd-panel-heading">
            <div>
              <span className="pd-eyebrow">YOUR REQUESTS</span>
              <h2>Transfer history</h2>
            </div>
            <Activity size={20} />
          </div>

          {transfers.length === 0 ? (
            <div className="pd-empty">
              <Award size={28} />
              <h3>No transfer requests yet</h3>
              <p>Your submitted transfer requests will appear here.</p>
            </div>
          ) : (
            <div className="pd-transfer-list">
              {transfers.map((transfer, index) => {
                const status = transferStatus(transfer.status);
                const StatusIcon = status.Icon;

                return (
                  <article className="pd-transfer-row" key={transfer._id || index}>
                    <div className="pd-transfer-route">
                      <strong>{transfer.fromClub?.name || 'Current club'}</strong>
                      <ArrowUpRight size={16} />
                      <strong>{transfer.toClub?.name || 'Destination club'}</strong>
                    </div>

                    <div className="pd-transfer-meta">
                      <span>{formatDate(transfer.createdAt)}</span>
                      <span className={`pd-transfer-status ${status.className}`}>
                        <StatusIcon size={14} /> {status.label}
                      </span>
                    </div>

                    {transfer.reason && (
                      <p className="pd-transfer-reason">{transfer.reason}</p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="pd-section" id="messages" style={{ marginTop: 24 }}>
          <h2 style={{ margin: '0 0 6px' }}>
            Messages{unreadMessages > 0 ? ` (${unreadMessages} new)` : ''}
          </h2>
          <p style={{ margin: '0 0 14px', opacity: 0.75 }}>
            Message your club, your LGA admin, teammates and the administrators.
          </p>
          <Messages theme="light" />
        </section>

        <div className="pd-footer-note">
          <Activity size={16} />
          Keep your player information accurate and your football record up to date.
        </div>
      </div>
    </main>
  );
}