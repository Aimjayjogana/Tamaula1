import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Share2, Download, X, Loader2, AlertCircle } from 'lucide-react';
import { api } from './api';

/* =====================================================
   SHAREABLE RESULT IMAGE
   Drawn in the browser (canvas) so one tap can share it
   straight to WhatsApp, Instagram, Facebook... and so
   club logos, scorers and sponsors are always current.
   Every image carries the TAMAULA brand.
===================================================== */

const W = 1080;
const H = 1350;

const NAVY = '#08153a';
const BLUE = '#1c3b81';
const SKY = '#24a5d7';
const ORANGE = '#f0a53a';
const FONT = "'Manrope', 'DM Sans', system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

/* ---------- small helpers ---------- */

const idOf = value => String(value?._id || value || '');

function cloudinarySized(url, px) {
  if (typeof url !== 'string') return '';
  return url.includes('res.cloudinary.com') && url.includes('/upload/')
    ? url.replace('/upload/', `/upload/f_png,w_${px},h_${px},c_fit/`)
    : url;
}

function loadImage(url) {
  return new Promise(resolve => {
    if (!url) return resolve(null);

    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;

    // Never let a slow logo block the share image.
    setTimeout(() => resolve(null), 6000);
  });
}

function roundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';

  for (const word of words) {
    const test = line ? `${line} ${word}` : word;

    if (ctx.measureText(test).width <= maxWidth || !line) {
      line = test;
    } else {
      lines.push(line);
      line = word;
    }
  }

  if (line) lines.push(line);

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}...`).width > maxWidth) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last}...`;
    return kept;
  }

  return lines;
}

function fitText(ctx, text, maxWidth, startSize, weight = 800, minSize = 22) {
  let size = startSize;

  do {
    ctx.font = `${weight} ${size}px ${FONT}`;
    if (ctx.measureText(text).width <= maxWidth || size <= minSize) break;
    size -= 2;
  } while (size > minSize);

  return size;
}

function drawBadge(ctx, image, name, cx, cy, radius) {
  // white disc + orange ring
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 10, 0, Math.PI * 2);
  ctx.fillStyle = ORANGE;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.clip();

  if (image) {
    const box = radius * 1.7;
    const ratio = Math.min(box / image.width, box / image.height);
    const w = image.width * ratio;
    const h = image.height * ratio;
    ctx.drawImage(image, cx - w / 2, cy - h / 2, w, h);
  } else {
    ctx.fillStyle = BLUE;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${radius * 0.85}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const words = String(name || '?').trim().split(/\s+/);
    const letters = (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
    ctx.fillText(letters, cx, cy + radius * 0.04);
  }

  ctx.restore();
}

function stageLabel(match) {
  return [
    match.stage === 'group' && match.group ? `Group ${match.group}` : '',
    match.stage === 'knockout' ? 'Knockout' : '',
    match.stage === 'friendly' ? 'Friendly' : '',
    match.round || ''
  ]
    .filter(Boolean)
    .join('  ·  ');
}

function kickoffLabel(match) {
  if (!match.kickoff) return '';
  const d = new Date(match.kickoff);
  if (Number.isNaN(d.getTime())) return '';

  return d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
}

/* ---------- main renderer ---------- */

