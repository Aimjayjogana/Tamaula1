
import { useCallback, useEffect, useState } from "react";
import {
  LayoutDashboard,
  Users,
  Shield,
  Trophy,
  CalendarDays,
  UserCheck,
  RefreshCw,
  Plus,
  LogOut,
  Menu,
  X,
  AlertCircle,
  CheckCircle,
  MapPin,
  Clock,
  Flag,
} from "lucide-react";
import { api } from "./api";

const initialForms = {
  competition: {
    name: "",
    description: "",
    season: "",
    startDate: "",
    endDate: "",
    registrationDeadline: "",
    registrationFee: 0,
  },
  match: {
    competition: "",
    homeClub: "",
    awayClub: "",
    kickoff: "",
    venue: "",
    round: "",
  },
  callUp: {
    player: "",
    squadName: "",
    category: "Senior",
    startDate: "",
    endDate: "",
    notes: "",
  },
};

const styles = `
.lga-dashboard {
  min-height: 100vh;
  background: #f4f7fb;
  color: #172033;
  font-family: Inter, Arial, sans-serif;
}
.lga-layout { display: flex; min-height: 100vh; }
.lga-sidebar {
  width: 250px; flex-shrink: 0; background: #101d35;
  color: white; padding: 25px 16px; display: flex;
  flex-direction: column; gap: 24px;
}
.lga-brand { font-size: 21px; font-weight: 800; padding: 0 12px; }
.lga-brand span { color: #38bdf8; }
.lga-sidebar small { color: #9aabc5; padding: 0 12px; }
.lga-nav { display: grid; gap: 7px; }
.lga-nav button {
  width: 100%; display: flex; align-items: center; gap: 12px;
  padding: 12px; color: #cbd5e1; border: 0; border-radius: 9px;
  background: transparent; text-align: left; cursor: pointer;
}
.lga-nav button.active, .lga-nav button:hover {
  background: #203656; color: white;
}
.lga-main { flex: 1; min-width: 0; }
.lga-topbar {
  height: 75px; background: white; border-bottom: 1px solid #e5eaf1;
  display: flex; align-items: center; justify-content: space-between;
  padding: 0 30px; gap: 15px;
}
.lga-topbar h2 { margin: 0; font-size: 19px; }
.lga-content { padding: 30px; max-width: 1500px; margin: auto; }
.lga-heading { margin-bottom: 24px; }
.lga-heading h1 { margin: 0 0 7px; font-size: 25px; }
.lga-muted { color: #718096; font-size: 13px; }
.lga-grid {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 17px; margin-bottom: 25px;
}
.lga-card, .lga-panel {
  background: white; border: 1px solid #e7edf4; border-radius: 13px;
  padding: 20px; box-shadow: 0 3px 12px rgba(20,40,70,.035);
}
.lga-stat { display: flex; justify-content: space-between; gap: 12px; }
.lga-stat-icon {
  width: 42px; height: 42px; border-radius: 11px;
  background: #e8f5ff; color: #0878bd; display: grid; place-items: center;
}
.lga-stat strong { display: block; font-size: 27px; margin-top: 13px; }
.lga-stat span { color: #718096; font-size: 13px; }
.lga-panel { margin-bottom: 22px; }
.lga-panel h3 { margin: 0 0 17px; font-size: 16px; }
.lga-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 20px; }
.lga-btn {
  border: 0; border-radius: 8px; padding: 10px 14px; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center;
  gap: 8px; font-weight: 600; font-size: 13px;
}
.lga-primary { background: #0878bd; color: white; }
.lga-primary:hover { background: #05649f; }
.lga-secondary { background: #edf2f7; color: #334155; }
.lga-danger { background: #fee2e2; color: #b91c1c; }
.lga-btn:disabled { opacity: .6; cursor: not-allowed; }
.lga-table-wrap { overflow-x: auto; }
.lga-table { width: 100%; border-collapse: collapse; min-width: 650px; }
.lga-table th, .lga-table td {
  padding: 13px 12px; text-align: left; border-bottom: 1px solid #edf1f5;
  font-size: 13px; white-space: nowrap;
}
.lga-table th { color: #718096; font-weight: 600; background: #f8fafc; }
.lga-status {
  display: inline-block; border-radius: 30px; padding: 5px 9px;
  background: #e0f2fe; color: #0369a1; font-size: 11px;
}
.lga-form {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.lga-field { display: grid; gap: 7px; }
.lga-field.full { grid-column: 1 / -1; }
.lga-field label { font-size: 12px; font-weight: 600; color: #475569; }
.lga-field input, .lga-field select, .lga-field textarea {
  width: 100%; box-sizing: border-box; padding: 11px 12px;
  border: 1px solid #dce3ec; border-radius: 8px; outline: none;
  background: white; color: #172033; font: inherit; font-size: 13px;
}
.lga-field input:focus, .lga-field select:focus, .lga-field textarea:focus {
  border-color: #0878bd;
}
.lga-field textarea { min-height: 85px; resize: vertical; }
.lga-alert {
  padding: 12px 14px; border-radius: 8px; margin-bottom: 18px;
  font-size: 13px; display: flex; align-items: center; gap: 9px;
}
.lga-error { background: #fef2f2; color: #b91c1c; }
.lga-success { background: #ecfdf5; color: #047857; }
.lga-empty { text-align: center; padding: 35px 15px; color: #718096; }
.lga-mobile-menu { display: none; }
.lga-loading { padding: 30px; text-align: center; color: #718096; }
@media(max-width: 1050px) {
  .lga-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media(max-width: 700px) {
  .lga-sidebar {
    position: fixed; z-index: 20; top: 0; bottom: 0; left: 0;
    transform: translateX(-100%); transition: transform .2s;
  }
  .lga-sidebar.open { transform: translateX(0); }
  .lga-mobile-menu { display: inline-flex; }
  .lga-topbar { padding: 0 15px; }
  .lga-content { padding: 20px 14px; }
  .lga-grid { gap: 10px; }
  .lga-card { padding: 14px; }
  .lga-stat strong { font-size: 23px; }
  .lga-form { grid-template-columns: 1fr; }
  .lga-field.full { grid-column: auto; }
}
`;

