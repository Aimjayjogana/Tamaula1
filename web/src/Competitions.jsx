
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  CalendarDays,
  ArrowUpRight,
  Search,
  AlertCircle
} from 'lucide-react';

import { api } from './api';
import SponsorBanner from './SponsorBanner';
import './Competitions.css';

function formatDate(date) {
  if (!date) return 'Date to be announced';

  return new Date(date).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

const FORMAT_FILTERS = [
  { id: 'all', label: 'All competitions' },
  { id: 'league', label: 'Leagues' },
  { id: 'groups', label: 'Groups & knockout' },
  { id: 'friendly', label: 'Friendly matches' }
];

const FORMAT_NAMES = {
  league: 'League',
  groups: 'Groups + Knockout',
  friendly: 'Friendly'
};

function Competitions() {
  const [competitions, setCompetitions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState('all');

  useEffect(() => {
    let active = true;

    async function fetchCompetitions() {
      try {
        setLoading(true);
        setError('');

        const data = await api('/public/competitions');

        if (active) {
          setCompetitions(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Unable to load competitions.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchCompetitions();

    return () => {
      active = false;
    };
  }, []);

  const formatOf = competition => competition.format || 'league';

  const filteredCompetitions = competitions.filter(
    competition =>
      (formatFilter === 'all' || formatOf(competition) === formatFilter) &&
      `${competition.name || ''} ${competition.season || ''}`
        .toLowerCase()
        .includes(search.toLowerCase())
  );

  const countFor = id =>
    id === 'all'
      ? competitions.length
      : competitions.filter(competition => formatOf(competition) === id).length;

  return (
    <main className="competitions-page">
      <section className="competitions-hero">
        <div className="competitions-hero-content">
          <span className="competitions-eyebrow">
            <Trophy size={15} />
            TAMAULA COMPETITIONS
          </span>

          <h1>Every Competition.<br />Every Moment.</h1>

          <p>
            Discover football competitions, follow participating clubs,
            track league standings and see who's leading the scoring charts.
          </p>

          <div className="competition-hero-stats">
            <div>
              <strong>{competitions.length}</strong>
              <span>Competitions</span>
            </div>
            <div>
              <strong>3</strong>
              <span>Points for a win</span>
            </div>
            <div>
              <strong>1</strong>
              <span>Point for a draw</span>
            </div>
          </div>
        </div>

        <div className="competitions-hero-icon">
          <Trophy size={130} strokeWidth={1} />
        </div>
      </section>

      <section className="competitions-content">
        <div className="competitions-heading">
          <div>
            <span className="section-kicker">EXPLORE</span>
            <h2>All Competitions</h2>
            <p>Find a competition and follow its journey.</p>
          </div>

          <div className="competition-search">
            <Search size={18} />
            <input
              type="search"
              placeholder="Search competitions..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        <SponsorBanner padded={false} className="competition-sponsor" />

        <div className="competition-format-tabs" role="tablist">
          {FORMAT_FILTERS.map(item => (
            <button
              type="button"
              role="tab"
              aria-selected={formatFilter === item.id}
              key={item.id}
              className={formatFilter === item.id ? 'active' : ''}
              onClick={() => setFormatFilter(item.id)}
            >
              {item.label} <span>{countFor(item.id)}</span>
            </button>
          ))}
        </div>

        {loading && (
          <div className="competition-message">
            <div className="competition-spinner" />
            <p>Loading competitions...</p>
          </div>
        )}

        {!loading && error && (
          <div className="competition-message error">
            <AlertCircle size={24} />
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && filteredCompetitions.length === 0 && (
          <div className="competition-message">
            <Trophy size={35} />
            <h3>No competitions found</h3>
            <p>
              {search
                ? 'Try another search term.'
                : 'There are currently no public competitions available.'}
            </p>
          </div>
        )}

        {!loading && !error && filteredCompetitions.length > 0 && (
          <div className="competitions-grid">
            {filteredCompetitions.map(competition => {
              const competitionId = competition.slug || competition._id;

              return (
                <article
                  className="competition-card"
                  key={competition._id}
                >
                  <div className="competition-card-top">
                    <div className="competition-card-icon">
                      <Trophy size={27} />
                    </div>

                    <span className="competition-format-badge">
                      {FORMAT_NAMES[formatOf(competition)]}
                    </span>

                    <span className={`competition-status ${competition.status}`}>
                      {competition.status}
                    </span>
                  </div>

                  <div className="competition-card-body">
                    <span className="competition-season">
                      {competition.season || 'Football competition'}
                    </span>

                    <h3>{competition.name}</h3>

                    <p>
                      {competition.description ||
                        'Follow the clubs, fixtures, results and standings in this competition.'}
                    </p>

                    <div className="competition-date">
                      <CalendarDays size={16} />
                      <span>
                        {formatDate(competition.startDate)}
                      </span>
                    </div>

                    <Link
                      to={`/competitions/${competitionId}`}
                      className="competition-view-link"
                    >
                      Explore Competition
                      <ArrowUpRight size={18} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

export default Competitions;
