import React, { useEffect, useState } from 'react';
import {
  Routes, Route, Link, NavLink, useNavigate, useLocation
} from 'react-router-dom';

import {
  Menu, X, Trophy, Users, CalendarDays, ArrowUpRight,
  MapPin, ChevronRight, Activity, Clock, CheckCircle2, Shield
} from 'lucide-react';

import { api } from './api';
import ClubDashboard from './ClubDashboard';
import AdminDashboard from './AdminDashboard';
import PlayerDashboard from './PlayerDashboard';
import LgaAdminDashboard from './pages/LgaAdminDashboard';
import PaymentCallback from './PaymentCallback';
import Contact, { CONTACT_EMAIL } from './Contact';
import ClubBadge, { ClubSelect } from './ClubBadge';
import SponsorBanner from './SponsorBanner';
import { ShareResultButton } from './ResultCard';
import { formatNaira, periodLabel } from './SubscriptionPricing';

// Competition components
import Competitions from './Competitions';
import CompetitionDetails from './CompetitionDetails';

const KANO_LGAS = [
  'Ajingi','Albasu','Bagwai','Bebeji','Bichi','Bunkure',
  'Dala','Dambatta','Dawakin Kudu','Dawakin Tofa',
  'Doguwa','Fagge','Gabasawa','Garko','Garun Mallam',
  'Gaya','Gezawa','Gwale','Gwarzo','Kabo','Kano Municipal',
  'Karaye','Kibiya','Kiru','Kumbotso','Kunchi','Kura',
  'Madobi','Makoda','Minjibir','Nasarawa','Rano',
  'Rimin Gado','Rogo','Shanono','Sumaila','Takai',
  'Tarauni','Tofa','Tsanyawa','Tudun Wada','Ungogo',
  'Warawa','Wudil'
];

/* =====================================================
   BRAND
===================================================== */

function Brand() {
  return (
    <Link to="/" className="brand">
      <img className="brand-mark" src="/brand.png" alt="TAMAULA logo" width="42" height="42" />
      <span>
        TAMAULA
        <small>GRASSROOTS FOOTBALL</small>
      </span>
    </Link>
  );
}

/* =====================================================
   HEADER / NAVIGATION
===================================================== */

function Header() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const nav = useNavigate();

  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('tamaula_user') || 'null');
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      setUser(JSON.parse(localStorage.getItem('tamaula_user') || 'null'));
    } catch {
      setUser(null);
    }
  }, [location.pathname]);

  useEffect(() => {
    const refreshUser = () => {
      try {
        setUser(JSON.parse(localStorage.getItem('tamaula_user') || 'null'));
      } catch {
        setUser(null);
      }
    };

    window.addEventListener('storage', refreshUser);
    window.addEventListener('tamaula-auth-change', refreshUser);

    return () => {
      window.removeEventListener('storage', refreshUser);
      window.removeEventListener('tamaula-auth-change', refreshUser);
    };
  }, []);

  function closeMenu() {
    setOpen(false);
  }

  function signOut() {
    localStorage.removeItem('tamaula_token');
    localStorage.removeItem('tamaula_user');

    window.dispatchEvent(new Event('tamaula-auth-change'));

    setUser(null);
    setOpen(false);
    nav('/');
  }

  const links = [
    ['Home', '/'],
    ['Clubs', '/clubs'],
    ['Matches', '/matches'],
    ['Competitions', '/competitions'],
    ['Standings', '/standings'],
    ['Players', '/players']
  ];

  return (
    <header className="header">
      <div className="nav wrap">
        <Brand />

        <nav className={open ? 'nav-links show' : 'nav-links'}>
          {links.map(([title, path]) => (
            <NavLink
              key={path}
              to={path}
              onClick={closeMenu}
            >
              {title}
            </NavLink>
          ))}

          {/* Mobile authentication buttons */}
          <div className="mobile-auth-actions">
            {user ? (
              <>
                <Link
                  className="mobile-login-link"
                  to="/dashboard"
                  onClick={closeMenu}
                >
                  Dashboard
                </Link>

                <button
                  className="mobile-register-link"
                  type="button"
                  onClick={signOut}
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link
                  className="mobile-login-link"
                  to="/login"
                  onClick={closeMenu}
                >
                  Sign in
                </Link>

                <Link
                  className="mobile-register-link"
                  to="/register"
                  onClick={closeMenu}
                >
                  Join TAMAULA
                  <ArrowUpRight size={16} />
                </Link>
              </>
            )}
          </div>
        </nav>

        {/* Desktop authentication buttons */}
        <div className="nav-actions">
          {user ? (
            <>
              <Link className="login-link" to="/dashboard">
                Dashboard
              </Link>

              <button
                className="btn btn-primary nav-cta"
                type="button"
                onClick={signOut}
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link className="login-link" to="/login">
                Sign in
              </Link>

              <Link className="btn btn-primary nav-cta" to="/register">
                Join TAMAULA <ArrowUpRight size={16} />
              </Link>
            </>
          )}
        </div>

        <button
          className="menu-btn"
          type="button"
          onClick={() => setOpen(previous => !previous)}
          aria-label={open ? 'Close navigation' : 'Open navigation'}
          aria-expanded={open}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}

