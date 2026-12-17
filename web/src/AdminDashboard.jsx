
import React, { useCallback, useEffect, useState } from "react";
import {
  LayoutDashboard, ShieldCheck, Users, Trophy, CalendarDays,
  Menu, X, LogOut, RefreshCw, Check, XCircle, Plus,
  Clock, Activity, ChevronRight, AlertCircle,
  Edit3, Trash2, Target, Save, Wallet, MessageSquare, Megaphone, ShieldAlert, Banknote
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { api } from "./api";
import LgaAdminManagement from "./LgaAdminManagement";
import SubscriptionPricing from "./SubscriptionPricing";
import Messages, { useUnreadMessages } from "./Messages";
import ClubBadge, { ClubSelect } from "./ClubBadge";
import SponsorsManager from "./SponsorsManager";
import ClubSubscriptions from "./ClubSubscriptions";
import DisciplineAdmin from "./DisciplineAdmin";
import { ShareResultButton } from "./ResultCard";
import MatchSheetButton from "./MatchSheetButton";
import CompetitionManager, { CompetitionFormatFields, emptyFormatFields } from "./CompetitionManager";
import "./AdminDashboard.css";

const sections = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "clubs", label: "Club approvals", icon: ShieldCheck },
  { id: "entries", label: "Competition entries", icon: Users },
  { id: "competitions", label: "Competitions", icon: Trophy },
  { id: "matches", label: "Match centre", icon: CalendarDays },
  { id: "lga-admins", label: "LGA Administrators", icon: Users },
  { id: "payments", label: "Club payments", icon: Banknote },
  { id: "pricing", label: "Subscription pricing", icon: Wallet },
  { id: "discipline", label: "Discipline", icon: ShieldAlert },
  { id: "sponsors", label: "Sponsors", icon: Megaphone },
  { id: "messages", label: "Messages", icon: MessageSquare }
];

const emptyCompetition = {
  ...emptyFormatFields,
  name: "",
  description: "",
  season: "",
  startDate: "",
  endDate: "",
  registrationDeadline: "",
  registrationFee: "0",
  status: "draft"
};

const emptyMatch = {
  competition: "",
  homeClub: "",
  awayClub: "",
  kickoff: "",
  venue: "",
  round: ""
};

const emptyEvent = {
  player: "",
  club: "",
  type: "goal",
  minute: "",
  notes: ""
};

function StatCard({ icon: Icon, label, value, accent }) {
  return (
    <article className="admin-stat">
      <div className={`admin-stat-icon ${accent || ""}`}>
        <Icon size={21} />
      </div>
      <span>{label}</span>
      <strong>{value ?? "—"}</strong>
    </article>
  );
}

function Status({ value }) {
  return (
    <span className={`admin-status ${String(value).toLowerCase()}`}>
      {value || "Pending"}
    </span>
  );
}