export async function renderResultCard(match, sponsors = []) {
  // Make sure the site's fonts are ready (best effort).
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load(`800 64px ${FONT}`),
        document.fonts.load(`600 28px ${FONT}`)
      ]),
      new Promise(resolve => setTimeout(resolve, 1500))
    ]);
  } catch {
    /* fall back to system fonts */
  }

  const home = match.homeClub || {};
  const away = match.awayClub || {};
  const homeId = idOf(home);

  const [brandLogo, homeLogo, awayLogo, ...sponsorImages] = await Promise.all([
    loadImage('/brand.png'),
    loadImage(cloudinarySized(home.logo, 400)),
    loadImage(cloudinarySized(away.logo, 400)),
    ...sponsors.slice(0, 3).map(s => loadImage(cloudinarySized(s.logo || s.banner, 300)))
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  /* background */
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, NAVY);
  bg.addColorStop(0.55, '#102a66');
  bg.addColorStop(1, BLUE);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W / 2, 520, 40, W / 2, 520, 620);
  glow.addColorStop(0, 'rgba(36,165,215,0.38)');
  glow.addColorStop(1, 'rgba(36,165,215,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // diagonal pitch stripes
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = '#ffffff';
  for (let x = -H; x < W + H; x += 150) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 70, 0);
    ctx.lineTo(x + 70 - H * 0.35, H);
    ctx.lineTo(x - H * 0.35, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  /* top bar + brand */
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, 0, W, 12);

  if (brandLogo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(130, 130, 62, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(brandLogo, 68, 68, 124, 124);
    ctx.restore();
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 66px ${FONT}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
  ctx.fillText('TAMAULA', 222, 128);
  ctx.fillStyle = ORANGE;
  ctx.font = `700 22px ${FONT}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
  ctx.fillText('GRASSROOTS FOOTBALL  ·  KANO STATE', 224, 170);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  /* competition + stage */
  const competitionName = match.competition?.name || 'TAMAULA';
  ctx.textAlign = 'center';
  ctx.font = `800 34px ${FONT}`;
  const pillW = Math.min(W - 140, ctx.measureText(competitionName).width + 90);
  roundedRect(ctx, (W - pillW) / 2, 236, pillW, 70, 35);
  ctx.fillStyle = 'rgba(240,165,58,0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,165,58,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = ORANGE;
  ctx.textBaseline = 'middle';
  ctx.fillText(competitionName, W / 2, 272, W - 200);

  const stage = stageLabel(match);
  if (stage) {
    ctx.fillStyle = '#c9d8f2';
    ctx.font = `600 28px ${FONT}`;
    ctx.fillText(stage, W / 2, 338);
  }

  /* status label */
  const statusText =
    match.status === 'completed' ? 'FULL TIME' : match.status === 'live' ? 'LIVE' : 'MATCH DAY';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 26px ${FONT}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '8px';
  ctx.fillText(statusText, W / 2, 392);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  /* teams + score */
  const teamY = 560;
  drawBadge(ctx, homeLogo, home.name, 190, teamY, 104);
  drawBadge(ctx, awayLogo, away.name, W - 190, teamY, 104);

  const showScore = match.status === 'completed' || match.status === 'live';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (showScore) {
    ctx.font = `800 170px ${FONT}`;
    ctx.fillText(`${match.homeScore ?? 0}`, W / 2 - 118, teamY + 8);
    ctx.fillText(`${match.awayScore ?? 0}`, W / 2 + 118, teamY + 8);
    ctx.fillStyle = ORANGE;
    ctx.font = `800 90px ${FONT}`;
    ctx.fillText('-', W / 2, teamY + 4);
  } else {
    ctx.font = `800 120px ${FONT}`;
    ctx.fillText('VS', W / 2, teamY);
  }

  const hasPens =
    match.homePenalties !== null && match.homePenalties !== undefined &&
    match.awayPenalties !== null && match.awayPenalties !== undefined;

  if (showScore && hasPens) {
    ctx.fillStyle = '#c9d8f2';
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText(`(${match.homePenalties} - ${match.awayPenalties} on penalties)`, W / 2, teamY + 140);
  }

  /* club names */
  ctx.textBaseline = 'alphabetic';
  for (const [club, cx] of [[home, 190], [away, W - 190]]) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 38px ${FONT}`;
    const lines = wrapLines(ctx, club.name || 'Club', 330, 2);
    lines.forEach((line, i) => ctx.fillText(line, cx, teamY + 190 + i * 46, 340));
  }

  /* scorers */
  const goals = (match.events || [])
    .filter(e => e.type === 'goal' && e.player)
    .sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0));
  const reds = (match.events || []).filter(e => e.type === 'red_card' && e.player);

  const sides = [
    { club: home, id: homeId, x: 90, align: 'left' },
    { club: away, id: idOf(away), x: W - 90, align: 'right' }
  ];

  const lineHeight = 46;
  let listBottom = teamY + 330;

  for (const side of sides) {
    const items = [
      ...goals.filter(e => idOf(e.club) === side.id).map(e => ({ kind: 'goal', e })),
      ...reds.filter(e => idOf(e.club) === side.id).map(e => ({ kind: 'red', e }))
    ];

    const visible = items.slice(0, 6);
    ctx.textAlign = side.align;

    visible.forEach((item, i) => {
      const y = teamY + 330 + i * lineHeight;
      const name = item.e.player?.fullName || item.e.playerName || 'Player';
      const minute = item.e.minute !== undefined && item.e.minute !== null ? `${item.e.minute}'` : '';
      const text = `${name}  ${minute}`.trim();

      ctx.fillStyle = '#ffffff';
      ctx.font = `600 30px ${FONT}`;
      const width = Math.min(ctx.measureText(text).width, 400);
      const iconX = side.align === 'left' ? side.x + 12 : side.x - 12;
      const textX = side.align === 'left' ? side.x + 36 : side.x - 36;

      if (item.kind === 'goal') {
        ctx.beginPath();
        ctx.arc(iconX, y - 10, 10, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = NAVY;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(iconX, y - 10, 4, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#e03131';
        ctx.fillRect(iconX - 7, y - 24, 14, 20);
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, textX, y, 380);
      void width;
    });

    if (items.length > visible.length) {
      ctx.fillStyle = '#9fb3dc';
      ctx.font = `600 26px ${FONT}`;
      ctx.fillText(`+${items.length - visible.length} more`, side.x, teamY + 330 + visible.length * lineHeight, 380);
      listBottom = Math.max(listBottom, teamY + 330 + (visible.length + 1) * lineHeight);
    } else {
      listBottom = Math.max(listBottom, teamY + 330 + visible.length * lineHeight);
    }
  }

  /* date + venue */
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c9d8f2';
  ctx.font = `600 28px ${FONT}`;
  const meta = [kickoffLabel(match), match.venue].filter(Boolean).join('   ·   ');
  if (meta) ctx.fillText(meta, W / 2, 1052, W - 160);

  /* sponsors */
  const usable = sponsors.slice(0, 3).map((s, i) => ({ s, image: sponsorImages[i] }));

  if (usable.length) {
    ctx.fillStyle = '#9fb3dc';
    ctx.font = `700 20px ${FONT}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
    ctx.fillText('PROUDLY SUPPORTED BY', W / 2, 1110);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

    const boxW = 250;
    const boxH = 96;
    const gap = 28;
    const total = usable.length * boxW + (usable.length - 1) * gap;
    let sx = (W - total) / 2;

    for (const { s, image } of usable) {
      roundedRect(ctx, sx, 1130, boxW, boxH, 18);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      if (image) {
        const ratio = Math.min((boxW - 40) / image.width, (boxH - 26) / image.height);
        const w = image.width * ratio;
        const h = image.height * ratio;
        ctx.drawImage(image, sx + (boxW - w) / 2, 1130 + (boxH - h) / 2, w, h);
      } else {
        ctx.fillStyle = BLUE;
        const size = fitText(ctx, s.name, boxW - 36, 30, 800, 18);
        ctx.font = `800 ${size}px ${FONT}`;
        ctx.textBaseline = 'middle';
        ctx.fillText(s.name, sx + boxW / 2, 1130 + boxH / 2, boxW - 36);
        ctx.textBaseline = 'alphabetic';
      }

      sx += boxW + gap;
    }
  } else {
    ctx.fillStyle = '#c9d8f2';
    ctx.font = `600 28px ${FONT}`;
    ctx.fillText('Follow every match, table and result on TAMAULA', W / 2, 1150);
  }

  /* footer */
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, H - 92, W, 92);
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, H - 92, W, 5);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 30px ${FONT}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
  ctx.fillText('TAMAULA', 70, H - 42);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  ctx.textAlign = 'right';
  ctx.fillStyle = '#c9d8f2';
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText(window.location.host, W - 70, H - 42);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error('The image could not be created.'))),
      'image/png'
    );
  });
}

/* =====================================================
   SHARE BUTTON + PREVIEW DIALOG
===================================================== */


function fileName(match) {
  const clean = value => String(value || 'club').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  return `TAMAULA-${clean(match.homeClub?.name)}-vs-${clean(match.awayClub?.name)}.png`;
}

export function ShareResultButton({ match, label = 'Share result', className = '', style }) {
  const [open, setOpen] = useState(false);

  if (!match?.homeClub || !match?.awayClub) return null;

  return (
    <>
      <button
        type="button"
        className={`rc-btn ${className}`}
        style={style}
        onClick={event => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        <Share2 size={14} /> {label}
      </button>

      {open && <ShareResultDialog match={match} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShareResultDialog({ match, onClose }) {
  const [blob, setBlob] = useState(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const closeRef = useRef(null);

  const build = useCallback(async () => {
    setBusy(true);
    setError('');

    try {
      const competitionId = idOf(match.competition);
      let sponsors = [];

      try {
        const data = await api(competitionId ? `/public/sponsors?competition=${competitionId}` : '/public/sponsors');
        sponsors = data.sponsors || [];
      } catch {
        sponsors = [];
      }

      const result = await renderResultCard(match, sponsors);
      setBlob(result);
      setUrl(previous => {
        if (previous) URL.revokeObjectURL(previous);
        return URL.createObjectURL(result);
      });
    } catch (e) {
      setError(e.message || 'The image could not be created.');
    } finally {
      setBusy(false);
    }
  }, [match]);

  useEffect(() => {
    build();
  }, [build]);

  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKey = event => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const text = (() => {
    const score =
      match.status === 'completed' || match.status === 'live'
        ? `${match.homeClub.name} ${match.homeScore ?? 0} - ${match.awayScore ?? 0} ${match.awayClub.name}`
        : `${match.homeClub.name} vs ${match.awayClub.name}`;

    return `${score}\n${match.competition?.name || 'TAMAULA'}\n${window.location.origin}`;
  })();

  async function share() {
    if (!blob) return;

    const file = new File([blob], fileName(match), { type: 'image/png' });

    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text, title: 'TAMAULA result' });
        return;
      }
    } catch (e) {
      if (e?.name === 'AbortError') return; // the person closed the share sheet
    }

    // Browsers that cannot share files: open WhatsApp with the text instead.
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  }

  function download() {
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName(match);
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  const canShareFiles =
    typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';

  return (
    <div className="rc-overlay" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <div className="rc-dialog" role="dialog" aria-modal="true" aria-label="Share match result">
        <div className="rc-head">
          <h3>Share this result</h3>
          <button type="button" className="rc-close" ref={closeRef} onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="rc-preview">
          {busy && <Loader2 className="rc-spin" size={34} />}
          {!busy && url && <img src={url} alt={`${match.homeClub.name} versus ${match.awayClub.name} result card`} />}
        </div>

        {error && (
          <div className="rc-error">
            <AlertCircle size={16} /> {error}
          </div>
        )}

        <div className="rc-actions">
          <button type="button" className="rc-primary" onClick={share} disabled={busy || !blob}>
            <Share2 size={16} /> {canShareFiles ? 'Share' : 'WhatsApp'}
          </button>
          <button type="button" className="rc-secondary" onClick={download} disabled={busy || !blob}>
            <Download size={16} /> Download
          </button>
        </div>

        <p className="rc-note">1080 x 1350 image, ready for WhatsApp, Facebook and Instagram.</p>
      </div>
    </div>
  );
}
