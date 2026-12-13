import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Mail,
  Copy,
  Check,
  Shield,
  Users,
  Trophy,
  Handshake,
  Newspaper,
  MapPin,
  MessageSquare,
  Lock
} from 'lucide-react';
import { api } from './api';
import { formatNaira, periodLabel } from './SubscriptionPricing';

export const CONTACT_EMAIL = 'tamaulateam@gmail.com';

const TOPICS = [
  {
    id: 'club',
    icon: Shield,
    title: 'Clubs',
    text: 'Club registration, subscription payments, competition entries, transfers and dashboard help.',
    subject: 'Club support'
  },
  {
    id: 'player',
    icon: Users,
    title: 'Players',
    text: 'Player registration and profile questions. For approval, your club manager decides first.',
    subject: 'Player support'
  },
  {
    id: 'official',
    icon: Trophy,
    title: 'Officials & LGA administrators',
    text: 'Competition setup, fixtures, results, call-ups and account access for administrators.',
    subject: 'Administrator support'
  },
  {
    id: 'partner',
    icon: Handshake,
    title: 'Sponsors & partners',
    text: 'Support grassroots football in Kano State: sponsorship, partnerships and community programmes.',
    subject: 'Partnership enquiry'
  },
  {
    id: 'media',
    icon: Newspaper,
    title: 'Media & general enquiries',
    text: 'Press, feedback, corrections to public records, and anything that does not fit above.',
    subject: 'General enquiry'
  }
];

const css = `
.ct { color:#101523; }
.ct-hero { background:linear-gradient(135deg,#08153a 0%,#112d6b 62%,#1c3b81 100%); color:#fff; padding:72px 0 64px; }
.ct-hero .eyebrow { color:#e8a042; font-size:12px; font-weight:800; letter-spacing:.12em; }
.ct-hero h1 { font-size:clamp(34px,5vw,54px); line-height:1.05; margin:14px 0 16px; }
.ct-hero h1 span { color:#e8a042; }
.ct-hero p { color:#c0c5cf; max-width:620px; line-height:1.7; font-size:16px; margin:0 0 26px; }
.ct-mail { display:inline-flex; gap:10px; align-items:center; background:#e8a042; color:#08153a; padding:14px 20px; border-radius:10px; font-weight:800; font-size:15px; }
.ct-copy { margin-left:10px; background:transparent; color:#fff; border:1px solid rgba(255,255,255,.35); padding:13px 16px; border-radius:10px; cursor:pointer; font-weight:700; display:inline-flex; gap:8px; align-items:center; }
.ct-section { padding:56px 0 8px; }
.ct-section h2 { font-size:26px; margin:0 0 6px; }
.ct-section > p.lead { color:#5a606c; margin:0 0 24px; line-height:1.6; }
.ct-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(260px,1fr)); gap:16px; }
.ct-card { background:#fff; border:1px solid #dbe1ec; border-radius:14px; padding:20px; display:grid; gap:10px; align-content:start; }
.ct-card .ic { width:42px; height:42px; border-radius:10px; background:#e6ecf5; color:#1e3461; display:grid; place-items:center; }
.ct-card h3 { margin:0; font-size:17px; }
.ct-card p { margin:0; color:#5a606c; font-size:14px; line-height:1.6; }
.ct-card a.ct-link { color:#1e3461; font-weight:800; font-size:13px; }
.ct-form { background:#fff; border:1px solid #dbe1ec; border-radius:14px; padding:22px; display:grid; gap:14px; }
.ct-form .row { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
.ct-form label { display:grid; gap:6px; font-size:12px; font-weight:800; color:#333d52; }
.ct-form input, .ct-form select, .ct-form textarea { border:1px solid #d2d7e0; border-radius:9px; padding:12px; background:#f9fbfd; color:#101523; font-size:14px; }
.ct-form textarea { min-height:130px; resize:vertical; }
.ct-note { font-size:12px; color:#5a606c; line-height:1.6; }
.ct-faq details { background:#fff; border:1px solid #dbe1ec; border-radius:12px; padding:15px 18px; margin-bottom:10px; }
.ct-faq summary { cursor:pointer; font-weight:800; }
.ct-faq details p { margin:10px 0 0; color:#49505e; line-height:1.7; font-size:14px; }
.ct-safe { margin-top:34px; background:#fff8e6; border:1px solid #f3dfa0; border-radius:14px; padding:18px 20px; display:flex; gap:14px; align-items:flex-start; color:#5a4710; line-height:1.6; font-size:14px; }
.ct-bottom { padding-bottom:90px; }
@media (max-width:700px) { .ct-form .row { grid-template-columns:1fr; } .ct-copy { margin:10px 0 0; } }
`;

