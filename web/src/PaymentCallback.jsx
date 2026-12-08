import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { api } from './api';

/* =====================================================
   PAYSTACK RETURN PAGE
   Paystack sends the club back here with ?reference=...
   We verify the payment with the server (which checks
   with Paystack) before showing success.
===================================================== */

export default function PaymentCallback({ kind = 'subscription' }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const startedRef = useRef(false);

  const [state, setState] = useState('checking');
  const [message, setMessage] = useState('');

  const reference = params.get('reference') || params.get('trxref');

  useEffect(() => {
    // React StrictMode runs effects twice in development.
    if (startedRef.current) return;
    startedRef.current = true;

    if (!reference) {
      setState('failed');
      setMessage('No payment reference was found in this link.');
      return;
    }

    if (!localStorage.getItem('tamaula_token')) {
      setState('failed');
      setMessage('Please sign in to your club account, then open this link again.');
      return;
    }

    const path =
      kind === 'competition'
        ? `/payments/competition/verify/${encodeURIComponent(reference)}`
        : `/payments/verify/${encodeURIComponent(reference)}`;

    api(path)
      .then(result => {
        setState('success');
        setMessage(
          result.message ||
            (kind === 'competition'
              ? 'Competition registration payment confirmed.'
              : 'Your club subscription is now active.')
        );

        setTimeout(() => navigate('/dashboard', { replace: true }), 3500);
      })
      .catch(error => {
        setState('failed');
        setMessage(
          error.message ||
            'We could not confirm this payment yet. If you were charged, it will be confirmed automatically shortly.'
        );
      });
  }, [kind, navigate, reference]);

  return (
    <main className="page wrap" style={{ maxWidth: 560, textAlign: 'center' }}>
      {state === 'checking' && (
        <>
          <Loader2 size={46} className="spin" />
          <h1>Confirming your payment<span>.</span></h1>
          <p>Please wait, do not close this page.</p>
        </>
      )}

      {state === 'success' && (
        <>
          <CheckCircle2 size={46} color="#15803d" />
          <h1>Payment confirmed<span>.</span></h1>
          <p>{message}</p>
          <p>Taking you to your dashboard...</p>
          <Link className="btn btn-primary" to="/dashboard">
            Go to dashboard now
          </Link>
        </>
      )}

      {state === 'failed' && (
        <>
          <AlertCircle size={46} color="#b91c1c" />
          <h1>Payment not confirmed<span>.</span></h1>
          <p>{message}</p>
          <Link className="btn btn-primary" to="/dashboard">
            Back to dashboard
          </Link>
        </>
      )}
    </main>
  );
}
