
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Trophy,
  Users,
  Target,
  CalendarDays,
  ArrowLeft,
  MapPin,
  Clock,
  AlertCircle,
  Medal,
  ShieldAlert
} from 'lucide-react';

import { api } from './api';
import ClubBadge from './ClubBadge';
import SponsorBanner from './SponsorBanner';
import { ShareResultButton } from './ResultCard';
import './Competitions.css';

function tabsFor(format) {
  if (format === 'friendly') {
    return ['Overview', 'Top Scorers', 'Fixtures & Results'];
  }

  return [
    'Overview',
    'Clubs',
    format === 'groups' ? 'Group Tables' : 'Standings',
    'Top Scorers',
    'Discipline',
    'Fixtures & Results'
  ];
}

const FORMAT_NAMES = {
  league: 'League',
  groups: 'Groups + Knockout',
  friendly: 'Friendly matches'
};

function formatDate(date) {
  if (!date) return 'TBA';

  return new Date(date).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function formatTime(date) {
  if (!date) return 'Time TBA';

  return new Date(date).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit'
  });
}

function CompetitionDetails() {
  const { slug } = useParams();

  const [activeTab, setActiveTab] = useState('Overview');
  const [competition, setCompetition] = useState(null);
  const [clubs, setClubs] = useState([]);
  const [standings, setStandings] = useState([]);
  const [scorers, setScorers] = useState([]);
  const [matches, setMatches] = useState([]);
  const [discipline, setDiscipline] = useState({ suspended: [], cards: [], rules: null });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function fetchCompetitionData() {
      try {
        setLoading(true);
        setError('');

        const [
          competitionData,
          clubsData,
          standingsData,
          scorersData,
          matchesData,
          disciplineData
        ] = await Promise.all([
          api(`/public/competitions/${slug}`),
          api(`/public/competitions/${slug}/clubs`),
          api(`/public/competitions/${slug}/standings`),
          api(`/public/competitions/${slug}/top-scorers`),
          api(`/public/competitions/${slug}/matches`),
          api(`/public/competitions/${slug}/discipline`).catch(() => null)
        ]);

        if (!active) return;

        setCompetition(competitionData);
        setClubs(Array.isArray(clubsData) ? clubsData : []);
        setStandings(Array.isArray(standingsData) ? standingsData : []);
        setScorers(Array.isArray(scorersData) ? scorersData : []);
        setMatches(Array.isArray(matchesData) ? matchesData : []);
        setDiscipline(disciplineData || { suspended: [], cards: [], rules: null });
      } catch (err) {
        if (active) {
          setError(err.message || 'Unable to load this competition.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchCompetitionData();

    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <main className="competition-details-page">
        <div className="competition-message">
          <div className="competition-spinner" />
          <p>Loading competition...</p>
        </div>
      </main>
    );
  }

  if (error || !competition) {
    return (
      <main className="competition-details-page">
        <div className="competition-message error">
          <AlertCircle size={28} />
          <h3>Competition unavailable</h3>
          <p>{error || 'This competition could not be found.'}</p>
          <Link to="/competitions" className="competition-back-link">
            <ArrowLeft size={17} />
            Back to competitions
          </Link>
        </div>
      </main>
    );
  }

  const format = competition?.format || 'league';
  const tabs = tabsFor(format);

  // Group tables (one table per group) or a single league table.
  const standingGroups = [];

  standings.forEach(row => {
    const key = row.group || '';
    let entry = standingGroups.find(item => item[0] === key);

    if (!entry) {
      entry = [key, []];
      standingGroups.push(entry);
    }

    entry[1].push(row);
  });

  function renderStandingsTable(rows) {
    return (
      <div className="competition-table-wrapper">
        <table className="competition-table">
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
              <tr key={row.club?._id || index}>
                <td>{index + 1}</td>

                <td className="competition-table-club">
                  <ClubBadge club={row.club} size={30} fallback="Unknown club" nameClassName="cb-strong" />
                </td>

                <td>{row.played}</td>
                <td>{row.wins}</td>
                <td>{row.draws}</td>
                <td>{row.losses}</td>
                <td>{row.goalsFor}</td>
                <td>{row.goalsAgainst}</td>
                <td>
                  {row.goalDifference > 0 ? '+' : ''}
                  {row.goalDifference}
                </td>
                <td><strong>{row.points}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const completedMatches = matches.filter(
    match => match.status === 'completed'
  );

  const upcomingMatches = matches.filter(
    match => match.status === 'scheduled'
  );

  return (
    <main className="competition-details-page">
      <div className="competition-details-container">

        <Link to="/competitions" className="competition-back-link">
          <ArrowLeft size={17} />
          All Competitions
        </Link>

        {/* COMPETITION HEADER */}

        <section className="competition-details-hero">
          <div className="competition-details-icon">
            <Trophy size={45} />
          </div>

          <div className="competition-details-heading">
            <span className="section-kicker">
              TAMAULA COMPETITION
            </span>

            <h1>{competition.name}</h1>

            <p>
              {competition.description ||
                'Follow the competition, participating clubs and match results.'}
            </p>

            <div className="competition-meta">
              {competition.season && (
                <span>
                  <CalendarDays size={15} />
                  {competition.season}
                </span>
              )}

              <span className="competition-format-badge">
                {FORMAT_NAMES[format]}
              </span>

              <span className={`competition-status ${competition.status}`}>
                {competition.status}
              </span>
            </div>
          </div>
        </section>

        {/* COMPETITION STATISTICS */}

        <section className="competition-overview-stats">
          <div className="competition-stat-card">
            <Users size={22} />
            <strong>{clubs.length}</strong>
            <span>Participating Clubs</span>
          </div>

          <div className="competition-stat-card">
            <CalendarDays size={22} />
            <strong>{matches.length}</strong>
            <span>Total Matches</span>
          </div>

          <div className="competition-stat-card">
            <Trophy size={22} />
            <strong>{completedMatches.length}</strong>
            <span>Completed Matches</span>
          </div>

          <div className="competition-stat-card">
            <Target size={22} />
            <strong>{scorers.reduce((total, item) => total + item.goals, 0)}</strong>
            <span>Recorded Goals</span>
          </div>
        </section>

        {/* NAVIGATION TABS */}

        <SponsorBanner competition={competition._id} padded={false} className="competition-sponsor" />

        <nav className="competition-tabs">
          {tabs.map(tab => (
            <button
              key={tab}
              type="button"
              className={activeTab === tab ? 'active' : ''}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </nav>

        {/* OVERVIEW */}

        {activeTab === 'Overview' && (
          <section className="competition-tab-content">
            <div className="competition-section-heading">
              <div>
                <span className="section-kicker">COMPETITION INFORMATION</span>
                <h2>Competition Overview</h2>
              </div>
            </div>

            <div className="competition-overview-grid">
              <div className="competition-information-card">
                <h3>About this competition</h3>
                <p>
                  {competition.description ||
                    'No additional competition description has been provided.'}
                </p>

                <div className="competition-information-row">
                  <CalendarDays size={18} />
                  <div>
                    <small>Start date</small>
                    <strong>{formatDate(competition.startDate)}</strong>
                  </div>
                </div>

                <div className="competition-information-row">
                  <CalendarDays size={18} />
                  <div>
                    <small>End date</small>
                    <strong>{formatDate(competition.endDate)}</strong>
                  </div>
                </div>

                <div className="competition-information-row">
                  <Clock size={18} />
                  <div>
                    <small>Registration deadline</small>
                    <strong>{formatDate(competition.registrationDeadline)}</strong>
                  </div>
                </div>
              </div>

              <div className="competition-information-card">
                <h3>Competition activity</h3>

                <div className="competition-activity-row">
                  <span>Participating clubs</span>
                  <strong>{clubs.length}</strong>
                </div>

                <div className="competition-activity-row">
                  <span>Upcoming matches</span>
                  <strong>{upcomingMatches.length}</strong>
                </div>

                <div className="competition-activity-row">
                  <span>Completed matches</span>
                  <strong>{completedMatches.length}</strong>
                </div>

                <div className="competition-activity-row">
                  <span>Registered top scorers</span>
                  <strong>{scorers.length}</strong>
                </div>
              </div>
            </div>

            <div className="competition-quick-links">
              {format !== 'friendly' && (
                <button
                  onClick={() =>
                    setActiveTab(format === 'groups' ? 'Group Tables' : 'Standings')
                  }
                >
                  <Medal size={19} />
                  {format === 'groups' ? 'View Group Tables' : 'View League Table'}
                </button>
              )}

              <button onClick={() => setActiveTab('Top Scorers')}>
                <Target size={19} />
                View Top Scorers
              </button>

              <button onClick={() => setActiveTab('Fixtures & Results')}>
                <CalendarDays size={19} />
                View Fixtures
              </button>
            </div>
          </section>
        )}

        {/* PARTICIPATING CLUBS */}

        {activeTab === 'Clubs' && (
          <section className="competition-tab-content">
            <div className="competition-section-heading">
              <div>
                <span className="section-kicker">THE PARTICIPANTS</span>
                <h2>Participating Clubs</h2>
              </div>
              <span>{clubs.length} clubs</span>
            </div>

            {clubs.length === 0 ? (
              <div className="competition-empty">
                No approved clubs have registered for this competition yet.
              </div>
            ) : (
              <div className="competition-clubs-grid">
                {clubs.map(club => (
                  <article className="competition-club-card" key={club._id}>
                    <div className="competition-club-logo">
                      {club.logo ? (
                        <img src={club.logo} alt={club.name} />
                      ) : (
                        <Trophy size={28} />
                      )}
                    </div>

                    <div>
                      <h3>{club.name}</h3>
                      <p>
                        <MapPin size={14} />
                        {club.lga || club.homeGround || 'Kano State'}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* LEAGUE STANDINGS */}

        {(activeTab === 'Standings' || activeTab === 'Group Tables') && (
          <section className="competition-tab-content">
            <div className="competition-section-heading">
              <div>
                <span className="section-kicker">
                  {format === 'groups' ? 'GROUP STAGE' : 'LEAGUE TABLE'}
                </span>
                <h2>{format === 'groups' ? 'Group Tables' : 'Competition Standings'}</h2>
                <p>
                  Win = 3 points · Draw = 1 point · Loss = 0 points
                </p>
              </div>
            </div>

            {standings.length === 0 ? (
              <div className="competition-empty">
                Standings will appear when approved clubs are registered.
              </div>
            ) : (
              standingGroups.map(([group, rows]) => (
                <div key={group || 'all'}>
                  {group && (
                    <h3 className="competition-group-title">Group {group}</h3>
                  )}
                  {renderStandingsTable(rows)}
                </div>
              ))
            )}
          </section>
        )}

        {/* DISCIPLINE */}

        {activeTab === 'Discipline' && (
          <section className="competition-section">
            <div className="competition-section-heading">
              <div>
                <span className="section-kicker">FAIR PLAY</span>
                <h2>Cards and suspensions</h2>
                {discipline.rules?.enabled && (
                  <p>
                    {discipline.rules.yellowCardsForSuspension} yellow cards earn a{' '}
                    {discipline.rules.yellowSuspensionMatches}-match ban. A red card (or two yellows in one match) earns a{' '}
                    {discipline.rules.redCardSuspensionMatches}-match ban.
                  </p>
                )}
              </div>
            </div>

            <h3 className="competition-group-title">
              <ShieldAlert size={18} style={{ verticalAlign: '-3px' }} /> Currently suspended
            </h3>

            {!discipline.suspended.length ? (
              <div className="competition-empty">Nobody is suspended right now.</div>
            ) : (
              <div className="competition-table-wrapper">
                <table className="competition-table">
                  <thead>
                    <tr>
                      <th>Player</th>
                      <th>Club</th>
                      <th>Reason</th>
                      <th>Matches left</th>
                    </tr>
                  </thead>
                  <tbody>
                    {discipline.suspended.map(item => (
                      <tr key={item.playerId}>
                        <td><strong>{item.name}</strong></td>
                        <td style={{ textAlign: 'left' }}>
                          <ClubBadge club={item.club} size={28} nameClassName="cb-strong" />
                        </td>
                        <td>{item.bans[0]?.reason}</td>
                        <td>{item.bans.reduce((sum, ban) => sum + ban.remaining, 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <h3 className="competition-group-title">Cards this season</h3>

            {!discipline.cards.length ? (
              <div className="competition-empty">No cards have been shown yet.</div>
            ) : (
              <div className="competition-table-wrapper">
                <table className="competition-table">
                  <thead>
                    <tr>
                      <th>Player</th>
                      <th>Club</th>
                      <th>Yellow</th>
                      <th>Red</th>
                    </tr>
                  </thead>
                  <tbody>
                    {discipline.cards.map(item => (
                      <tr key={item.playerId}>
                        <td><strong>{item.name}</strong></td>
                        <td style={{ textAlign: 'left' }}>
                          <ClubBadge club={item.club} size={28} nameClassName="cb-strong" />
                        </td>
                        <td>{item.yellowCards}</td>
                        <td>{item.redCards}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TOP SCORERS */}

        {activeTab === 'Top Scorers' && (
          <section className="competition-tab-content">
            <div className="competition-section-heading">
              <div>
                <span className="section-kicker">GOLDEN BOOT RACE</span>
                <h2>Top Scorers</h2>
                <p>Goals recorded in this competition only.</p>
              </div>
            </div>

            {scorers.length === 0 ? (
              <div className="competition-empty">
                No goals have been recorded in completed matches yet.
              </div>
            ) : (
              <div className="competition-scorers-list">
                {scorers.map(scorer => (
                  <article
                    className="competition-scorer-card"
                    key={scorer.player._id}
                  >
                    <span className="scorer-rank">
                      {scorer.rank}
                    </span>

                    <div className="scorer-avatar">
                      {scorer.player.profilePicture ? (
                        <img
                          src={scorer.player.profilePicture}
                          alt={scorer.player.fullName}
                        />
                      ) : (
                        <Users size={25} />
                      )}
                    </div>

                    <div className="scorer-player-info">
                      <h3>{scorer.player.fullName}</h3>
                      <p>
                        <ClubBadge club={scorer.club} size={20} fallback="Club not available" />
                      </p>
                    </div>

                    <div className="scorer-goals">
                      <strong>{scorer.goals}</strong>
                      <span>
                        {scorer.goals === 1 ? 'GOAL' : 'GOALS'}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* FIXTURES AND RESULTS */}

        {activeTab === 'Fixtures & Results' && (
          <section className="competition-tab-content">
            <div className="competition-section-heading">
              <div>
                <span className="section-kicker">MATCH CENTRE</span>
                <h2>Fixtures & Results</h2>
              </div>
            </div>

            {matches.length === 0 ? (
              <div className="competition-empty">
                No fixtures or results are available for this competition yet.
              </div>
            ) : (
              <div className="competition-matches-list">
                {matches.map(match => (
                  <article className="competition-match-card" key={match._id}>
                    <div className="competition-match-meta">
                      <span>{formatDate(match.kickoff)}</span>
                      <span>
                        {match.group ? `Group ${match.group} · ` : ''}
                        {match.round || 'Competition Match'}
                      </span>
                      <span className={`match-status ${match.status}`}>
                        {match.status}
                      </span>
                    </div>

                    <div className="competition-match-teams">
                      <div className="match-team">
                        <ClubBadge club={match.homeClub} size={44} stacked fallback="Home club" />
                      </div>

                      <div className="match-score">
                        {match.status === 'completed' || match.status === 'live' ? (
                          <>
                            <strong>{match.homeScore ?? 0}</strong>
                            <span>:</span>
                            <strong>{match.awayScore ?? 0}</strong>
                          </>
                        ) : (
                          <span className="match-vs">VS</span>
                        )}
                        {match.homePenalties !== null &&
                          match.homePenalties !== undefined &&
                          match.awayPenalties !== null &&
                          match.awayPenalties !== undefined && (
                            <small className="match-pens">
                              ({match.homePenalties}-{match.awayPenalties} pens)
                            </small>
                          )}
                      </div>

                      <div className="match-team away">
                        <ClubBadge club={match.awayClub} size={44} stacked fallback="Away club" />
                      </div>
                    </div>

                    <div className="competition-match-footer">
                      <span>
                        <Clock size={14} />
                        {formatTime(match.kickoff)}
                      </span>

                      <span>
                        <MapPin size={14} />
                        {match.venue || 'Venue TBA'}
                      </span>

                      {(match.status === 'completed' || match.status === 'live') && (
                        <ShareResultButton match={match} label="Share result" style={{ marginLeft: 'auto', color: '#1c3b81' }} />
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

      </div>
    </main>
  );
}

export default CompetitionDetails;
