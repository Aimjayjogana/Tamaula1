import React, { useCallback, useEffect, useState } from 'react';
import { CreditCard, AlertCircle, LogOut, RefreshCw } from 'lucide-react';
import { api, goToPayment } from './api';
import { formatNaira, periodLabel } from './SubscriptionPricing';

/* =====================================================
   CLUB SUBSCRIPTION GATE
   Shown when the server says a club must pay (or renew)
   before using its dashboard. The amount always comes
   from the server, so it matches what the Super Admin set.
===================================================== */

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-NG', { dateStyle: 'long' });
}

export default function SubscriptionGate({ reason, onRefresh }) {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await api('/payments/status');
      setInfo(result.subscription);

      // Paid in the meantime (for example via webhook): reopen the dashboard.
      if (result.subscription?.active && onRefresh) onRefresh();
    } catch (e) {
      setError(e.message || 'Unable to load your subscription details.');
    } finally {
      setLoading(false);
    }
  }, [onRefresh]);

  useEffect(() => {
    load();
  }, [load]);

  async function pay() {
    setPaying(true);
    setError('');

    try {
      const result = await api('/payments/initialize', { method: 'POST' });

      if (!result.authorizationUrl) {
        throw new Error('Payment page could not be opened. Please try again.');
      }

      goToPayment(result.authorizationUrl);
    } catch (e) {
      setError(e.message || 'Unable to start payment.');
      setPaying(false);
    }
  }

  function signOut() {
    localStorage.removeItem('tamaula_token');
    localStorage.removeItem('tamaula_user');
    window.dispatchEvent(new Event('tamaula-auth-change'));
    window.location.href = '/';
  }

  const expired = info?.status === 'expired' || reason?.subscriptionStatus === 'expired';
  const amount = info?.amount ?? reason?.subscriptionAmount;
  const months = info?.durationMonths ?? reason?.subscriptionDurationMonths;

  return (
    <main className="page wrap" style={{ maxWidth: 560 }}>
      <div
        style={{
          background: '#fff',
          border: '1px solid #e0e6ef',
          borderRadius: 16,
          padding: 32,
          textAlign: 'center',
          color: '#151a27'
        }}
      >
        <img src="/brand.png" alt="TAMAULA" width="64" height="64" style={{ borderRadius: '50%' }} />

        <h1 style={{ margin: '14px 0 6px' }}>
          {expired ? 'Renew your subscription' : 'Activate your club'}
          <span>.</span>
        </h1>

        <p style={{ color: '#5a606c', lineHeight: 1.6 }}>
          {reason?.message ||
            'A club subscription gives you access to your TAMAULA dashboard, players, transfers and competitions.'}
        </p>

        {loading && !info ? (
          <p>Loading price...</p>
        ) : (
          amount !== undefined && (
            <div
              style={{
                margin: '22px 0',
                padding: 20,
                borderRadius: 12,
                background: '#e6ecf5'
              }}
            >
              <div style={{ fontSize: 34, fontWeight: 800, color: '#1e3461' }}>
                {formatNaira(amount)}
                {months ? (
                  <span style={{ fontSize: 15, fontWeight: 600 }}>
                    {' '}/ {periodLabel(months)}
                  </span>
                ) : null}
              </div>

              {info?.expiryDate && (
                <small style={{ color: '#5a606c' }}>
                  {expired ? 'Expired on' : 'Active until'} {formatDate(info.expiryDate)}
                </small>
              )}
            </div>
          )
        )}

        {error && (
          <div
            style={{
              display: 'flex',
              gap: 8,
              alignItems: 'center',
              justifyContent: 'center',
              color: '#b91c1c',
              marginBottom: 14
            }}
          >
            <AlertCircle size={17} /> {error}
          </div>
        )}

        <div style={{ display: 'grid', gap: 10 }}>
          <button
            className="btn btn-primary full"
            type="button"
            onClick={pay}
            disabled={paying || loading || amount === undefined}
          >
            <CreditCard size={16} />
            {paying ? ' Opening secure payment...' : ' Pay securely with Paystack'}
          </button>

          <button className="btn full" type="button" onClick={load} disabled={loading}>
            <RefreshCw size={15} /> I have already paid — refresh
          </button>

          <button className="btn full" type="button" onClick={signOut}>
            <LogOut size={15} /> Sign out
          </button>

          <small style={{ color: '#5a606c' }}>
            Payment problem? Email{' '}
            <a href="mailto:tamaulateam@gmail.com" style={{ color: '#1e3461', fontWeight: 700 }}>
              tamaulateam@gmail.com
            </a>
          </small>
        </div>
      </div>
    </main>
  );
}