export default function Contact() {
  const [copied, setCopied] = useState(false);
  const [pricing, setPricing] = useState(null);
  const [form, setForm] = useState({ name: '', topic: 'Club support', message: '' });

  useEffect(() => {
    api('/public/pricing')
      .then(data => setPricing(data.subscription || null))
      .catch(() => setPricing(null));
  }, []);

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy our email address:', CONTACT_EMAIL);
    }
  }

  function mailto(subject, body = '') {
    return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`[TAMAULA] ${subject}`)}${
      body ? `&body=${encodeURIComponent(body)}` : ''
    }`;
  }

  function submit(event) {
    event.preventDefault();

    const text = `Hello TAMAULA team,\n\n${form.message.trim()}\n\nKind regards,\n${form.name.trim()}`;
    window.location.href = mailto(form.topic, text);
  }

  const price = pricing
    ? `${formatNaira(pricing.amount)} per ${periodLabel(pricing.durationMonths)}`
    : 'the current subscription fee';

  const faqs = [
    {
      q: 'How do I register my club?',
      a: 'Choose "Register a club" from the menu, fill in your club details and create your account. After signing in you activate the dashboard by paying the club subscription.'
    },
    {
      q: 'How much is the club subscription and how do I pay?',
      a: `The club subscription is ${price}. After you sign in, the dashboard shows a secure Paystack payment button. Your dashboard unlocks as soon as the payment is confirmed.`
    },
    {
      q: 'I paid but my dashboard is still locked.',
      a: 'Open the dashboard and tap "I have already paid - refresh". Confirmation can take a few minutes. If it is still locked after that, email us with your club name and the Paystack payment reference.'
    },
    {
      q: 'How does a player get approved?',
      a: 'Register as a player and select your club. Your club manager reviews the request and approves or rejects it from their dashboard.'
    },
    {
      q: 'How do clubs enter a competition?',
      a: 'Open the Competitions tab in your club dashboard, choose an active competition and apply. If the competition has an entry fee you pay it securely online, and the organisers then approve your entry.'
    },
    {
      q: 'What kinds of competitions does TAMAULA run?',
      a: 'Leagues where every club plays each other, group-and-knockout cups, and friendly matches. All of them are listed together on the Competitions page.'
    },
    {
      q: 'How can I reach another club, my LGA admin or a player?',
      a: 'Every dashboard has a Messages tab. Sign in, open Messages and choose who you want to write to.'
    }
  ];

  return (
    <main className="ct">
      <style>{css}</style>

      <section className="ct-hero">
        <div className="wrap">
          <span className="eyebrow">CONTACT TAMAULA</span>
          <h1>
            Let&apos;s talk football<span>.</span>
          </h1>
          <p>
            Questions about registering, payments, competitions or partnerships? Write to the TAMAULA team and we will
            point you in the right direction.
          </p>

          <a className="ct-mail" href={mailto('General enquiry')}>
            <Mail size={18} /> {CONTACT_EMAIL}
          </a>

          <button type="button" className="ct-copy" onClick={copyEmail}>
            {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied' : 'Copy address'}
          </button>
        </div>
      </section>

      <div className="wrap">
        <section className="ct-section">
          <h2>Who are you writing as?</h2>
          <p className="lead">Pick the closest match so your message reaches the right person faster.</p>

          <div className="ct-grid">
            {TOPICS.map(topic => {
              const Icon = topic.icon;

              return (
                <article className="ct-card" key={topic.id}>
                  <div className="ic">
                    <Icon size={21} />
                  </div>
                  <h3>{topic.title}</h3>
                  <p>{topic.text}</p>
                  <a className="ct-link" href={mailto(topic.subject)}>
                    Email about this →
                  </a>
                </article>
              );
            })}
          </div>
        </section>

        <section className="ct-section">
          <h2>Send us a message</h2>
          <p className="lead">This opens your email app with the message ready to send.</p>

          <form className="ct-form" onSubmit={submit}>
            <div className="row">
              <label>
                Your name
                <input
                  required
                  maxLength={80}
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                />
              </label>

              <label>
                Topic
                <select value={form.topic} onChange={e => setForm({ ...form, topic: e.target.value })}>
                  {TOPICS.map(topic => (
                    <option key={topic.id} value={topic.subject}>
                      {topic.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label>
              Your message
              <textarea
                required
                maxLength={1500}
                value={form.message}
                onChange={e => setForm({ ...form, message: e.target.value })}
                placeholder="Tell us how we can help. For payment problems include your club name and Paystack reference."
              />
            </label>

            <div>
              <button className="btn btn-primary" type="submit">
                <Mail size={16} /> Open in my email app
              </button>
            </div>

            <span className="ct-note">
              Prefer to write to a specific club, player or administrator?{' '}
              <Link to="/login" style={{ color: '#1e3461', fontWeight: 800 }}>
                Sign in
              </Link>{' '}
              and use the <MessageSquare size={12} style={{ verticalAlign: '-1px' }} /> Messages tab in your dashboard.
            </span>
          </form>
        </section>

        <section className="ct-section ct-faq">
          <h2>Quick answers</h2>
          <p className="lead">Most questions are answered here.</p>

          {faqs.map(item => (
            <details key={item.q}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </section>

        <section className="ct-section ct-bottom">
          <div className="ct-card" style={{ gridTemplateColumns: 'auto 1fr', alignItems: 'center' }}>
            <div className="ic">
              <MapPin size={21} />
            </div>
            <div>
              <h3>Based in Kano State, Nigeria</h3>
              <p>Serving grassroots clubs, players and officials across all local government areas.</p>
            </div>
          </div>

          <div className="ct-safe">
            <Lock size={20} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <b>Stay safe.</b> TAMAULA will never ask for your password. Pay only through the secure Paystack page
              opened from your own dashboard, and only write to us at {CONTACT_EMAIL}.
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
