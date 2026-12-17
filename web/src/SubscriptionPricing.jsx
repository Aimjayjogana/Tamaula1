import React, { useCallback, useEffect, useState } from "react";
import {
  BadgeDollarSign,
  Users,
  Wallet,
  Save,
  AlertCircle,
  Check,
  History,
  RefreshCw
} from "lucide-react";
import { api } from "./api";
import ClubBadge from "./ClubBadge";

/* =====================================================
   SUPER ADMIN: CLUB SUBSCRIPTION PRICING
   The price is stored in the database. Changing it here
   takes effect immediately - no code change, no redeploy.
===================================================== */

export function formatNaira(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) return "—";

  return `\u20A6${number.toLocaleString("en-NG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

export function periodLabel(months) {
  const m = Number(months);

  if (m === 12) return "year";
  if (m === 1) return "month";
  if (m % 12 === 0) return `${m / 12} years`;

  return `${m} months`;
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

export default function SubscriptionPricing() {
  const [data, setData] = useState(null);
  const [payments, setPayments] = useState([]);

  const [amount, setAmount] = useState("");
  const [months, setMonths] = useState("12");
  const [note, setNote] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [settings, paymentList] = await Promise.all([
        api("/admin/settings/subscription"),
        api("/admin/subscription-payments?limit=15")
      ]);

      setData(settings);
      setPayments(paymentList.payments || []);
      setAmount(String(settings.pricing.amount));
      setMonths(String(settings.pricing.durationMonths));
    } catch (e) {
      setError(e.message || "Unable to load subscription settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const limits = data?.pricing?.limits || { minAmount: 100, maxAmount: 1000000 };

  const parsedAmount = Number(amount);
  const parsedMonths = Number(months);

  function validate() {
    if (amount === "" || !Number.isFinite(parsedAmount)) {
      return "Enter a valid price in naira.";
    }

    if (parsedAmount < limits.minAmount || parsedAmount > limits.maxAmount) {
      return `The price must be between ${formatNaira(limits.minAmount)} and ${formatNaira(limits.maxAmount)}.`;
    }

    if (Math.abs(Math.round(parsedAmount * 100) / 100 - parsedAmount) > 1e-9) {
      return "Use at most 2 decimal places.";
    }

    if (!Number.isInteger(parsedMonths) || parsedMonths < 1 || parsedMonths > 36) {
      return "Duration must be a whole number of months from 1 to 36.";
    }

    if (
      data &&
      parsedAmount === data.pricing.amount &&
      parsedMonths === data.pricing.durationMonths
    ) {
      return "That is already the current price and duration.";
    }

    return "";
  }

  function review(e) {
    e.preventDefault();
    setMessage("");

    const problem = validate();

    if (problem) {
      setError(problem);
      setConfirming(false);
      return;
    }

    setError("");
    setConfirming(true);
  }

  async function save() {
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const result = await api("/admin/settings/subscription", {
        method: "PUT",
        body: JSON.stringify({
          amount: parsedAmount,
          durationMonths: parsedMonths,
          note
        })
      });

      setData(result);
      setAmount(String(result.pricing.amount));
      setMonths(String(result.pricing.durationMonths));
      setNote("");
      setConfirming(false);
      setMessage(result.message || "Subscription pricing updated.");

      const paymentList = await api("/admin/subscription-payments?limit=15");
      setPayments(paymentList.payments || []);
    } catch (e) {
      setError(e.message || "Unable to update the price.");
    } finally {
      setSaving(false);
    }
  }

  const current = data?.pricing;

  return (
    <>
      <style>{`
        .sub-card-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:16px; margin-bottom:22px; }
        .sub-price-banner { background:var(--ad-panel); border:1px solid var(--ad-border); border-radius:10px; padding:26px; margin-bottom:22px; display:flex; justify-content:space-between; align-items:center; gap:20px; flex-wrap:wrap; }
        .sub-price-banner .sub-price { font: 800 40px Manrope, sans-serif; color: var(--ad-green); line-height:1.1; }
        .sub-price-banner small { color:#adb2bd; display:block; margin-top:6px; font-size:12px; }
        .sub-confirm { grid-column:1 / -1; border:1px solid var(--ad-border); border-radius:8px; padding:18px; background:rgba(255,255,255,.03); display:grid; gap:14px; }
        .sub-confirm p { margin:0; color:#d5d9e1; font-size:13px; line-height:1.6; }
        .sub-confirm-actions { display:flex; gap:10px; flex-wrap:wrap; }
        .sub-ghost { background:transparent; color:#d5d9e1; border:1px solid var(--ad-border); border-radius:6px; padding:13px 18px; font-size:11px; font-weight:800; cursor:pointer; }
        .sub-hint { color:#8e94a1; font-size:11px; font-weight:500; line-height:1.5; }
        .sub-section { margin-top:28px; }
        @media (max-width: 800px) { .sub-card-grid { grid-template-columns:1fr; } }
      `}</style>

      <div className="admin-section-heading">
        <div>
          <span className="admin-kicker">PLATFORM SETTINGS</span>
          <h2>Club subscription pricing</h2>
          <p>
            Set what clubs pay to access TAMAULA. Changes apply immediately to
            new payments and renewals — no code changes needed.
          </p>
        </div>

        <button
          type="button"
          className="admin-refresh"
          onClick={load}
          disabled={loading}
        >
          <RefreshCw size={16} className={loading ? "spin" : ""} />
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

      {loading && !data ? (
        <div className="admin-empty">Loading subscription settings...</div>
      ) : (
        data && (
          <>
            <div className="sub-price-banner">
              <div>
                <span className="admin-kicker">CURRENT PRICE</span>
                <div className="sub-price">
                  {formatNaira(current.amount)}
                  <span style={{ fontSize: 16, color: "#adb2bd", fontWeight: 600 }}>
                    {" "}
                    / {periodLabel(current.durationMonths)}
                  </span>
                </div>
                <small>Last updated {formatDate(current.updatedAt)}</small>
              </div>
            </div>

            <div className="sub-card-grid">
              <article className="admin-stat">
                <div className="admin-stat-icon">
                  <Users size={21} />
                </div>
                <span>ACTIVE SUBSCRIBERS</span>
                <strong>{data.stats.activeSubscribers}</strong>
              </article>

              <article className="admin-stat">
                <div className="admin-stat-icon">
                  <BadgeDollarSign size={21} />
                </div>
                <span>SUCCESSFUL PAYMENTS</span>
                <strong>{data.stats.successfulPayments}</strong>
              </article>

              <article className="admin-stat">
                <div className="admin-stat-icon">
                  <Wallet size={21} />
                </div>
                <span>TOTAL COLLECTED</span>
                <strong>{formatNaira(data.stats.totalCollected)}</strong>
              </article>
            </div>

            <div className="admin-form-card">
              <h3>
                <Save size={19} /> Change subscription price
              </h3>

              <form className="admin-form" onSubmit={review}>
                <label>
                  Price (₦)
                  <input
                    type="number"
                    inputMode="decimal"
                    min={limits.minAmount}
                    max={limits.maxAmount}
                    step="0.01"
                    required
                    value={amount}
                    onChange={e => {
                      setAmount(e.target.value);
                      setConfirming(false);
                    }}
                  />
                  <span className="sub-hint">
                    Allowed range: {formatNaira(limits.minAmount)} –{" "}
                    {formatNaira(limits.maxAmount)}
                  </span>
                </label>

                <label>
                  Subscription period (months)
                  <input
                    type="number"
                    min="1"
                    max="36"
                    step="1"
                    required
                    value={months}
                    onChange={e => {
                      setMonths(e.target.value);
                      setConfirming(false);
                    }}
                  />
                  <span className="sub-hint">
                    12 = yearly. How long one payment keeps a club active.
                  </span>
                </label>

                <label className="wide">
                  Reason for change (optional)
                  <input
                    maxLength={300}
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    placeholder="e.g. New season pricing"
                  />
                </label>

                {!confirming && (
                  <button className="admin-primary" type="submit">
                    Review change
                  </button>
                )}

                {confirming && (
                  <div className="sub-confirm">
                    <p>
                      You are changing the price from{" "}
                      <strong>
                        {formatNaira(current.amount)} / {periodLabel(current.durationMonths)}
                      </strong>{" "}
                      to{" "}
                      <strong>
                        {formatNaira(parsedAmount)} / {periodLabel(parsedMonths)}
                      </strong>
                      . Every club that pays or renews from now on will be
                      charged the new price. Payments already started keep the
                      price they began with.
                    </p>

                    <div className="sub-confirm-actions">
                      <button
                        type="button"
                        className="admin-primary"
                        onClick={save}
                        disabled={saving}
                      >
                        {saving ? "Saving..." : "Confirm and apply"}
                      </button>

                      <button
                        type="button"
                        className="sub-ghost"
                        onClick={() => setConfirming(false)}
                        disabled={saving}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </div>

            <div className="sub-section">
              <div className="admin-section-heading">
                <div>
                  <h2>
                    <History size={18} style={{ verticalAlign: "-3px" }} /> Price history
                  </h2>
                </div>
              </div>

              {data.history.length ? (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Changed by</th>
                        <th>From</th>
                        <th>To</th>
                        <th>Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.history.map((entry, index) => (
                        <tr key={`${entry.changedAt}-${index}`}>
                          <td>{formatDate(entry.changedAt)}</td>
                          <td>{entry.changedByName || "—"}</td>
                          <td>
                            {formatNaira(entry.previousAmount)} /{" "}
                            {periodLabel(entry.previousDurationMonths)}
                          </td>
                          <td>
                            {formatNaira(entry.newAmount)} /{" "}
                            {periodLabel(entry.newDurationMonths)}
                          </td>
                          <td>{entry.note || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="admin-empty">No price changes yet.</div>
              )}
            </div>

            <div className="sub-section">
              <div className="admin-section-heading">
                <div>
                  <h2>Recent subscription payments</h2>
                </div>
              </div>

              {payments.length ? (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Club</th>
                        <th>Amount</th>
                        <th>Method</th>
                        <th>Status</th>
                        <th>Paid</th>
                        <th>Expires</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map(payment => (
                        <tr key={payment.id}>
                          <td>
                            <ClubBadge club={payment.club} size={26} fallback="—" />
                            {payment.club?.lga ? <small style={{ opacity: 0.6 }}> ({payment.club.lga})</small> : null}
                          </td>
                          <td>{payment.amount > 0 ? formatNaira(payment.amount) : "Free"}</td>
                          <td>
                            {payment.provider === "manual"
                              ? `Recorded: ${String(payment.method || "manual").replace("_", " ")}`
                              : "Paystack"}
                            {payment.recordedByName ? (
                              <small style={{ display: "block", opacity: 0.6 }}>by {payment.recordedByName}</small>
                            ) : null}
                          </td>
                          <td>
                            <span
                              className={`admin-status ${
                                payment.status === "success"
                                  ? "approved"
                                  : payment.status === "failed" || payment.status === "reversed"
                                    ? "rejected"
                                    : "pending"
                              }`}
                            >
                              {payment.status}
                            </span>
                          </td>
                          <td>{formatDate(payment.paidAt)}</td>
                          <td>{formatDate(payment.subscriptionExpiryDate)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="admin-empty">No subscription payments yet.</div>
              )}
            </div>
          </>
        )
      )}
    </>
  );
}