const navItems = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "clubs", label: "Clubs", icon: Shield },
  { id: "players", label: "Players", icon: Users },
  { id: "competitions", label: "Competitions", icon: Trophy },
  { id: "matches", label: "Matches", icon: CalendarDays },
  { id: "callups", label: "Player Call-ups", icon: UserCheck },
];

function getArray(data, key) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  return [];
}

function displayDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

function getId(value) {
  if (!value) return "";
  return typeof value === "object" ? value._id || value.id || "" : value;
}

export default function LgaAdminDashboard() {
  const [section, setSection] = useState("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [summary, setSummary] = useState({});
  const [clubs, setClubs] = useState([]);
  const [players, setPlayers] = useState([]);
  const [competitions, setCompetitions] = useState([]);
  const [matches, setMatches] = useState([]);
  const [callUps, setCallUps] = useState([]);
  const [forms, setForms] = useState(initialForms);
  const [showForm, setShowForm] = useState("");

  const user = (() => {
    try {
      return JSON.parse(localStorage.getItem("tamaula_user") || "{}");
    } catch {
      return {};
    }
  })();

  const lgaName = user.lga || "Your assigned LGA";

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const results = await Promise.all([
        api("/lga-admin/summary"),
        api("/lga-admin/clubs"),
        api("/lga-admin/players"),
        api("/lga-admin/competitions"),
        api("/lga-admin/matches"),
        api("/lga-admin/call-ups"),
      ]);

      setSummary(results[0] || {});
      setClubs(getArray(results[1], "clubs"));
      setPlayers(getArray(results[2], "players"));
      setCompetitions(getArray(results[3], "competitions"));
      setMatches(getArray(results[4], "matches"));
      setCallUps(getArray(results[5], "callUps"));
    } catch (err) {
      setError(err.message || "Unable to load your LGA dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const updateForm = (formName, field, value) => {
    setForms((previous) => ({
      ...previous,
      [formName]: { ...previous[formName], [field]: value },
    }));
  };

  const submitForm = async (event, formName, endpoint) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await api(endpoint, {
        method: "POST",
        body: JSON.stringify(forms[formName]),
      });

      setSuccess("Your request was saved successfully.");
      setForms((previous) => ({
        ...previous,
        [formName]: initialForms[formName],
      }));
      setShowForm("");
      await loadDashboard();
    } catch (err) {
      setError(err.message || "The operation could not be completed.");
    } finally {
      setSaving(false);
    }
  };

  const releaseCallUp = async (id) => {
    if (!window.confirm("Release this player from the active call-up?")) return;

    setError("");
    setSuccess("");

    try {
      await api(`/lga-admin/call-ups/${id}/release`, {
        method: "PATCH",
        body: JSON.stringify({ notes: "Released by LGA Admin" }),
      });
      setSuccess("Player call-up released.");
      await loadDashboard();
    } catch (err) {
      setError(err.message || "Unable to release this player.");
    }
  };

  const stats = [
    { label: "Total Clubs", value: summary.totalClubs ?? clubs.length, icon: Shield },
    { label: "Approved Clubs", value: summary.approvedClubs ?? 0, icon: CheckCircle },
    { label: "Total Players", value: summary.totalPlayers ?? players.length, icon: Users },
    { label: "Competitions", value: summary.totalCompetitions ?? competitions.length, icon: Trophy },
    { label: "Active Competitions", value: summary.activeCompetitions ?? 0, icon: Flag },
    { label: "Total Matches", value: summary.totalMatches ?? matches.length, icon: CalendarDays },
    { label: "Active Call-ups", value: summary.activeCallUps ?? callUps.filter((c) => c.status === "active").length, icon: UserCheck },
    { label: "Pending Clubs", value: summary.pendingClubs ?? 0, icon: Clock },
  ];

  const title = navItems.find((item) => item.id === section)?.label || "Overview";

  const renderTable = (headers, rows, emptyText) => (
    <div className="lga-table-wrap">
      {rows.length ? (
        <table className="lga-table">
          <thead>
            <tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr>
          </thead>
          <tbody>{rows}</tbody>
        </table>
      ) : <div className="lga-empty">{emptyText}</div>}
    </div>
  );

  const renderClubs = () => (
    <div className="lga-panel">
      <h3>Clubs in {lgaName}</h3>
      <p className="lga-muted">Club approval and rejection are managed by the Super Admin.</p>
      {renderTable(
        ["Club", "LGA", "Contact", "Status"],
        clubs.map((club) => (
          <tr key={club._id}>
            <td>{club.name || "—"}</td>
            <td>{club.lga || lgaName}</td>
            <td>{club.contactEmail || club.contactPhone || "—"}</td>
            <td><span className="lga-status">{club.status || "Unknown"}</span></td>
          </tr>
        )),
        "No clubs found in your LGA."
      )}
    </div>
  );

  const renderPlayers = () => (
    <div className="lga-panel">
      <h3>Players in {lgaName}</h3>
      {renderTable(
        ["Player", "Club", "Position", "Status"],
        players.map((player) => (
          <tr key={player._id}>
            <td>{player.name || player.fullName || "—"}</td>
            <td>{player.club?.name || player.clubName || "—"}</td>
            <td>{player.position || "—"}</td>
            <td><span className="lga-status">{player.status || "Registered"}</span></td>
          </tr>
        )),
        "No players found in your LGA."
      )}
    </div>
  );

  const renderCompetitions = () => (
    <>
      <div className="lga-actions">
        <button className="lga-btn lga-primary" onClick={() => setShowForm(showForm === "competition" ? "" : "competition")}>
          <Plus size={16} /> Create LGA Competition
        </button>
      </div>

      {showForm === "competition" && (
        <div className="lga-panel">
          <h3>Create a Competition</h3>
          <form className="lga-form" onSubmit={(e) => submitForm(e, "competition", "/lga-admin/competitions")}>
            <div className="lga-field">
              <label>Competition name *</label>
              <input required value={forms.competition.name} onChange={(e) => updateForm("competition", "name", e.target.value)} />
            </div>
            <div className="lga-field">
              <label>Season</label>
              <input value={forms.competition.season} onChange={(e) => updateForm("competition", "season", e.target.value)} placeholder="2026/2027" />
            </div>
            <div className="lga-field">
              <label>Start date *</label>
              <input type="date" required value={forms.competition.startDate} onChange={(e) => updateForm("competition", "startDate", e.target.value)} />
            </div>
            <div className="lga-field">
              <label>End date *</label>
              <input type="date" required value={forms.competition.endDate} onChange={(e) => updateForm("competition", "endDate", e.target.value)} />
            </div>
            <div className="lga-field">
              <label>Registration deadline</label>
              <input type="date" value={forms.competition.registrationDeadline} onChange={(e) => updateForm("competition", "registrationDeadline", e.target.value)} />
            </div>
            <div className="lga-field">
              <label>Registration fee (₦)</label>
              <input type="number" min="0" value={forms.competition.registrationFee} onChange={(e) => updateForm("competition", "registrationFee", Number(e.target.value))} />
            </div>
            <div className="lga-field full">
              <label>Description</label>
              <textarea value={forms.competition.description} onChange={(e) => updateForm("competition", "description", e.target.value)} />
            </div>
            <div className="lga-field full">
              <button className="lga-btn lga-primary" disabled={saving}><Plus size={16} /> {saving ? "Saving..." : "Create Competition"}</button>
            </div>
          </form>
        </div>
      )}

      <div className="lga-panel">
        <h3>LGA Competitions</h3>
        {renderTable(
          ["Competition", "Season", "Start", "End", "Status", "Fee"],
          competitions.map((competition) => (
            <tr key={competition._id}>
              <td>{competition.name}</td>
              <td>{competition.season || "—"}</td>
              <td>{displayDate(competition.startDate)}</td>
              <td>{displayDate(competition.endDate)}</td>
              <td><span className="lga-status">{competition.status || "Draft"}</span></td>
              <td>₦{Number(competition.registrationFee || 0).toLocaleString()}</td>
            </tr>
          )),
          "No competitions created yet."
        )}
      </div>
    </>
  );

  const renderMatches = () => (
    <>
      <div className="lga-actions">
        <button className="lga-btn lga-primary" onClick={() => setShowForm(showForm === "match" ? "" : "match")}>
          <Plus size={16} /> Schedule Match
        </button>
      </div>

      {showForm === "match" && (
        <div className="lga-panel">
          <h3>Schedule a Match</h3>
          <form className="lga-form" onSubmit={(e) => submitForm(e, "match", "/lga-admin/matches")}>
            <div className="lga-field full">
              <label>Competition *</label>
              <select required value={forms.match.competition} onChange={(e) => updateForm("match", "competition", e.target.value)}>
                <option value="">Select competition</option>
                {competitions.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
              </select>
            </div>
            <div className="lga-field">
              <label>Home club *</label>
              <select required value={forms.match.homeClub} onChange={(e) => updateForm("match", "homeClub", e.target.value)}>
                <option value="">Select home club</option>
                {clubs.filter((c) => c.status === "approved").map((club) => <option key={club._id} value={club._id}>{club.name}</option>)}
              </select>
            </div>
            <div className="lga-field">
              <label>Away club *</label>
              <select required value={forms.match.awayClub} onChange={(e) => updateForm("match", "awayClub", e.target.value)}>
                <option value="">Select away club</option>
                {clubs.filter((c) => c.status === "approved").map((club) => <option key={club._id} value={club._id}>{club.name}</option>)}
              </select>
            </div>
            <div className="lga-field">
              <label>Kickoff *</label>
              <input type="datetime-local" required value={forms.match.kickoff} onChange={(e) => updateForm("match", "kickoff", e.target.value)} />
            </div>
            <div className="lga-field">
              <label>Venue *</label>
              <input required value={forms.match.venue} onChange={(e) => updateForm("match", "venue", e.target.value)} />
            </div>
            <div className="lga-field full">
              <label>Round</label>
              <input value={forms.match.round} onChange={(e) => updateForm("match", "round", e.target.value)} placeholder="e.g. Matchday 1" />
            </div>
            <div className="lga-field full">
              <button className="lga-btn lga-primary" disabled={saving}>{saving ? "Saving..." : "Schedule Match"}</button>
            </div>
          </form>
        </div>
      )}

      <div className="lga-panel">
        <h3>Scheduled Matches</h3>
        {renderTable(
          ["Competition", "Home", "Away", "Kickoff", "Venue", "Status"],
          matches.map((match) => (
            <tr key={match._id}>
              <td>{match.competition?.name || "—"}</td>
              <td>{match.homeClub?.name || "—"}</td>
              <td>{match.awayClub?.name || "—"}</td>
              <td>{displayDate(match.kickoff)}</td>
              <td>{match.venue || "—"}</td>
              <td><span className="lga-status">{match.status || "Scheduled"}</span></td>
            </tr>
          )),
          "No matches scheduled yet."
        )}
      </div>
    </>
  );

  const renderCallUps = () => (
    <>
      <div className="lga-actions">
        <button className="lga-btn lga-primary" onClick={() => setShowForm(showForm === "callUp" ? "" : "callUp")}>
          <Plus size={16} /> Create Player Call-up
        </button>
      </div>

      {showForm === "callUp" && (
        <div className="lga-panel">
          <h3>Select a Player</h3>
          <form className="lga-form" onSubmit={(e) => submitForm(e, "callUp", "/lga-admin/call-ups")}>
            <div className="lga-field full">
              <label>Player *</label>
              <select required value={forms.callUp.player} onChange={(e) => updateForm("callUp", "player", e.target.value)}>
                <option value="">Select player</option>
                {players.map((player) => (
                  <option key={player._id} value={player._id}>
                    {player.name || player.fullName} — {player.club?.name || player.clubName || "Club"}
                  </option>
                ))}
              </select>
            </div>
            <div className="lga-field">
              <label>Squad name *</label>
              <input required value={forms.callUp.squadName} onChange={(e) => updateForm("callUp", "squadName", e.target.value)} placeholder="e.g. Kano State Select" />
            </div>
            <div className="lga-field">
              <label>Category</label>
              <select value={forms.callUp.category} onChange={(e) => updateForm("callUp", "category", e.target.value)}>
                <option>Senior</option>
                <option>U-17</option>
                <option>U-20</option>
                <option>U-23</option>
                <option>Other</option>
              </select>
            </div>
            <div className="lga-field">
              <label>Start date</label>
              <input type="date" value={forms.callUp.startDate} onChange={(e) => updateForm("callUp", "startDate", e.target.value)} />
            </div>
            <div className="lga-field">
              <label>End date</label>
              <input type="date" value={forms.callUp.endDate} onChange={(e) => updateForm("callUp", "endDate", e.target.value)} />
            </div>
            <div className="lga-field full">
              <label>Notes</label>
              <textarea value={forms.callUp.notes} onChange={(e) => updateForm("callUp", "notes", e.target.value)} />
            </div>
            <div className="lga-field full">
              <button className="lga-btn lga-primary" disabled={saving}>{saving ? "Saving..." : "Create Call-up"}</button>
            </div>
          </form>
        </div>
      )}

      <div className="lga-panel">
        <h3>Player Call-ups</h3>
        {renderTable(
          ["Player", "Club", "Squad", "Category", "Start", "End", "Status", "Action"],
          callUps.map((callUp) => (
            <tr key={callUp._id}>
              <td>{callUp.player?.name || callUp.player?.fullName || "—"}</td>
              <td>{callUp.originalClub?.name || callUp.player?.club?.name || "—"}</td>
              <td>{callUp.squadName || "—"}</td>
              <td>{callUp.category || "Senior"}</td>
              <td>{displayDate(callUp.startDate)}</td>
              <td>{displayDate(callUp.endDate)}</td>
              <td><span className="lga-status">{callUp.status || "Active"}</span></td>
              <td>
                {callUp.status === "active" && (
                  <button className="lga-btn lga-danger" onClick={() => releaseCallUp(callUp._id)}>Release</button>
                )}
              </td>
            </tr>
          )),
          "No player call-ups found."
        )}
      </div>
    </>
  );

  return (
    <div className="lga-dashboard">
      <style>{styles}</style>
      <div className="lga-layout">
        <aside className={`lga-sidebar ${menuOpen ? "open" : ""}`}>
          <div>
            <div className="lga-brand">TAMAULA<span>.</span></div>
            <small>LGA ADMIN PORTAL</small>
          </div>

          <div className="lga-nav">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className={section === id ? "active" : ""}
                onClick={() => {
                  setSection(id);
                  setShowForm("");
                  setMenuOpen(false);
                }}
              >
                <Icon size={18} /> {label}
              </button>
            ))}
          </div>

          <div style={{ marginTop: "auto", padding: "0 12px" }}>
            <small><MapPin size={13} style={{ verticalAlign: "middle" }} /> {lgaName}</small>
          </div>
        </aside>

        <main className="lga-main">
          <header className="lga-topbar">
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <button className="lga-btn lga-secondary lga-mobile-menu" onClick={() => setMenuOpen(!menuOpen)}>
                {menuOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
              <h2>{title}</h2>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span className="lga-muted">{user.name || "LGA Administrator"}</span>
              <button className="lga-btn lga-secondary" onClick={loadDashboard} title="Refresh">
                <RefreshCw size={16} />
              </button>
            </div>
          </header>

          <div className="lga-content">
            <div className="lga-heading">
              <h1>{title}</h1>
              <div className="lga-muted">Manage football activities in {lgaName}.</div>
            </div>

            {error && <div className="lga-alert lga-error"><AlertCircle size={17} /> {error}</div>}
            {success && <div className="lga-alert lga-success"><CheckCircle size={17} /> {success}</div>}

            {loading ? (
              <div className="lga-loading">Loading your LGA dashboard...</div>
            ) : (
              <>
                {section === "overview" && (
                  <>
                    <div className="lga-grid">
                      {stats.map(({ label, value, icon: Icon }) => (
                        <div className="lga-card" key={label}>
                          <div className="lga-stat">
                            <div>
                              <span>{label}</span>
                              <strong>{Number(value || 0).toLocaleString()}</strong>
                            </div>
                            <div className="lga-stat-icon"><Icon size={21} /></div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="lga-panel">
                      <h3>Welcome to your LGA Dashboard</h3>
                      <p className="lga-muted">
                        You are managing football activities for <strong>{lgaName}</strong>.
                        You can view clubs and players, organize LGA competitions,
                        schedule matches, and select players for call-ups.
                      </p>
                      <div className="lga-actions" style={{ marginTop: 18 }}>
                        <button className="lga-btn lga-primary" onClick={() => setSection("competitions")}>Manage Competitions</button>
                        <button className="lga-btn lga-secondary" onClick={() => setSection("matches")}>Schedule Matches</button>
                        <button className="lga-btn lga-secondary" onClick={() => setSection("callups")}>Player Call-ups</button>
                      </div>
                    </div>

                    <div className="lga-panel">
                      <h3>Recent Competitions</h3>
                      {renderTable(
                        ["Competition", "Season", "Start date", "Status"],
                        competitions.slice(0, 5).map((item) => (
                          <tr key={item._id}>
                            <td>{item.name}</td>
                            <td>{item.season || "—"}</td>
                            <td>{displayDate(item.startDate)}</td>
                            <td><span className="lga-status">{item.status || "Draft"}</span></td>
                          </tr>
                        )),
                        "No competitions available yet."
                      )}
                    </div>
                  </>
                )}

                {section === "clubs" && renderClubs()}
                {section === "players" && renderPlayers()}
                {section === "competitions" && renderCompetitions()}
                {section === "matches" && renderMatches()}
                {section === "callups" && renderCallUps()}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