/* =====================================================
   FOOTER
===================================================== */

function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        <div>
          <Brand />
          <p>
            Building a stronger future for grassroots football
            across Kano State.
          </p>
        </div>

        <div>
          <b>Explore</b>
          <Link to="/clubs">Clubs</Link>
          <Link to="/matches">Fixtures & results</Link>
          <Link to="/competitions">Competitions</Link>
          <Link to="/standings">League standings</Link>
        </div>

        <div>
          <b>Get involved</b>
          <Link to="/register?type=club">Register a club</Link>
          <Link to="/register?type=player">Player registration</Link>
          <Link to="/contact">Contact</Link>
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </div>

        <div className="footer-note">
          Local talent. Official records. One football community.

          <small>
            © {new Date().getFullYear()} TAMAULA. All rights reserved.
          </small>
        </div>
      </div>
    </footer>
  );
}

/* =====================================================
   CLUB LOGO FOR MATCH CARDS
===================================================== */

function ClubMatchLogo({ club, fallback = 'T' }) {
  const [imageFailed, setImageFailed] = useState(false);

  const logo =
    club?.logo ||
    club?.logoUrl ||
    club?.crest ||
    club?.image ||
    club?.profilePicture ||
    '';

  const clubName = club?.name || fallback;

  useEffect(() => {
    setImageFailed(false);
  }, [logo]);

  return (
    <div className="club-crest">
      {logo && !imageFailed ? (
        <img
          src={logo}
          alt={`${clubName} logo`}
          onError={() => setImageFailed(true)}
        />
      ) : (
        clubName.slice(0, 1).toUpperCase()
      )}
    </div>
  );
}

/* =====================================================
   HOMEPAGE
===================================================== */

