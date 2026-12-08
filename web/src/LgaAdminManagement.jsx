
import React, { useCallback, useEffect, useState } from "react";
import { api } from "./api";

const KANO_LGAS = [
  "Ajingi",
  "Albasu",
  "Bagwai",
  "Bebeji",
  "Bichi",
  "Bunkure",
  "Dala",
  "Dambatta",
  "Dawakin Kudu",
  "Dawakin Tofa",
  "Doguwa",
  "Fagge",
  "Gabasawa",
  "Garko",
  "Garun Mallam",
  "Gaya",
  "Gezawa",
  "Gwale",
  "Gwarzo",
  "Kabo",
  "Kano Municipal",
  "Karaye",
  "Kibiya",
  "Kiru",
  "Kumbotso",
  "Kunchi",
  "Kura",
  "Madobi",
  "Makoda",
  "Minjibir",
  "Nasarawa",
  "Rano",
  "Rimin Gado",
  "Rogo",
  "Shanono",
  "Sumaila",
  "Takai",
  "Tarauni",
  "Tofa",
  "Tsanyawa",
  "Tudun Wada",
  "Ungogo",
  "Warawa",
  "Wudil"
];

const initialForm = {
  name: "",
  email: "",
  password: "",
  lga: "Gezawa"
};

export default function LgaAdminManagement() {
  const [admins, setAdmins] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await api("/admin/lga-admins");
      setAdmins(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load LGA administrators.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmins();
  }, [loadAdmins]);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setMessage("");

    if (form.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    setSubmitting(true);

    try {
      const result = await api("/admin/lga-admins", {
        method: "POST",
        body: JSON.stringify(form)
      });

      setMessage(result.message || "LGA Admin created successfully.");
      setForm(initialForm);

      await loadAdmins();
    } catch (err) {
      setError(err.message || "Unable to create LGA Admin account.");
    } finally {
      setSubmitting(false);
    }
  }

  const styles = {
    page: {
      width: "100%",
      color: "#172033"
    },
    heading: {
      marginBottom: 6,
      fontSize: 24,
      fontWeight: 800
    },
    description: {
      color: "#64748b",
      marginBottom: 24,
      fontSize: 14
    },
    card: {
      background: "#fff",
      border: "1px solid #e2e8f0",
      borderRadius: 14,
      padding: 22,
      marginBottom: 24,
      boxShadow: "0 2px 8px rgba(15,23,42,0.04)"
    },
    formGrid: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
      gap: 16
    },
    label: {
      display: "block",
      fontSize: 13,
      fontWeight: 700,
      marginBottom: 7,
      color: "#334155"
    },
    input: {
      width: "100%",
      boxSizing: "border-box",
      padding: "12px 13px",
      border: "1px solid #cbd5e1",
      borderRadius: 8,
      fontSize: 14,
      outline: "none",
      background: "#fff"
    },
    button: {
      border: 0,
      borderRadius: 8,
      padding: "12px 18px",
      background: "#0f766e",
      color: "#fff",
      fontWeight: 700,
      cursor: "pointer",
      marginTop: 18
    },
    tableWrap: {
      width: "100%",
      overflowX: "auto"
    },
    table: {
      width: "100%",
      borderCollapse: "collapse",
      minWidth: 620
    },
    th: {
      textAlign: "left",
      padding: "13px 12px",
      background: "#f8fafc",
      color: "#64748b",
      fontSize: 12,
      borderBottom: "1px solid #e2e8f0"
    },
    td: {
      padding: "14px 12px",
      borderBottom: "1px solid #f1f5f9",
      fontSize: 14
    },
    badge: {
      display: "inline-block",
      background: "#dcfce7",
      color: "#166534",
      borderRadius: 20,
      padding: "5px 10px",
      fontSize: 11,
      fontWeight: 700
    },
    alert: {
      padding: 12,
      borderRadius: 8,
      marginBottom: 16,
      fontSize: 13
    }
  };

  return (
    <div style={styles.page}>
      <h2 style={styles.heading}>LGA Administrators</h2>

      <p style={styles.description}>
        Create and manage Local Government Area administrators across Kano State.
      </p>

      <section style={styles.card}>
        <h3 style={{ marginTop: 0, marginBottom: 8 }}>
          Create LGA Administrator
        </h3>

        <p style={{ color: "#64748b", fontSize: 13, marginBottom: 22 }}>
          Each administrator will have access to their assigned LGA only.
        </p>

        {error && (
          <div
            style={{
              ...styles.alert,
              background: "#fef2f2",
              color: "#b91c1c"
            }}
          >
            {error}
          </div>
        )}

        {message && (
          <div
            style={{
              ...styles.alert,
              background: "#f0fdf4",
              color: "#166534"
            }}
          >
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div style={styles.formGrid}>
            <div>
              <label style={styles.label}>Full name</label>
              <input
                style={styles.input}
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="Enter administrator's name"
                required
              />
            </div>

            <div>
              <label style={styles.label}>Email address</label>
              <input
                style={styles.input}
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                placeholder="admin@example.com"
                required
              />
            </div>

            <div>
              <label style={styles.label}>Password</label>
              <input
                style={styles.input}
                type="password"
                name="password"
                value={form.password}
                onChange={handleChange}
                placeholder="Minimum 8 characters"
                minLength={8}
                autoComplete="new-password"
                required
              />
            </div>

            <div>
              <label style={styles.label}>Assigned LGA</label>
              <select
                style={styles.input}
                name="lga"
                value={form.lga}
                onChange={handleChange}
                required
              >
                {KANO_LGAS.map((lga) => (
                  <option key={lga} value={lga}>
                    {lga}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            style={{
              ...styles.button,
              opacity: submitting ? 0.7 : 1
            }}
            disabled={submitting}
          >
            {submitting ? "Creating account..." : "Create LGA Admin"}
          </button>
        </form>
      </section>

      <section style={styles.card}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 18
          }}
        >
          <div>
            <h3 style={{ margin: 0 }}>Registered LGA Administrators</h3>
            <p style={{ color: "#64748b", fontSize: 13, marginBottom: 0 }}>
              {admins.length} administrator{admins.length === 1 ? "" : "s"} registered
            </p>
          </div>

          <button
            type="button"
            onClick={loadAdmins}
            style={{
              ...styles.button,
              marginTop: 0,
              background: "#334155"
            }}
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p style={{ color: "#64748b" }}>Loading administrators...</p>
        ) : admins.length === 0 ? (
          <p style={{ color: "#64748b" }}>
            No LGA administrators have been created yet.
          </p>
        ) : (
          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Administrator</th>
                  <th style={styles.th}>Email</th>
                  <th style={styles.th}>Assigned LGA</th>
                  <th style={styles.th}>Status</th>
                  <th style={styles.th}>Date created</th>
                </tr>
              </thead>

              <tbody>
                {admins.map((admin) => (
                  <tr key={admin._id}>
                    <td style={styles.td}>
                      <strong>{admin.name}</strong>
                    </td>

                    <td style={styles.td}>{admin.email}</td>

                    <td style={styles.td}>{admin.lga}</td>

                    <td style={styles.td}>
                      <span style={styles.badge}>
                        {admin.status || "approved"}
                      </span>
                    </td>

                    <td style={styles.td}>
                      {admin.createdAt
                        ? new Date(admin.createdAt).toLocaleDateString()
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