export default function AdminDashboard() {
  const navigate = useNavigate();

  const [section, setSection] = useState("overview");
  const unreadMessages = useUnreadMessages();
  const [mobileOpen, setMobileOpen] = useState(false);

  const [summary, setSummary] = useState({});
  const [clubs, setClubs] = useState([]);
  const [entries, setEntries] = useState([]);
  const [competitions, setCompetitions] = useState([]);
  const [allClubs, setAllClubs] = useState([]);
  const [matches, setMatches] = useState([]);
  const [players, setPlayers] = useState([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [eventBusy, setEventBusy] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [competitionForm, setCompetitionForm] = useState(emptyCompetition);
  const [matchForm, setMatchForm] = useState(emptyMatch);

  // Match management
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [eventForm, setEventForm] = useState(emptyEvent);
  const [editingEvent, setEditingEvent] = useState(null);

  const user = JSON.parse(
    localStorage.getItem("tamaula_user") || "null"
  );

  // ==========================================
  // LOAD SUPER ADMIN DATA
  // ==========================================

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const results = await Promise.allSettled([
        api("/admin/summary"),
        api("/admin/pending-clubs"),
        api("/admin/pending-competition-entries"),
        api("/public/competitions"),
        api("/public/clubs"),
        api("/admin/matches"),
        api("/public/players")
      ]);

      const [
        stats,
        pendingClubs,
        pendingEntries,
        competitionList,
        clubList,
        matchList,
        playerList
      ] = results;

      if (stats.status === "fulfilled") {
        setSummary(stats.value);
      } else {
        throw stats.reason;
      }

      setClubs(
        pendingClubs.status === "fulfilled"
          ? pendingClubs.value
          : []
      );

      setEntries(
        pendingEntries.status === "fulfilled"
          ? pendingEntries.value
          : []
      );

      setCompetitions(
        competitionList.status === "fulfilled"
          ? competitionList.value
          : []
      );

      setAllClubs(
        clubList.status === "fulfilled"
          ? clubList.value
          : []
      );

      setMatches(
        matchList.status === "fulfilled"
          ? matchList.value
          : []
      );

      setPlayers(
        playerList.status === "fulfilled"
          ? playerList.value
          : []
      );
    } catch (err) {
      setError(err.message || "Unable to load Super Admin data.");
    } finally {
      setLoading(false);
    }
  }, []);

  // ==========================================
  // SUPER ADMIN AUTHORIZATION
  // ==========================================

  useEffect(() => {
    if (!user || user.role !== "super_admin") {
      navigate("/login", { replace: true });
      return;
    }

    loadData();
  }, [navigate, loadData, user?.role]);

  // ==========================================
  // CLUB APPROVALS
  // ==========================================

  async function decideClub(id, status) {
    setBusy(id);
    setError("");
    setMessage("");

    try {
      await api(`/admin/clubs/${id}/decision`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });

      setMessage(`Club ${status} successfully.`);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  // ==========================================
  // COMPETITION ENTRY APPROVALS
  // ==========================================

  async function decideEntry(id, status) {
    setBusy(id);
    setError("");
    setMessage("");

    try {
      await api(`/admin/competition-entries/${id}/decision`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });

      setMessage(`Competition entry ${status} successfully.`);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  // ==========================================
  // CREATE COMPETITION
  // ==========================================

  async function createCompetition(e) {
    e.preventDefault();

    setBusy("competition");
    setError("");
    setMessage("");

    try {
      await api("/admin/competitions", {
        method: "POST",
        body: JSON.stringify(competitionForm)
      });

      setCompetitionForm(emptyCompetition);
      setMessage("Competition created successfully.");

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  // ==========================================
  // CREATE MATCH
  // ==========================================

  async function createMatch(e) {
    e.preventDefault();

    if (matchForm.homeClub === matchForm.awayClub) {
      setError("A club cannot play against itself.");
      return;
    }

    setBusy("match");
    setError("");
    setMessage("");

    try {
      await api("/admin/matches", {
        method: "POST",
        body: JSON.stringify({
          ...matchForm,
          kickoff: matchForm.kickoff
            ? new Date(matchForm.kickoff).toISOString()
            : undefined
        })
      });

      setMatchForm(emptyMatch);
      setMessage("Fixture created successfully.");

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  // ==========================================
  // OPEN MATCH MANAGER
  // ==========================================

  async function openMatchManager(match) {
    setBusy(match._id);
    setError("");
    setMessage("");

    try {
      const data = await api(`/admin/matches/${match._id}`);

      setSelectedMatch(data);
      setEditingEvent(null);
      setEventForm(emptyEvent);
    } catch (err) {
      setError(err.message || "Unable to load match details.");
    } finally {
      setBusy("");
    }
  }

  // ==========================================
  // REFRESH SELECTED MATCH
  // ==========================================

  async function refreshSelectedMatch() {
    if (!selectedMatch?._id) return;

    const data = await api(
      `/admin/matches/${selectedMatch._id}`
    );

    setSelectedMatch(data);
  }

  // ==========================================
  // CLOSE MATCH MANAGER
  // ==========================================

  function closeMatchManager() {
    setSelectedMatch(null);
    setEditingEvent(null);
    setEventForm(emptyEvent);
  }

  // ==========================================
  // EDIT EVENT
  // ==========================================

  function startEditEvent(event) {
    setEditingEvent(event._id);

    setEventForm({
      player: event.player?._id || event.player || "",
      club: event.club?._id || event.club || "",
      type: event.type,
      minute: String(event.minute ?? ""),
      notes: event.notes || ""
    });
  }

  // ==========================================
  // RECORD OR UPDATE EVENT
  // ==========================================

  async function saveMatchEvent(e) {
    e.preventDefault();

    if (!selectedMatch) return;

    if (
      !eventForm.player ||
      !eventForm.club ||
      eventForm.minute === ""
    ) {
      setError("Select a player, club and match minute.");
      return;
    }

    const minute = Number(eventForm.minute);

    if (
      !Number.isInteger(minute) ||
      minute < 0 ||
      minute > 130
    ) {
      setError("Enter a valid match minute between 0 and 130.");
      return;
    }

    setEventBusy(true);
    setError("");
    setMessage("");

    try {
      const payload = {
        ...eventForm,
        minute
      };

      const endpoint = editingEvent
        ? `/admin/matches/${selectedMatch._id}/events/${editingEvent}`
        : `/admin/matches/${selectedMatch._id}/events`;

      await api(endpoint, {
        method: editingEvent ? "PATCH" : "POST",
        body: JSON.stringify(payload)
      });

      await refreshSelectedMatch();
      await loadData();

      setEditingEvent(null);
      setEventForm(emptyEvent);

      setMessage(
        editingEvent
          ? "Match event updated successfully."
          : "Match event recorded successfully."
      );
    } catch (err) {
      setError(err.message || "Unable to save match event.");
    } finally {
      setEventBusy(false);
    }
  }

  // ==========================================
  // DELETE EVENT
  // ==========================================

  async function deleteMatchEvent(eventId) {
    if (
      !window.confirm(
        "Are you sure you want to delete this match event?"
      )
    ) {
      return;
    }

    setEventBusy(true);
    setError("");
    setMessage("");

    try {
      await api(
        `/admin/matches/${selectedMatch._id}/events/${eventId}`,
        { method: "DELETE" }
      );

      await refreshSelectedMatch();
      await loadData();

      if (editingEvent === eventId) {
        setEditingEvent(null);
        setEventForm(emptyEvent);
      }

      setMessage("Match event deleted successfully.");
    } catch (err) {
      setError(err.message || "Unable to delete event.");
    } finally {
      setEventBusy(false);
    }
  }

  // ==========================================
  // CHANGE MATCH STATUS
  // ==========================================

  async function changeMatchStatus(status) {
    if (!selectedMatch) return;

    setEventBusy(true);
    setError("");
    setMessage("");

    try {
      await api(
        `/admin/matches/${selectedMatch._id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status })
        }
      );

      await refreshSelectedMatch();
      await loadData();

      setMessage(`Match status changed to ${status}.`);
    } catch (err) {
      setError(err.message || "Unable to update match status.");
    } finally {
      setEventBusy(false);
    }
  }

  // ==========================================
  // COMPLETE MATCH
  // ==========================================

  async function completeMatch() {
    if (!selectedMatch) return;

    if (
      !window.confirm(
        "Complete this match using the goals currently recorded?"
      )
    ) {
      return;
    }

    setEventBusy(true);
    setError("");
    setMessage("");

    try {
      await api(
        `/admin/matches/${selectedMatch._id}/complete`,
        { method: "PATCH" }
      );

      await refreshSelectedMatch();
      await loadData();

      setMessage(
        "Match completed and competition standings recalculated."
      );
    } catch (err) {
      setError(err.message || "Unable to complete match.");
    } finally {
      setEventBusy(false);
    }
  }

  // ==========================================
  // SIGN OUT
  // ==========================================

  function signOut() {
    localStorage.removeItem("tamaula_token");
    localStorage.removeItem("tamaula_user");
    navigate("/login", { replace: true });
  }

  const title =
    sections.find(item => item.id === section)?.label || "Overview";

  // ==========================================
  // MATCH PLAYER FILTER
  // ==========================================

  const availablePlayers = players.filter(player => {
    const playerClub = player.club?._id || player.club;

    return String(playerClub) === String(eventForm.club);
  });

  return (
    <div className="admin-shell">

      {mobileOpen && (
        <button
          className="admin-overlay"
          aria-label="Close menu"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* SIDEBAR */}

      <aside className={`admin-sidebar ${mobileOpen ? "open" : ""}`}>
        <div className="admin-brand">
          <img className="admin-brand-mark" src="/brand.png" alt="TAMAULA logo" width="42" height="42" />

          <div>
            <strong>TAMAULA</strong>
            <small>SUPER ADMINISTRATION</small>
          </div>

          <button
            className="admin-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="admin-side-label">WORKSPACE</div>

        <nav className="admin-nav">
          {sections.map(item => {
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                className={section === item.id ? "active" : ""}
                onClick={() => {
                  setSection(item.id);
                  setMobileOpen(false);
                  setError("");
                  setMessage("");
                }}
              >
                <Icon size={19} />
                <span>{item.label}</span>
                {item.id === "messages" && unreadMessages > 0 && (
                  <b className="admin-unread">{unreadMessages}</b>
                )}
                <ChevronRight size={15} />
              </button>
            );
          })}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-profile">
            <div className="admin-avatar">
              {(user?.name || "S").charAt(0).toUpperCase()}
            </div>

            <div>
              <strong>{user?.name || "Super Administrator"}</strong>
              <small>Super Administrator</small>
            </div>
          </div>

          <button className="admin-signout" onClick={signOut}>
            <LogOut size={17} /> Sign out
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}

      <main className="admin-main">

        <header className="admin-topbar">
          <button
            className="admin-mobile-menu"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={22} />
          </button>

          <div>
            <span>SUPER ADMINISTRATION / {title.toUpperCase()}</span>
            <h1>{title}</h1>
          </div>

          <button
            className="admin-refresh"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw
              size={16}
              className={loading ? "spin" : ""}
            />
            <span>Refresh data</span>
          </button>
        </header>

        <div className="admin-content">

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

          {/* ================================= */}
          {/* OVERVIEW */}
          {/* ================================= */}

          {section === "overview" && (
            <>
              <div className="admin-welcome">
                <div>
                  <span className="admin-kicker">
                    TAMAULA SUPER ADMIN CONTROL CENTRE
                  </span>

                  <h2>
                    Good to see you,{" "}
                    {user?.name?.split(" ")[0] || "Admin"}.
                  </h2>

                  <p>
                    Manage clubs, competitions and football
                    activities across Kano State.
                  </p>
                </div>

                <div className="admin-welcome-ball">
                  <Trophy size={65} />
                </div>
              </div>

              <div className="admin-stat-grid">
                <StatCard
                  icon={ShieldCheck}
                  label="APPROVED CLUBS"
                  value={summary.clubs}
                />

                <StatCard
                  icon={Users}
                  label="APPROVED PLAYERS"
                  value={summary.players}
                />

                <StatCard
                  icon={Trophy}
                  label="COMPETITIONS"
                  value={summary.competitions}
                />

                <StatCard
                  icon={CalendarDays}
                  label="ALL MATCHES"
                  value={summary.matches}
                />
              </div>

              <div className="admin-section-heading">
                <div>
                  <span className="admin-kicker">
                    NEEDS YOUR ATTENTION
                  </span>
                  <h2>Pending applications</h2>
                </div>
              </div>

              <div className="admin-stat-grid pending-grid">
                <StatCard
                  icon={Clock}
                  label="CLUB APPLICATIONS"
                  value={summary.pendingClubs}
                  accent="warning"
                />

                <StatCard
                  icon={Trophy}
                  label="COMPETITION ENTRIES"
                  value={summary.pendingEntries}
                  accent="warning"
                />
              </div>

              <div className="admin-quick-grid">
                <button onClick={() => setSection("clubs")}>
                  <ShieldCheck />

                  <span>
                    <b>Review clubs</b>
                    <small>{clubs.length} awaiting review</small>
                  </span>

                  <ChevronRight />
                </button>

                <button onClick={() => setSection("entries")}>
                  <Users />

                  <span>
                    <b>Review competition entries</b>
                    <small>{entries.length} awaiting review</small>
                  </span>

                  <ChevronRight />
                </button>

                <button onClick={() => setSection("matches")}>
                  <Activity />

                  <span>
                    <b>Manage fixtures</b>
                    <small>Schedule and update matches</small>
                  </span>

                  <ChevronRight />
                </button>
              </div>
            </>
          )}

          {/* ================================= */}
          {/* CLUB APPROVALS */}
          {/* ================================= */}

          {section === "clubs" && (
            <>
              <div className="admin-section-heading">
                <div>
                  <span className="admin-kicker">
                    REGISTRATION MANAGEMENT
                  </span>

                  <h2>Club applications</h2>

                  <p>
                    Review clubs requesting to join the TAMAULA network.
                  </p>
                </div>

                <span className="admin-count">
                  {clubs.length} pending
                </span>
              </div>

              {loading ? (
                <div className="admin-empty">
                  Loading club applications...
                </div>
              ) : clubs.length === 0 ? (
                <div className="admin-empty">
                  No pending club applications.
                </div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>CLUB</th>
                        <th>MANAGER</th>
                        <th>LOCATION</th>
                        <th>ACTION</th>
                      </tr>
                    </thead>

                    <tbody>
                      {clubs.map(club => (
                        <tr key={club._id}>
                          <td>
                            <b><ClubBadge club={club} size={34} /></b>
                            <small>
                              {club.contactEmail || "Club application"}
                            </small>
                          </td>

                          <td>
                            {club.manager?.name || "Not available"}
                            <small>{club.manager?.email || ""}</small>
                          </td>

                          <td>{club.lga || "—"}</td>

                          <td>
                            <div className="admin-actions">
                              <button
                                disabled={busy === club._id}
                                className="approve"
                                onClick={() =>
                                  decideClub(club._id, "approved")
                                }
                              >
                                <Check size={15} /> Approve
                              </button>

                              <button
                                disabled={busy === club._id}
                                className="reject"
                                onClick={() =>
                                  decideClub(club._id, "rejected")
                                }
                              >
                                <XCircle size={15} /> Reject
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* ================================= */}
          {/* COMPETITION ENTRIES */}
          {/* ================================= */}

          {section === "entries" && (
            <>
              <div className="admin-section-heading">
                <div>
                  <span className="admin-kicker">
                    COMPETITION MANAGEMENT
                  </span>

                  <h2>Competition entries</h2>

                  <p>
                    Review clubs applying to participate in competitions.
                  </p>
                </div>

                <span className="admin-count">
                  {entries.length} pending
                </span>
              </div>

              {loading ? (
                <div className="admin-empty">Loading entries...</div>
              ) : entries.length === 0 ? (
                <div className="admin-empty">
                  No pending competition entries.
                </div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>CLUB</th>
                        <th>COMPETITION</th>
                        <th>STATUS</th>
                        <th>ACTION</th>
                      </tr>
                    </thead>

                    <tbody>
                      {entries.map(entry => (
                        <tr key={entry._id}>
                          <td>
                            <b><ClubBadge club={entry.club} size={32} fallback="Unknown club" /></b>
                          </td>

                          <td>
                            {entry.competition?.name || "Unknown competition"}
                          </td>

                          <td>
                            <Status value={entry.status} />
                          </td>

                          <td>
                            <div className="admin-actions">
                              <button
                                disabled={busy === entry._id}
                                className="approve"
                                onClick={() =>
                                  decideEntry(entry._id, "approved")
                                }
                              >
                                <Check size={15} /> Approve
                              </button>

                              <button
                                disabled={busy === entry._id}
                                className="reject"
                                onClick={() =>
                                  decideEntry(entry._id, "rejected")
                                }
                              >
                                <XCircle size={15} /> Reject
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* ================================= */}
          {/* COMPETITIONS */}
          {/* ================================= */}

          {section === "competitions" && (
            <>
              <div className="admin-section-heading">
                <div>
                  <span className="admin-kicker">
                    LEAGUE OPERATIONS
                  </span>

                  <h2>Competitions</h2>

                  <p>
                    Create and manage TAMAULA competitions.
                  </p>
                </div>

                <span className="admin-count">
                  {competitions.length} competitions
                </span>
              </div>

              <div className="admin-form-card">
                <h3>
                  <Plus size={19} /> Create a competition
                </h3>

                <form
                  onSubmit={createCompetition}
                  className="admin-form"
                >
                  <label>
                    Competition name

                    <input
                      required
                      value={competitionForm.name}
                      onChange={e =>
                        setCompetitionForm({
                          ...competitionForm,
                          name: e.target.value
                        })
                      }
                      placeholder="e.g. Kano State Premier League"
                    />
                  </label>

                  <label>
                    Season

                    <input
                      value={competitionForm.season}
                      onChange={e =>
                        setCompetitionForm({
                          ...competitionForm,
                          season: e.target.value
                        })
                      }
                      placeholder="e.g. 2026/2027"
                    />
                  </label>

                  <label>
                    Start date

                    <input
                      type="date"
                      value={competitionForm.startDate}
                      onChange={e =>
                        setCompetitionForm({
                          ...competitionForm,
                          startDate: e.target.value
                        })
                      }
                    />
                  </label>

                  <label>
                    End date

                    <input
                      type="date"
                      value={competitionForm.endDate}
                      onChange={e =>
                        setCompetitionForm({
                          ...competitionForm,
                          endDate: e.target.value
                        })
                      }
                    />
                  </label>

                  <label>
                    Registration deadline

                    <input
                      type="date"
                      value={competitionForm.registrationDeadline}
                      onChange={e =>
                        setCompetitionForm({
                          ...competitionForm,
                          registrationDeadline: e.target.value
                        })
                      }
                    />
                  </label>

                  <CompetitionFormatFields
                    form={competitionForm}
                    setForm={setCompetitionForm}
                  />

                  <label>
                    Registration fee (₦)

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={competitionForm.registrationFee}
                      onChange={e =>
                        setCompetitionForm({
                          ...competitionForm,
                          registrationFee: e.target.value
                        })
                      }
                      placeholder="0 = free"
                    />
                  </label>

                  <label>
                    Status

                    <select
                      value={competitionForm.status}
                      onChange={e =>
                        setCompetitionForm({
                          ...competitionForm,
                          status: e.target.value
                        })
                      }
                    >
                      <option value="draft">Draft</option>
                      <option value="active">Active</option>
                      <option value="completed">Completed</option>
                    </select>
                  </label>

                  <label className="wide">
                    Description

                    <textarea
                      value={competitionForm.description}
                      onChange={e =>
                        setCompetitionForm({
                          ...competitionForm,
                          description: e.target.value
                        })
                      }
                      placeholder="Describe this competition..."
                    />
                  </label>

                  <button
                    className="admin-primary"
                    disabled={busy === "competition"}
                  >
                    {busy === "competition"
                      ? "Creating..."
                      : "Create competition"}

                    <Plus size={17} />
                  </button>
                </form>
              </div>

              <CompetitionManager
                apiBase="/admin/competition-tools"
                theme="dark"
              />
            </>
          )}

          {/* ================================= */}
          {/* MATCH CENTRE */}
          {/* ================================= */}

          {/* ================================= */}
          {/* LGA ADMINISTRATORS */}
          {/* ================================= */}

          {section === "lga-admins" && <LgaAdminManagement />}

          {/* ================================= */}
          {/* SUBSCRIPTION PRICING */}
          {/* ================================= */}

          {section === "pricing" && <SubscriptionPricing />}

          {/* ================================= */}
          {/* MESSAGES */}
          {/* ================================= */}

          {section === "payments" && <ClubSubscriptions />}

          {section === "discipline" && <DisciplineAdmin />}

          {section === "sponsors" && <SponsorsManager />}

          {section === "messages" && (
            <>
              <div className="admin-section-heading">
                <div>
                  <p>
                    Message LGA administrators, clubs and players, or send an
                    announcement to a whole group.
                  </p>
                </div>
              </div>

              <Messages theme="dark" />
            </>
          )}

          {section === "matches" && (
            <>
              <div className="admin-section-heading">
                <div>
                  <span className="admin-kicker">
                    FIXTURES & RESULTS
                  </span>

                  <h2>Match centre</h2>

                  <p>
                    Schedule matches and manage goals, assists and match events.
                  </p>
                </div>

                <span className="admin-count">
                  {matches.length} matches
                </span>
              </div>

              {/* CREATE FIXTURE */}

              <div className="admin-form-card">
                <h3>
                  <Plus size={19} /> Schedule a fixture
                </h3>

                <form
                  onSubmit={createMatch}
                  className="admin-form"
                >
                  <label>
                    Competition

                    <select
                      required
                      value={matchForm.competition}
                      onChange={e =>
                        setMatchForm({
                          ...matchForm,
                          competition: e.target.value
                        })
                      }
                    >
                      <option value="">Select competition</option>

                      {competitions.map(c => (
                        <option key={c._id} value={c._id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Home club

                    <ClubSelect
                      required
                      clubs={allClubs}
                      value={matchForm.homeClub}
                      placeholder="Select home club"
                      disabledIds={[matchForm.awayClub].filter(Boolean)}
                      onChange={id =>
                        setMatchForm({
                          ...matchForm,
                          homeClub: id
                        })
                      }
                    />
                  </label>

                  <label>
                    Away club

                    <ClubSelect
                      required
                      clubs={allClubs}
                      value={matchForm.awayClub}
                      placeholder="Select away club"
                      disabledIds={[matchForm.homeClub].filter(Boolean)}
                      onChange={id =>
                        setMatchForm({
                          ...matchForm,
                          awayClub: id
                        })
                      }
                    />
                  </label>

                  <label>
                    Kickoff

                    <input
                      required
                      type="datetime-local"
                      value={matchForm.kickoff}
                      onChange={e =>
                        setMatchForm({
                          ...matchForm,
                          kickoff: e.target.value
                        })
                      }
                    />
                  </label>

                  <label>
                    Venue

                    <input
                      value={matchForm.venue}
                      onChange={e =>
                        setMatchForm({
                          ...matchForm,
                          venue: e.target.value
                        })
                      }
                      placeholder="Match venue"
                    />
                  </label>

                  <label>
                    Round

                    <input
                      value={matchForm.round}
                      onChange={e =>
                        setMatchForm({
                          ...matchForm,
                          round: e.target.value
                        })
                      }
                      placeholder="e.g. Matchday 1"
                    />
                  </label>

                  <button
                    className="admin-primary"
                    disabled={busy === "match"}
                  >
                    {busy === "match"
                      ? "Scheduling..."
                      : "Create fixture"}

                    <Plus size={17} />
                  </button>
                </form>
              </div>

              {/* FIXTURE LIST */}

              <div className="admin-section-heading">
                <div>
                  <h2>All fixtures and results</h2>
                </div>
              </div>

              <div className="admin-match-list">
                {matches.map(match => (
                  <article
                    className="admin-match"
                    key={match._id}
                  >
                    <div className="admin-match-meta">
                      <span>
                        {match.competition?.name || "Competition"}
                      </span>

                      <Status value={match.status} />
                    </div>

                    <div className="admin-match-teams">
                      <b>
                        <ClubBadge club={match.homeClub} size={44} stacked fallback="Home club" />
                      </b>

                      <strong>
                        {match.homeScore ?? 0} : {match.awayScore ?? 0}
                      </strong>

                      <b>
                        <ClubBadge club={match.awayClub} size={44} stacked fallback="Away club" />
                      </b>
                    </div>

                    <div className="admin-match-foot">
                      <span>
                        <CalendarDays size={14} />

                        {match.kickoff
                          ? new Date(match.kickoff).toLocaleString()
                          : "Date not set"}
                      </span>

                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>

                        <MatchSheetButton matchId={match._id} />

                        {(match.status === "completed" || match.status === "live") && (

                          <ShareResultButton match={match} label="Share" />

                        )}
                      <button
                        disabled={busy === match._id}
                        onClick={() => openMatchManager(match)}
                      >
                        {busy === match._id
                          ? "Loading..."
                          : "Manage match"}
                      </button>

                      </div>
                    </div>
                  </article>
                ))}

                {!matches.length && (
                  <div className="admin-empty">
                    No matches have been scheduled yet.
                  </div>
                )}
              </div>

              {/* MATCH MANAGEMENT MODAL */}

              {selectedMatch && (
                <div className="match-manager-overlay">
                  <div className="match-manager">

                    {/* HEADER */}

                    <div className="match-manager-header">
                      <div>
                        <span className="admin-kicker">
                          TAMAULA MATCH OPERATIONS
                        </span>

                        <h2>Match management</h2>

                        <p>
                          {selectedMatch.competition?.name || "Competition"}
                        </p>
                      </div>

                      <button
                        onClick={closeMatchManager}
                        className="match-manager-close"
                        aria-label="Close match manager"
                      >
                        <X size={22} />
                      </button>
                    </div>

                    {/* SCOREBOARD */}

                    <div className="match-manager-score">
                      <div>
                        <strong>
                          <ClubBadge club={selectedMatch.homeClub} size={56} stacked />
                        </strong>

                        <small>HOME</small>
                      </div>

                      <div className="match-manager-score-number">
                        <strong>
                          {selectedMatch.homeScore ?? 0}
                        </strong>

                        <span>:</span>

                        <strong>
                          {selectedMatch.awayScore ?? 0}
                        </strong>
                      </div>

                      <div>
                        <strong>
                          <ClubBadge club={selectedMatch.awayClub} size={56} stacked />
                        </strong>

                        <small>AWAY</small>
                      </div>
                    </div>

                    {/* STATUS CONTROLS */}

                    <div className="match-manager-status">
                      <Status value={selectedMatch.status} />

                      <div className="match-status-actions">
                        {selectedMatch.status === "scheduled" && (
                          <button
                            disabled={eventBusy}
                            onClick={() => changeMatchStatus("live")}
                          >
                            <Activity size={15} />
                            Start match
                          </button>
                        )}

                        {selectedMatch.status === "live" && (
                          <button
                            disabled={eventBusy}
                            onClick={completeMatch}
                          >
                            <Check size={15} />
                            Complete match
                          </button>
                        )}

                        {selectedMatch.status === "postponed" && (
                          <button
                            disabled={eventBusy}
                            onClick={() => changeMatchStatus("scheduled")}
                          >
                            Reschedule match
                          </button>
                        )}

                        {selectedMatch.status === "completed" && (
                          <button
                            disabled={eventBusy}
                            onClick={() => changeMatchStatus("live")}
                          >
                            Reopen match
                          </button>
                        )}
                      </div>
                    </div>

                    {/* EVENT FORM */}

                    <div className="match-event-form-card">
                      <h3>
                        <Target size={19} />

                        {editingEvent
                          ? "Edit match event"
                          : "Record match event"}
                      </h3>

                      <form
                        onSubmit={saveMatchEvent}
                        className="match-event-form"
                      >
                        <label>
                          Event type

                          <select
                            value={eventForm.type}
                            onChange={e =>
                              setEventForm({
                                ...eventForm,
                                type: e.target.value
                              })
                            }
                          >
                            <option value="goal">Goal</option>
                            <option value="assist">Assist</option>
                            <option value="yellow_card">Yellow card</option>
                            <option value="red_card">Red card</option>
                          </select>
                        </label>

                        <label>
                          Club

                          <ClubSelect
                            required
                            clubs={[selectedMatch.homeClub, selectedMatch.awayClub].filter(Boolean)}
                            value={eventForm.club}
                            placeholder="Select club"
                            onChange={id =>
                              setEventForm({
                                ...eventForm,
                                club: id,
                                player: ""
                              })
                            }
                          />
                        </label>

                        <label>
                          Player

                          <select
                            required
                            value={eventForm.player}
                            onChange={e =>
                              setEventForm({
                                ...eventForm,
                                player: e.target.value
                              })
                            }
                            disabled={!eventForm.club}
                          >
                            <option value="">Select player</option>

                            {availablePlayers.map(player => (
                              <option
                                key={player._id}
                                value={player._id}
                              >
                                {player.fullName}

                                {player.jerseyNumber != null
                                  ? ` (#${player.jerseyNumber})`
                                  : ""}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label>
                          Match minute

                          <input
                            required
                            type="number"
                            min="0"
                            max="130"
                            placeholder="e.g. 35"
                            value={eventForm.minute}
                            onChange={e =>
                              setEventForm({
                                ...eventForm,
                                minute: e.target.value
                              })
                            }
                          />
                        </label>

                        <label className="wide">
                          Notes

                          <input
                            value={eventForm.notes}
                            onChange={e =>
                              setEventForm({
                                ...eventForm,
                                notes: e.target.value
                              })
                            }
                            placeholder="Optional event details"
                          />
                        </label>

                        <div className="match-event-form-actions">
                          <button
                            className="admin-primary"
                            disabled={eventBusy}
                            type="submit"
                          >
                            <Save size={16} />

                            {eventBusy
                              ? "Saving..."
                              : editingEvent
                                ? "Save changes"
                                : "Record event"}
                          </button>

                          {editingEvent && (
                            <button
                              type="button"
                              className="match-cancel-edit"
                              onClick={() => {
                                setEditingEvent(null);
                                setEventForm(emptyEvent);
                              }}
                            >
                              Cancel editing
                            </button>
                          )}
                        </div>
                      </form>
                    </div>

                    {/* EVENT TIMELINE */}

                    <div className="match-event-timeline">
                      <div className="admin-section-heading">
                        <div>
                          <span className="admin-kicker">
                            MATCH RECORD
                          </span>

                          <h2>Match events</h2>
                        </div>

                        <span className="admin-count">
                          {selectedMatch.events?.length || 0} events
                        </span>
                      </div>

                      {!selectedMatch.events?.length ? (
                        <div className="admin-empty">
                          No events recorded for this match yet.
                        </div>
                      ) : (
                        [...selectedMatch.events]
                          .sort((a, b) => a.minute - b.minute)
                          .map(event => (
                            <div
                              className="match-event-row"
                              key={event._id}
                            >
                              <div className="match-event-minute">
                                {event.minute}'
                              </div>

                              <div className="match-event-symbol">
                                {event.type === "goal" && "⚽"}
                                {event.type === "assist" && "👟"}
                                {event.type === "yellow_card" && "🟨"}
                                {event.type === "red_card" && "🟥"}
                              </div>

                              <div className="match-event-info">
                                <strong>
                                  {event.player?.fullName ||
                                    "Unknown player"}
                                </strong>

                                <span>
                                  {event.type
                                    .replace("_", " ")
                                    .toUpperCase()}

                                  {" · "}

                                  <ClubBadge club={event.club} size={18} fallback="Unknown club" />
                                </span>

                                {event.notes && (
                                  <small>{event.notes}</small>
                                )}
                              </div>

                              <div className="match-event-actions">
                                <button
                                  title="Edit event"
                                  disabled={eventBusy}
                                  onClick={() => startEditEvent(event)}
                                >
                                  <Edit3 size={16} />
                                </button>

                                <button
                                  title="Delete event"
                                  disabled={eventBusy}
                                  onClick={() =>
                                    deleteMatchEvent(event._id)
                                  }
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </div>
                          ))
                      )}
                    </div>

                    {/* FOOTER */}

                    <div className="match-manager-footer">
                      <button onClick={closeMatchManager}>
                        Close match manager
                      </button>
                    </div>

                  </div>
                </div>
              )}
            </>
          )}

        </div>
      </main>
    </div>
  );
}