function Home() {
  const [stats, setStats] = useState({
    clubs: '—',
    players: '—',
    competitions: '—',
    upcomingMatches: '—'
  });

  const [matches, setMatches] = useState([]);
  const [matchesLoading, setMatchesLoading] = useState(true);

  useEffect(() => {
    let active = true;

    api('/public/overview')
      .then(data => {
        if (active) setStats(data);
      })
      .catch(() => {});

    api('/public/matches')
      .then(data => {
        if (active) {
          setMatches(Array.isArray(data) ? data : []);
        }
      })
      .catch(() => {
        if (active) setMatches([]);
      })
      .finally(() => {
        if (active) setMatchesLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const shown = matches
    .filter(match => match.status !== 'completed')
    .slice(0, 3);

  return (
    <>
      <section className="hero">
        <div className="hero-bg-ball">
          <img src="/logo-mark.png" alt="" />
        </div>

        <div className="wrap hero-content">
          <div className="eyebrow">
            <span /> KANO STATE FOOTBALL NETWORK
          </div>

          <h1>
            Where local<br />
            <em>football lives.</em>
          </h1>

          <p className="hero-copy">
            The home of grassroots football in Kano. Discover clubs,
            follow competitions, track every goal and celebrate the
            players shaping the game.
          </p>

          <div className="hero-buttons">
            <Link to="/clubs" className="btn btn-primary">
              Explore the clubs <ArrowUpRight size={17} />
            </Link>

            <Link to="/register" className="btn btn-outline">
              Become part of it
            </Link>
          </div>

          <div className="hero-foot">
            <span>
              <MapPin size={15} /> Kano State, Nigeria
            </span>

            <span>
              <Activity size={15} /> One community. Every league.
            </span>
          </div>
        </div>

        <div className="hero-side">
          <div className="side-label">THE GAME. OUR HOME.</div>
          <div className="side-number">
            01<span>/ 44 LGAs</span>
          </div>
        </div>
      </section>

      <section className="stats-band">
        <div className="wrap stats-grid">
          {[
            [Users, stats.clubs, 'APPROVED CLUBS'],
            [Activity, stats.players, 'REGISTERED PLAYERS'],
            [Trophy, stats.competitions, 'COMPETITIONS'],
            [CalendarDays, stats.upcomingMatches, 'UPCOMING FIXTURES']
          ].map(([Icon, number, label]) => (
            <div className="stat" key={label}>
              <Icon />
              <strong>{number}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </section>

      <SponsorBanner />

      <section className="section wrap">
        <div className="section-heading">
          <div>
            <div className="eyebrow dark">THE MATCH CENTRE</div>
            <h2>
              Next up on the pitch<span>.</span>
            </h2>
            <p>
              Fixtures and results from the competitions that matter.
            </p>
          </div>

          <Link className="text-link" to="/matches">
            All fixtures <ArrowUpRight size={16} />
          </Link>
        </div>

        {matchesLoading ? (
          <div className="directory-loading">
            <div className="directory-spinner"></div>
            <p>Loading fixtures...</p>
          </div>
        ) : shown.length > 0 ? (
          <div className="match-grid">
            {shown.map((match, index) => (
              <article className="match-card" key={match._id || index}>
                <div className="match-meta">
                  <span>
                    {match.competition?.name || 'TAMAULA MATCH'}
                  </span>

                  <span className="live-dot">
                    {match.status === 'live'
                      ? 'LIVE'
                      : match.status === 'completed'
                        ? 'FULL TIME'
                        : 'UPCOMING'}
                  </span>
                </div>

                {/* Match teams with club logos */}
                <div className="match-teams">
                  <div>
                    <ClubMatchLogo
                      club={match.homeClub}
                      fallback="H"
                    />

                    <b>{match.homeClub?.name || 'Home club'}</b>
                  </div>

                  <div className="versus">
                    {match.status === 'completed' || match.status === 'live'
                      ? `${match.homeScore ?? 0} : ${match.awayScore ?? 0}`
                      : 'VS'}
                  </div>

                  <div>
                    <ClubMatchLogo
                      club={match.awayClub}
                      fallback="A"
                    />

                    <b>{match.awayClub?.name || 'Away club'}</b>
                  </div>
                </div>

                <div className="match-bottom">
                  <span>
                    <CalendarDays size={14} />
                    {match.kickoff
                      ? new Date(match.kickoff).toLocaleDateString()
                      : 'Date TBA'}
                  </span>

                  <span>
                    <Clock size={14} />
                    {match.kickoff
                      ? new Date(match.kickoff).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : 'Time TBA'}
                  </span>

                  {(match.status === 'completed' || match.status === 'live') && (
                    <ShareResultButton match={match} label="Share" style={{ marginLeft: 'auto', color: '#1c3b81' }} />
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="directory-empty">
            <div className="directory-empty-icon">
              <CalendarDays size={28} />
            </div>

            <h3>No upcoming fixtures</h3>
            <p>
              Upcoming matches will appear here when they are
              scheduled and published.
            </p>

            <Link to="/matches" className="text-link">
              View match centre <ArrowUpRight size={16} />
            </Link>
          </div>
        )}
      </section>

      <section className="feature-section">
        <div className="wrap feature-grid">
          <div>
            <div className="eyebrow">MORE THAN A SCORELINE</div>

            <h2>
              Every player has<br />
              a story worth<br />
              <em>recording.</em>
            </h2>

            <p>
              From the first registration to the final whistle,
              TAMAULA gives clubs and players a trusted home for
              their football journey.
            </p>

            <Link className="btn btn-primary" to="/register">
              Create your profile <ArrowUpRight size={16} />
            </Link>
          </div>

          <div className="feature-list">
            {[
              [
                '01',
                'Official player records',
                'Keep goals, assists, appearances and discipline history in one place.'
              ],
              [
                '02',
                'Transparent competitions',
                'Follow fixtures, verified results and automatically updated standings.'
              ],
              [
                '03',
                'Clear club workflows',
                'Manage player approvals, competition entries, lineups and transfers.'
              ]
            ].map(([number, title, description]) => (
              <div key={number}>
                <span>{number}</span>
                <div>
                  <b>{title}</b>
                  <p>{description}</p>
                </div>
                <ChevronRight />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="ad-wrap wrap">
        <div className="ad-label">ADVERTISEMENT</div>
        <div className="ad-slot">
          Your brand could be seen here
          <span>Partner with grassroots football</span>
        </div>
      </section>

      <section className="cta-section">
        <div className="wrap cta-inner">
          <div>
            <div className="eyebrow">
              THE NEXT CHAPTER STARTS HERE
            </div>

            <h2>
              Be part of the<br />
              <em>football story.</em>
            </h2>
          </div>

          <div>
            <p>
              Are you a club, player or football organiser in Kano State?
              Bring your game into one connected community.
            </p>

            <Link className="btn btn-primary" to="/register">
              Get started <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

/* =====================================================
   CLUBS / PLAYERS / MATCHES DIRECTORY
===================================================== */

function DataPage({ title, description, path, kind }) {
  const [data, setData] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;

    async function loadData() {
      setLoading(true);
      setError('');

      try {
        const result = await api(path);

        if (!active) return;

        const records = Array.isArray(result)
          ? result
          : result?.clubs ||
            result?.players ||
            result?.matches ||
            result?.competitions ||
            [];

        setData(records);
      } catch (e) {
        if (active) {
          setError(e.message || 'Unable to load records.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();

    return () => {
      active = false;
    };
  }, [path]);

  const filteredData = data.filter(item => {
    const clubName = item.club?.name || item.clubName || '';

    const searchText = [
      item.name,
      item.fullName,
      item.lga,
      item.position,
      item.homeGround,
      item.description,
      clubName
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return searchText.includes(search.toLowerCase());
  });

  function calculateAge(dateOfBirth) {
    if (!dateOfBirth) return null;

    const birth = new Date(dateOfBirth);
    if (Number.isNaN(birth.getTime())) return null;

    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();

    if (
      today.getMonth() < birth.getMonth() ||
      (today.getMonth() === birth.getMonth() &&
        today.getDate() < birth.getDate())
    ) {
      age--;
    }

    return age >= 0 ? age : null;
  }

  function ImageFallback({ name, isPlayer = false }) {
    return (
      <div
        className={
          isPlayer
            ? 'directory-fallback player-fallback'
            : 'directory-fallback'
        }
      >
        {(name || 'T').charAt(0).toUpperCase()}
      </div>
    );
  }

  function renderImage(item, name) {
    const imageUrl =
      kind === 'clubs'
        ? item.logo
        : kind === 'players'
          ? item.profilePicture
          : '';

    if (!imageUrl) {
      return (
        <ImageFallback
          name={name}
          isPlayer={kind === 'players'}
        />
      );
    }

    return (
      <>
        <img
          src={imageUrl}
          alt={name}
          className="directory-card-image"
          onError={e => {
            e.currentTarget.style.display = 'none';
            const fallback = e.currentTarget.nextElementSibling;
            if (fallback) fallback.style.display = 'grid';
          }}
        />

        <div
          className={
            kind === 'players'
              ? 'directory-fallback player-fallback'
              : 'directory-fallback'
          }
          style={{ display: 'none' }}
        >
          {name.charAt(0).toUpperCase()}
        </div>
      </>
    );
  }

  const isDirectory = kind === 'clubs' || kind === 'players';

  return (
    <main className="directory-page">
      <div className="directory-container">
        <div className="directory-heading">
          <div className="eyebrow dark">TAMAULA DIRECTORY</div>
          <h1>{title}<span>.</span></h1>
          <p>{description}</p>
        </div>

        {isDirectory && (
          <div className="directory-toolbar">
            <div className="directory-search">
              <span>⌕</span>
              <input
                type="search"
                placeholder={
                  kind === 'clubs'
                    ? 'Search clubs by name, LGA or home ground...'
                    : 'Search players by name, club or position...'
                }
                value={search}
                onChange={e => setSearch(e.target.value)}
              />

              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                >
                  <X size={17} />
                </button>
              )}
            </div>

            <div className="directory-count">
              <strong>{filteredData.length}</strong>
              <span>{kind === 'clubs' ? 'Clubs found' : 'Players found'}</span>
            </div>
          </div>
        )}

        {error && <div className="notice directory-error">{error}</div>}

        {loading ? (
          <div className="directory-loading">
            <div className="directory-spinner"></div>
            <p>Loading {kind}...</p>
          </div>
        ) : (
          <>
            <div
              className={
                kind === 'players'
                  ? 'directory-grid player-directory-grid'
                  : 'directory-grid'
              }
            >
              {filteredData.map((item, index) => {
                const name = item.name || item.fullName || 'TAMAULA Member';
                const clubName = item.club?.name || item.clubName || '';
                const age = calculateAge(item.dateOfBirth || item.dob);

                if (kind === 'clubs') {
                  return (
                    <article
                      className="directory-card club-directory-card"
                      key={item._id || index}
                    >
                      <div className="club-card-top">
                        <div className="club-card-logo">
                          {renderImage(item, name)}
                        </div>

                        <span className="directory-status">
                          <CheckCircle2 size={13} />
                          Approved
                        </span>
                      </div>

                      <div className="directory-card-content">
                        <span className="directory-category">FOOTBALL CLUB</span>
                        <h3>{name}</h3>

                        <div className="directory-info">
                          {item.lga && (
                            <span>
                              <MapPin size={15} />
                              {item.lga}, Kano State
                            </span>
                          )}

                          {item.homeGround && (
                            <span>
                              <Activity size={15} />
                              {item.homeGround}
                            </span>
                          )}
                        </div>

                        {item.description && (
                          <p className="directory-description">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <div className="directory-card-footer">
                        <span>Part of the TAMAULA network</span>
                        <Shield size={17} />
                      </div>
                    </article>
                  );
                }

                if (kind === 'players') {
                  return (
                    <article
                      className="directory-card player-directory-card"
                      key={item._id || index}
                    >
                      <div className="player-card-top">
                        <div className="player-card-image">
                          {renderImage(item, name)}
                        </div>

                        <span className="player-number">
                          {item.jerseyNumber ? `#${item.jerseyNumber}` : 'PLAYER'}
                        </span>
                      </div>

                      <div className="directory-card-content player-card-content">
                        <span className="directory-category">REGISTERED PLAYER</span>
                        <h3>{name}</h3>

                        {item.position && (
                          <span className="player-position">{item.position}</span>
                        )}

                        <div className="player-details">
                          {clubName && (
                            <span>
                              <ClubBadge club={item.club || { name: clubName }} size={22} />
                            </span>
                          )}

                          {age !== null && (
                            <span>
                              <CalendarDays size={14} />
                              {age} years old
                            </span>
                          )}
                        </div>

                        <div className="player-stats">
                          <div>
                            <strong>{item.stats?.goals ?? item.goals ?? 0}</strong>
                            <span>GOALS</span>
                          </div>

                          <div>
                            <strong>{item.stats?.assists ?? item.assists ?? 0}</strong>
                            <span>ASSISTS</span>
                          </div>

                          <div>
                            <strong>{item.stats?.appearances ?? item.appearances ?? 0}</strong>
                            <span>APPS</span>
                          </div>
                        </div>
                      </div>

                      <div className="directory-card-footer">
                        <span>TAMAULA player profile</span>
                        <Activity size={17} />
                      </div>
                    </article>
                  );
                }

                return (
                  <article
                    className="directory-card generic-directory-card"
                    key={item._id || index}
                  >
                    <div className="directory-card-content">
                      <span className="directory-category">{kind.toUpperCase()}</span>
                      <h3>{name}</h3>

                      <p className="directory-description">
                        {item.description || item.status || item.lga || 'TAMAULA'}
                      </p>

                      {item.kickoff && (
                        <span>{new Date(item.kickoff).toLocaleString()}</span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {!filteredData.length && (
              <div className="directory-empty">
                <div className="directory-empty-icon">
                  {kind === 'players'
                    ? <Users size={28} />
                    : <Shield size={28} />}
                </div>

                <h3>
                  {search ? 'No matching records found' : `No ${kind} available yet`}
                </h3>

                <p>
                  {search
                    ? 'Try another name or search term.'
                    : 'Records will appear here when they are published on TAMAULA.'}
                </p>

                {search && (
                  <button
                    className="directory-clear"
                    type="button"
                    onClick={() => setSearch('')}
                  >
                    Clear search
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}

/* =====================================================
   FORM FIELD
===================================================== */

function Field({
  label,
  value,
  onChange,
  type = 'text',
  required = true,
  ...props
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type={type}
        value={value ?? ''}
        onChange={e => onChange(e.target.value)}
        required={required}
        {...props}
      />
    </label>
  );
}

/* =====================================================
   AUTHENTICATION LAYOUT
===================================================== */

function AuthShell({ title, subtitle, children }) {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <Brand />
        <div className="eyebrow dark">YOUR FOOTBALL COMMUNITY</div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
        {children}
      </div>
    </main>
  );
}

/* =====================================================
   LOGIN
===================================================== */

function Login({ role }) {
  const [form, setForm] = useState({
    email: '',
    password: ''
  });

  const [error, setError] = useState('');
  const nav = useNavigate();

  const roleNames = {
    admin: 'Administrator',
    lga: 'LGA Administrator',
    club: 'Club',
    player: 'Player'
  };

  // Which account roles may use each login page.
  const allowedRoles = {
    admin: ['super_admin', 'admin'],
    lga: ['lga_admin'],
    club: ['club'],
    player: ['player']
  };

  async function submit(e) {
    e.preventDefault();
    setError('');

    try {
      const data = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify(form)
      });

      if (!allowedRoles[role]?.includes(data.user?.role)) {
        setError(
          `This login is for ${roleNames[role]} accounts. Please use the correct login page.`
        );
        return;
      }

      localStorage.setItem('tamaula_token', data.token);
      localStorage.setItem('tamaula_user', JSON.stringify(data.user));

      window.dispatchEvent(new Event('tamaula-auth-change'));
      nav('/dashboard');
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <AuthShell
      title={`${roleNames[role]} sign in`}
      subtitle={`Sign in to your TAMAULA ${roleNames[role].toLowerCase()} account.`}
    >
      <form onSubmit={submit}>
        <Field
          label="Email address"
          type="email"
          value={form.email}
          onChange={value => setForm({ ...form, email: value })}
        />

        <Field
          label="Password"
          type="password"
          value={form.password}
          onChange={value => setForm({ ...form, password: value })}
        />

        {error && <div className="error">{error}</div>}

        <button className="btn btn-primary full">
          Sign in <ArrowUpRight size={16} />
        </button>

        <p className="auth-switch" style={{ marginTop: 14 }}>
          <Link to="/forgot-password">Forgot your password?</Link>
        </p>
      </form>

      <p className="auth-switch">
        {role === 'admin' || role === 'lga'
          ? 'Authorised administrators only.'
          : (
            <>
              New to TAMAULA? <Link to="/register">Create an account</Link>
            </>
          )}
      </p>

      <p className="auth-switch">
        Other login: <Link to="/login">Choose account type</Link>
      </p>
    </AuthShell>
  );
}

/* =====================================================
   LOGIN SELECTOR
===================================================== */


/* =====================================================
   FORGOT / RESET PASSWORD
===================================================== */

function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');

    try {
      const data = await api('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email })
      });

      setSent(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter the email you registered with and we will send you a link to choose a new one."
    >
      {sent ? (
        <div className="success">
          <strong>Check your email.</strong>
          <p style={{ margin: '6px 0 0' }}>{sent}</p>
          <p style={{ margin: '6px 0 0', fontSize: 13 }}>
            Nothing arrived? Look in your spam folder, or write to{' '}
            <a href="mailto:tamaulateam@gmail.com">tamaulateam@gmail.com</a>.
          </p>
        </div>
      ) : (
        <form onSubmit={submit}>
          <Field label="Email address" type="email" value={email} onChange={setEmail} />

          {error && <div className="error">{error}</div>}

          <button className="btn btn-primary full" disabled={busy}>
            {busy ? 'Sending...' : 'Send reset link'} <ArrowUpRight size={16} />
          </button>
        </form>
      )}

      <p className="auth-switch">
        Remembered it? <Link to="/login">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}

function ResetPassword() {
  const nav = useNavigate();
  const token = new URLSearchParams(useLocation().search).get('token') || '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  const tooShort = password.length > 0 && password.length < 8;
  const mismatch = confirm.length > 0 && confirm !== password;

  async function submit(e) {
    e.preventDefault();
    setError('');

    if (password.length < 8) return setError('Password must contain at least 8 characters.');
    if (password !== confirm) return setError('The two passwords do not match.');

    setBusy(true);

    try {
      const data = await api('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password })
      });

      // Any old session on this device is no longer valid.
      localStorage.removeItem('tamaula_token');
      localStorage.removeItem('tamaula_user');
      window.dispatchEvent(new Event('tamaula-auth-change'));

      setDone(data.message);
      setTimeout(() => nav('/login'), 2500);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return (
      <AuthShell title="Reset link not valid" subtitle="This link is incomplete or has already been used.">
        <Link className="btn btn-primary full" to="/forgot-password">
          Request a new link
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" subtitle="Use at least 8 characters. You will be signed out everywhere else.">
      {done ? (
        <div className="success">
          <strong>{done}</strong>
          <p style={{ margin: '6px 0 0', fontSize: 13 }}>Taking you to sign in...</p>
        </div>
      ) : (
        <form onSubmit={submit}>
          <Field label="New password" type={show ? 'text' : 'password'} value={password} onChange={setPassword} />
          {tooShort && <small style={{ color: '#b42318' }}>At least 8 characters needed.</small>}

          <Field label="Confirm new password" type={show ? 'text' : 'password'} value={confirm} onChange={setConfirm} />
          {mismatch && <small style={{ color: '#b42318' }}>The passwords do not match yet.</small>}

          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, margin: '10px 0' }}>
            <input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} style={{ width: 'auto' }} />
            Show passwords
          </label>

          {error && <div className="error">{error}</div>}

          <button className="btn btn-primary full" disabled={busy}>
            {busy ? 'Saving...' : 'Save new password'} <ArrowUpRight size={16} />
          </button>
        </form>
      )}
    </AuthShell>
  );
}

function LoginSelector() {
  return (
    <AuthShell
      title="Choose your login"
      subtitle="Select the account type you want to sign in with."
    >
      <div className="dashboard-grid">
        {[
          ['Administrator', '/login/admin'],
          ['LGA Administrator', '/login/lga'],
          ['Club', '/login/club'],
          ['Player', '/login/player']
        ].map(([label, path]) => (
          <Link className="dashboard-card" to={path} key={path}>
            <h3>{label}</h3>
            <span>Continue to sign in <ArrowUpRight size={15} /></span>
          </Link>
        ))}
      </div>

      <p className="auth-switch">
        Need an account? <Link to="/register">Register with TAMAULA</Link>
      </p>
    </AuthShell>
  );
}

/* =====================================================
   PLAYER AND CLUB REGISTRATION
===================================================== */

function Register() {
  const [role, setRole] = useState('player');

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    fullName: '',
    clubName: '',
    lga: '',
    homeGround: '',
    dateOfBirth: '',
    jerseyNumber: '',
    gender: '',
    club: ''
  });

  const [clubs, setClubs] = useState([]);
  const [clubsLoading, setClubsLoading] = useState(false);
  const [clubsError, setClubsError] = useState('');

  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState('');

  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [pricing, setPricing] = useState(null);

  // Current club subscription price (set by the Super Admin).
  useEffect(() => {
    api('/public/pricing')
      .then(result => setPricing(result.subscription || null))
      .catch(() => setPricing(null));
  }, []);

  useEffect(() => {
    let active = true;

    setClubsLoading(true);
    setClubsError('');

    api('/public/clubs')
      .then(result => {
        if (!active) return;
        setClubs(Array.isArray(result) ? result : result.clubs || []);
      })
      .catch(e => {
        if (active) setClubsError(e.message || 'Could not load clubs.');
      })
      .finally(() => {
        if (active) setClubsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const availableClubs = clubs.filter(club =>
    club.lga?.toLowerCase() === form.lga.toLowerCase()
  );

  function updateField(key, value) {
    setForm(previous => ({
      ...previous,
      [key]: value
    }));
  }

  function calculateAge(dateOfBirth) {
    if (!dateOfBirth) return '';

    const birth = new Date(`${dateOfBirth}T00:00:00`);
    if (Number.isNaN(birth.getTime())) return '';

    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();

    const monthDifference = today.getMonth() - birth.getMonth();

    if (
      monthDifference < 0 ||
      (monthDifference === 0 && today.getDate() < birth.getDate())
    ) {
      age--;
    }

    return age >= 0 ? age : '';
  }

  function handleImageChange(e) {
    const file = e.target.files?.[0];

    setError('');
    setMsg('');

    if (!file) {
      setSelectedImage(null);
      setImagePreview('');
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPG, PNG or WEBP image.');
      e.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Image must not exceed 5MB.');
      e.target.value = '';
      return;
    }

    setSelectedImage(file);
    setImagePreview(URL.createObjectURL(file));
  }

  async function submit(e) {
    e.preventDefault();

    setMsg('');
    setError('');

    if (role === 'player') {
      if (!form.lga) {
        setError('Please select your Local Government Area.');
        return;
      }

      if (!form.club) {
        setError('Please select the club you want to join.');
        return;
      }

      if (!form.dateOfBirth) {
        setError('Please enter your date of birth.');
        return;
      }

      if (!form.jerseyNumber || Number(form.jerseyNumber) < 1) {
        setError('Please enter a valid jersey number.');
        return;
      }
    }

    try {
      const path = role === 'club'
        ? '/auth/register-club'
        : '/auth/register-player';

      const formData = new FormData();

      Object.entries(form).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          formData.append(key, value);
        }
      });

      if (selectedImage) {
        formData.append('image', selectedImage);
      }

      const data = await api(path, {
        method: 'POST',
        body: formData
      });

      setMsg(data.message || 'Registration submitted successfully.');

      setForm({
        name: '',
        email: '',
        password: '',
        phone: '',
        fullName: '',
        clubName: '',
        lga: '',
        homeGround: '',
        dateOfBirth: '',
        jerseyNumber: '',
        gender: '',
        club: ''
      });

      setSelectedImage(null);
      setImagePreview('');

      const fileInput = document.getElementById('registration-image');
      if (fileInput) fileInput.value = '';
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <AuthShell
      title="Join the movement"
      subtitle="Create your TAMAULA account. Registration is reviewed before access is granted."
    >
      <div className="role-switch">
        <button
          className={role === 'player' ? 'active' : ''}
          onClick={() => {
            setRole('player');
            setError('');
            setMsg('');
          }}
          type="button"
        >
          Player
        </button>

        <button
          className={role === 'club' ? 'active' : ''}
          onClick={() => {
            setRole('club');
            setError('');
            setMsg('');
          }}
          type="button"
        >
          Club administrator
        </button>
      </div>

      <form onSubmit={submit}>
        <Field
          label="Your full name"
          value={form.name}
          onChange={v => updateField('name', v)}
        />

        <Field
          label="Email address"
          type="email"
          value={form.email}
          onChange={v => updateField('email', v)}
        />

        <Field
          label="Phone number"
          type="tel"
          value={form.phone}
          onChange={v => updateField('phone', v)}
        />

        <Field
          label="Password"
          type="password"
          value={form.password}
          onChange={v => updateField('password', v)}
        />

        {role === 'club' ? (
          <>
            <Field
              label="Club name"
              value={form.clubName}
              onChange={v => updateField('clubName', v)}
            />

            <label className="field">
              <span>Local Government Area</span>
              <select
                value={form.lga}
                onChange={e => updateField('lga', e.target.value)}
                required
              >
                <option value="">Select an LGA</option>
                {KANO_LGAS.map(lga => (
                  <option key={lga} value={lga}>{lga}</option>
                ))}
              </select>
            </label>

            <Field
              label="Home ground"
              value={form.homeGround}
              onChange={v => updateField('homeGround', v)}
              required={false}
            />
          </>
        ) : (
          <>
            <Field
              label="Player's full name"
              value={form.fullName}
              onChange={v => updateField('fullName', v)}
            />

            <label className="field">
              <span>Local Government Area</span>
              <select
                value={form.lga}
                onChange={e => {
                  updateField('lga', e.target.value);
                  updateField('club', '');
                }}
                required
              >
                <option value="">Select your LGA</option>
                {KANO_LGAS.map(lga => (
                  <option key={lga} value={lga}>{lga}</option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Select your club</span>
              <ClubSelect
                required
                clubs={availableClubs}
                value={form.club || ''}
                disabled={!form.lga || clubsLoading}
                placeholder={
                  !form.lga
                    ? 'Select your LGA first'
                    : clubsLoading
                      ? 'Loading clubs...'
                      : availableClubs.length
                        ? 'Choose your club'
                        : 'No approved clubs found in this LGA'
                }
                onChange={id => updateField('club', id)}
              />

              {clubsError && <small className="error">{clubsError}</small>}

              {form.lga && !clubsLoading && !availableClubs.length && (
                <small>No approved clubs are currently listed for this LGA.</small>
              )}
            </label>

            <Field
              label="Date of birth"
              type="date"
              value={form.dateOfBirth}
              onChange={v => updateField('dateOfBirth', v)}
              max={new Date().toISOString().split('T')[0]}
            />

            {form.dateOfBirth && (
              <div className="notice">
                Your age: <strong>{calculateAge(form.dateOfBirth)} years</strong>
              </div>
            )}

            <Field
              label="Jersey number"
              type="number"
              value={form.jerseyNumber}
              onChange={v => updateField('jerseyNumber', v)}
              min="1"
              max="99"
            />

            <label className="field">
              <span>Gender</span>
              <select
                value={form.gender}
                onChange={e => updateField('gender', e.target.value)}
                required
              >
                <option value="">Select gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </label>
          </>
        )}

        <div className="image-upload-section">
          <label className="field">
            <span>
              {role === 'club' ? 'Upload Club Logo' : 'Upload Player Profile Picture'}
            </span>

            <input
              id="registration-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageChange}
            />

            <small>JPG, PNG or WEBP. Maximum file size: 5MB.</small>
          </label>

          {imagePreview && (
            <div className="image-preview">
              <img
                src={imagePreview}
                alt="Selected image preview"
                style={{
                  width: 120,
                  height: 120,
                  objectFit: 'cover',
                  borderRadius: role === 'club' ? '12px' : '50%',
                  border: '2px solid #ddd'
                }}
              />

              <p>Image selected successfully</p>

              <button
                type="button"
                onClick={() => {
                  setSelectedImage(null);
                  setImagePreview('');

                  const input = document.getElementById('registration-image');
                  if (input) input.value = '';
                }}
              >
                Remove image
              </button>
            </div>
          )}
        </div>

        {role === 'club' && pricing && (
          <div className="notice">
            Club access requires a subscription of{' '}
            <strong>{formatNaira(pricing.amount)}</strong> per{' '}
            {periodLabel(pricing.durationMonths)}, payable after you sign in.
          </div>
        )}

        {error && <div className="error">{error}</div>}

        {msg && (
          <div className="success">
            <CheckCircle2 size={17} /> {msg}
          </div>
        )}

        <button className="btn btn-primary full" type="submit">
          Submit registration <ArrowUpRight size={16} />
        </button>
      </form>

      <p className="auth-switch">
        Already registered? <Link to="/login">Sign in</Link>
      </p>
    </AuthShell>
  );
}

/* =====================================================
   DASHBOARD ROUTER
===================================================== */

function Dashboard() {
  let user = null;

  try {
    user = JSON.parse(localStorage.getItem('tamaula_user') || 'null');
  } catch {
    user = null;
  }

  if (!user) {
    return (
      <main className="page wrap">
        <h1>Sign in required<span>.</span></h1>

        <Link className="btn btn-primary" to="/login">
          Go to sign in
        </Link>
      </main>
    );
  }

  if (user.role === 'super_admin' || user.role === 'admin') {
    return <AdminDashboard />;
  }

  if (user.role === 'lga_admin') {
    return <LgaAdminDashboard />;
  }

  if (user.role === 'club') {
    return <ClubDashboard />;
  }

  if (user.role === 'player') {
    return <PlayerDashboard />;
  }

  return (
    <main className="page wrap">
      <h1>Account role not recognised<span>.</span></h1>
      <Link className="btn btn-primary" to="/login">
        Sign in again
      </Link>
    </main>
  );
}

/* =====================================================
   NOT FOUND
===================================================== */

function NotFound() {
  return (
    <main className="page wrap">
      <h1>Page not found<span>.</span></h1>

      <Link to="/" className="btn btn-primary">
        Return home
      </Link>
    </main>
  );
}

/* =====================================================
   MAIN APPLICATION
===================================================== */

export default function App() {
  const { pathname } = useLocation();

  // Dashboards are full-screen workspaces with their own navigation and
  // sign-out, so the public header and footer are hidden there.
  const fullScreen = pathname === '/dashboard' || pathname.startsWith('/dashboard/');

  return (
    <>
      {!fullScreen && <Header />}

      <Routes>
        <Route path="/" element={<Home />} />

        <Route
          path="/clubs"
          element={
            <DataPage
              title="The clubs"
              description="Discover approved football clubs across Kano State."
              path="/public/clubs"
              kind="clubs"
            />
          }
        />

        <Route
          path="/players"
          element={
            <DataPage
              title="The players"
              description="Meet the footballers building their records and their future."
              path="/public/players"
              kind="players"
            />
          }
        />

        <Route
          path="/competitions"
          element={<Competitions />}
        />

        <Route
          path="/competitions/:slug"
          element={<CompetitionDetails />}
        />

        <Route
          path="/matches"
          element={
            <DataPage
              title="Fixtures & results"
              description="Upcoming fixtures and completed match results."
              path="/public/matches"
              kind="matches"
            />
          }
        />

        <Route
          path="/standings"
          element={<Competitions />}
        />

        <Route path="/login" element={<LoginSelector />} />

        <Route
          path="/login/admin"
          element={<Login role="admin" />}
        />

        <Route path="/forgot-password" element={<ForgotPassword />} />

        <Route path="/reset-password" element={<ResetPassword />} />

        <Route
          path="/login/lga"
          element={<Login role="lga" />}
        />

        <Route
          path="/login/club"
          element={<Login role="club" />}
        />

        <Route
          path="/login/player"
          element={<Login role="player" />}
        />

        <Route path="/register" element={<Register />} />

        <Route path="/contact" element={<Contact />} />

        <Route path="/dashboard" element={<Dashboard />} />

        <Route
          path="/payment/callback"
          element={<PaymentCallback kind="subscription" />}
        />

        <Route
          path="/subscription/verify"
          element={<PaymentCallback kind="subscription" />}
        />

        <Route
          path="/competition-payment/verify"
          element={<PaymentCallback kind="competition" />}
        />

        <Route path="*" element={<NotFound />} />
      </Routes>

      {!fullScreen && <Footer />}
    </>
  );
}