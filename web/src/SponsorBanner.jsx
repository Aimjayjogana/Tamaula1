import React, { useEffect, useRef, useState } from 'react';
import { api, apiUrl } from './api';

/* =====================================================
   SPONSOR BANNER
   Shows the sponsors the Super Admin has added.
   - without `competition`: site-wide sponsors
   - with `competition`: site-wide + that competition's sponsors
   Renders nothing when there is no active sponsor.
===================================================== */

const css = `
.sb { position:relative; margin:0 auto; max-width:860px; }
.sb-frame { position:relative; display:block; border-radius:14px; overflow:hidden; background:#fff; border:1px solid rgba(120,135,170,.28); box-shadow:0 6px 24px rgba(8,21,58,.08); text-decoration:none; color:inherit; }
.sb-frame img.sb-banner { width:100%; display:block; aspect-ratio:4/1; object-fit:cover; background:#f1f5fc; }
.sb-fallback { display:flex; align-items:center; gap:18px; padding:16px 22px; min-height:96px; background:linear-gradient(100deg,#f5f8fe,#e8f0fb); }
.sb-fallback img { height:56px; width:auto; max-width:140px; object-fit:contain; }
.sb-fallback b { font-size:18px; color:#0a1533; display:block; }
.sb-fallback span { color:#5a6b8c; font-size:13px; }
.sb-tag { position:absolute; left:12px; top:10px; background:rgba(8,21,58,.82); color:#fff; font-size:10px; font-weight:800; letter-spacing:.12em; text-transform:uppercase; padding:4px 9px; border-radius:99px; }
.sb-caption { position:absolute; right:12px; bottom:10px; background:rgba(8,21,58,.82); color:#fff; font-size:12px; font-weight:700; padding:5px 11px; border-radius:99px; max-width:70%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.sb-dots { display:flex; justify-content:center; gap:7px; margin-top:9px; }
.sb-dots button { width:8px; height:8px; border-radius:50%; border:0; padding:0; background:#b7c3dd; cursor:pointer; }
.sb-dots button.active { background:#f0a53a; width:22px; border-radius:99px; }
.sb-wrap { padding:22px 20px 6px; }
.sb-fade { animation:sbfade .5s ease; }
@keyframes sbfade { from { opacity:0; } to { opacity:1; } }
`;

export default function SponsorBanner({ competition = '', className = '', padded = true }) {
  const [sponsors, setSponsors] = useState([]);
  const [index, setIndex] = useState(0);
  const seen = useRef(new Set());

  useEffect(() => {
    let active = true;

    api(competition ? `/public/sponsors?competition=${encodeURIComponent(competition)}` : '/public/sponsors')
      .then(data => {
        if (active) {
          setSponsors(data.sponsors || []);
          setIndex(0);
        }
      })
      .catch(() => active && setSponsors([]));

    return () => {
      active = false;
    };
  }, [competition]);

  // rotate when there are several sponsors
  useEffect(() => {
    if (sponsors.length < 2) return undefined;

    const timer = setInterval(() => setIndex(i => (i + 1) % sponsors.length), 6500);
    return () => clearInterval(timer);
  }, [sponsors.length]);

  const current = sponsors[index];

  // count one impression per sponsor per visit
  useEffect(() => {
    if (!current || seen.current.has(current.id)) return;

    seen.current.add(current.id);
    api(`/public/sponsors/${current.id}/view`, { method: 'POST' }).catch(() => {});
  }, [current]);

  if (!current) return null;

  const content = current.banner ? (
    <>
      <img className="sb-banner" src={current.banner} alt={`${current.name} - sponsor banner`} loading="lazy" />
      {current.tagline && <span className="sb-caption">{current.tagline}</span>}
    </>
  ) : (
    <div className="sb-fallback">
      {current.logo && <img src={current.logo} alt="" />}
      <div>
        <b>{current.name}</b>
        {current.tagline && <span>{current.tagline}</span>}
      </div>
    </div>
  );

  const frame = current.hasLink ? (
    <a
      className="sb-frame sb-fade"
      key={current.id}
      href={apiUrl(`/public/sponsors/${current.id}/click`)}
      target="_blank"
      rel="noopener noreferrer sponsored"
      aria-label={`${current.name} (sponsor, opens in a new tab)`}
    >
      <span className="sb-tag">Official partner</span>
      {content}
    </a>
  ) : (
    <div className="sb-frame sb-fade" key={current.id}>
      <span className="sb-tag">Official partner</span>
      {content}
    </div>
  );

  return (
    <section className={`${padded ? 'sb-wrap' : ''} ${className}`} aria-label="Sponsors">
      <style>{css}</style>
      <div className="sb">
        {frame}

        {sponsors.length > 1 && (
          <div className="sb-dots">
            {sponsors.map((sponsor, i) => (
              <button
                type="button"
                key={sponsor.id}
                className={i === index ? 'active' : ''}
                aria-label={`Show sponsor ${i + 1}`}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
