import { Router } from 'express';
import mongoose from 'mongoose';
import PDFDocument from 'pdfkit';
import fs from 'fs';
import { fileURLToPath } from 'url';

import { protect, allow } from '../middleware/auth.js';
import Match from '../models/Match.js';
import Player from '../models/Player.js';
import { suspendedForMatch } from '../utils/discipline.js';
import { sponsorsForCompetition } from './sponsors.js';

const r = Router();

r.use(protect, allow('super_admin', 'lga_admin', 'club'));

/* ---------------------------------------------------------
   Brand
--------------------------------------------------------- */
const NAVY = '#08153a';
const BLUE = '#1c3b81';
const ORANGE = '#f0a53a';
const INK = '#14213d';
const MUTED = '#5a6b8c';
const LINE = '#c9d3e6';

const BRAND_LOGO = (() => {
  try {
    const file = fileURLToPath(new URL('../assets/logo-mark.png', import.meta.url));
    return fs.existsSync(file) ? file : null;
  } catch {
    return null;
  }
})();

/* ---------------------------------------------------------
   Images: only our own Cloudinary uploads are ever fetched.
--------------------------------------------------------- */
async function fetchImage(url) {
  try {
    if (!url) return null;

    const parsed = new URL(url);

    if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com') return null;

    // Ask Cloudinary for a small PNG (PDFs cannot embed WEBP).
    const safe = url.replace('/upload/', '/upload/f_png,w_240,h_240,c_fit/');

    const response = await fetch(safe, { signal: AbortSignal.timeout(4500) });
    if (!response.ok) return null;

    const buffer = Buffer.from(await response.arrayBuffer());

    if (buffer.length > 1.5 * 1024 * 1024) return null;

    const isPng = buffer.length > 8 && buffer.readUInt32BE(0) === 0x89504e47;
    const isJpg = buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8;

    return isPng || isJpg ? buffer : null;
  } catch {
    return null;
  }
}

function drawLogo(doc, buffer, name, x, y, size) {
  const radius = size / 2;

  doc.save();
  doc.circle(x + radius, y + radius, radius).clip();

  if (buffer) {
    doc.rect(x, y, size, size).fill('#ffffff');

    try {
      doc.image(buffer, x, y, { fit: [size, size], align: 'center', valign: 'center' });
    } catch {
      /* falls through to the border only */
    }
  } else {
    doc.rect(x, y, size, size).fill(BLUE);
    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(size * 0.42)
      .text(String(name || '?').trim().charAt(0).toUpperCase(), x, y + size * 0.27, { width: size, align: 'center' });
  }

  doc.restore();
  doc.circle(x + radius, y + radius, radius).lineWidth(1).strokeColor(LINE).stroke();
}

const when = value => {
  if (!value) return { date: 'To be confirmed', time: 'To be confirmed' };

  const d = new Date(value);

  return {
    date: d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' }),
    time: d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' })
  };
};

const POSITION_SHORT = { goalkeeper: 'GK', defender: 'DEF', midfielder: 'MID', forward: 'FWD' };
const shortPosition = value => POSITION_SHORT[String(value || '').trim().toLowerCase()] || String(value || '').trim().slice(0, 4).toUpperCase();

const EVENT_LABELS = { goal: 'Goal', assist: 'Assist', yellow_card: 'Yellow card', red_card: 'Red card' };

/* ---------------------------------------------------------
   GET /api/documents/match-sheet/:id
--------------------------------------------------------- */
r.get('/match-sheet/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid match.' });
    }

    const match = await Match.findById(req.params.id)
      .populate('homeClub', 'name logo lga')
      .populate('awayClub', 'name logo lga')
      .populate('competition', 'name scope lga format')
      .populate('events.player', 'fullName jerseyNumber')
      .populate('lineups.players.player', 'fullName jerseyNumber position');

    if (!match || !match.homeClub || !match.awayClub || !match.competition) {
      return res.status(404).json({ message: 'Match not found.' });
    }

    // ---- who may download it ----
    const user = req.user;
    let allowed = false;

    if (user.role === 'super_admin') allowed = true;

    if (user.role === 'lga_admin') {
      allowed =
        match.competition.scope === 'LGA' &&
        String(match.competition.lga || '').trim().toLowerCase() === String(user.lga || '').trim().toLowerCase();
    }

    if (user.role === 'club') {
      allowed = [match.homeClub._id, match.awayClub._id].some(id => String(id) === String(user.club));
    }

    if (!allowed) {
      return res.status(404).json({ message: 'Match not found.' });
    }

    const [homeLogo, awayLogo, suspended, sponsors] = await Promise.all([
      fetchImage(match.homeClub.logo),
      fetchImage(match.awayClub.logo),
      suspendedForMatch(match).catch(() => []),
      sponsorsForCompetition(match.competition._id).catch(() => [])
    ]);

    const sponsorLogos = await Promise.all(sponsors.slice(0, 4).map(s => fetchImage(s.logoUrl || s.bannerUrl)));

    let suspendedNames = [];

    if (suspended.length) {
      const people = await Player.find({ _id: { $in: suspended.map(s => s.playerId) } }).select('fullName club');
      suspendedNames = people.map(p => ({ name: p.fullName, club: String(p.club) }));
    }

    // ---- build the PDF ----
    const doc = new PDFDocument({
      size: 'A4',
      margin: 0,
      info: {
        Title: `TAMAULA Match Sheet - ${match.homeClub.name} vs ${match.awayClub.name}`,
        Author: 'TAMAULA'
      }
    });

    const safeName = `${match.homeClub.name}-vs-${match.awayClub.name}`.replace(/[^a-z0-9]+/gi, '-').slice(0, 60);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="TAMAULA-Match-Sheet-${safeName}.pdf"`);
    res.setHeader('Cache-Control', 'no-store');

    doc.on('error', error => {
      if (!res.headersSent) next(error);
      else res.destroy(error);
    });

    doc.pipe(res);

    const W = 595;
    const L = 36;
    const R = W - 36;

    // ---------- header band ----------
    doc.rect(0, 0, W, 96).fill(NAVY);
    doc.rect(0, 96, W, 4).fill(ORANGE);

    if (BRAND_LOGO) {
      try {
        doc.image(BRAND_LOGO, L, 20, { width: 56, height: 56 });
      } catch {
        /* header still reads TAMAULA */
      }
    }

    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(26).text('TAMAULA', L + 68, 24, { characterSpacing: 2 });
    doc.fillColor(ORANGE).font('Helvetica-Bold').fontSize(9).text('OFFICIAL MATCH SHEET', L + 69, 56, { characterSpacing: 2 });

    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(13).text(match.competition.name, 280, 26, { width: R - 280, align: 'right' });

    const stageLabel = [
      match.stage === 'group' && match.group ? `Group ${match.group}` : '',
      match.stage === 'knockout' ? 'Knockout' : '',
      match.stage === 'friendly' ? 'Friendly' : '',
      match.round || ''
    ].filter(Boolean).join('  -  ');

    doc.fillColor('#c9d8f2').font('Helvetica').fontSize(10).text(stageLabel || 'Match', 280, 46, { width: R - 280, align: 'right' });

    // ---------- match info ----------
    const t = when(match.kickoff);
    const infoY = 116;
    const cells = [
      ['DATE', t.date],
      ['KICK-OFF', t.time],
      ['VENUE', match.venue || 'To be confirmed'],
      ['MATCH REF', String(match._id).slice(-8).toUpperCase()]
    ];
    const widths = [140, 80, 210, R - L - 430];
    let cellX = L;

    cells.forEach(([label, value], i) => {
      const x = cellX;
      cellX += widths[i];
      doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(7).text(label, x, infoY, { characterSpacing: 1 });
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(10).text(value, x, infoY + 11, { width: widths[i] - 8, height: 14, ellipsis: true });
    });

    doc.moveTo(L, infoY + 32).lineTo(R, infoY + 32).lineWidth(0.7).strokeColor(LINE).stroke();

    // ---------- teams ----------
    const colW = 252;
    const gap = R - L - colW * 2;
    const teamY = 160;

    const sides = [
      { club: match.homeClub, logo: homeLogo, tag: 'HOME', x: L },
      { club: match.awayClub, logo: awayLogo, tag: 'AWAY', x: L + colW + gap }
    ];

    for (const side of sides) {
      doc.roundedRect(side.x, teamY, colW, 54, 6).fill('#f1f5fc');
      drawLogo(doc, side.logo, side.club.name, side.x + 8, teamY + 7, 40);

      doc.fillColor(BLUE).font('Helvetica-Bold').fontSize(7).text(side.tag, side.x + 58, teamY + 11, { characterSpacing: 1.5 });
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(13).text(side.club.name, side.x + 58, teamY + 23, { width: colW - 66, height: 28, ellipsis: true });

      // lineup table
      const lineup = (match.lineups || []).find(item => String(item.club) === String(side.club._id));
      const players = [...(lineup?.players || [])]
        .filter(item => item.player)
        .sort((a, b) => Number(b.isStarter !== false) - Number(a.isStarter !== false));

      const top = teamY + 62;
      doc.rect(side.x, top, colW, 15).fill(NAVY);
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.5);
      doc.text('No.', side.x + 6, top + 4, { width: 26 });
      doc.text('PLAYER', side.x + 34, top + 4, { width: 130 });
      doc.text('POS', side.x + 168, top + 4, { width: 40 });
      doc.text('S / SUB', side.x + 208, top + 4, { width: 40 });

      const rows = 19;
      const rowH = 14.5;

      for (let i = 0; i < rows; i++) {
        const y = top + 15 + i * rowH;
        if (i % 2 === 1) doc.rect(side.x, y, colW, rowH).fill('#f7f9fd');

        const item = players[i];

        if (item) {
          const isSuspended = suspendedNames.some(s => s.name === item.player.fullName && s.club === String(side.club._id));
          doc.fillColor(INK).font('Helvetica').fontSize(8.5);
          doc.text(String(item.player.jerseyNumber || ''), side.x + 6, y + 3.5, { width: 26 });
          doc.text(item.player.fullName, side.x + 34, y + 3.5, { width: 132, height: 10, ellipsis: true });
          doc.fillColor(MUTED).text(shortPosition(item.position || item.player.position), side.x + 168, y + 3.5, { width: 40 });
          doc.fillColor(item.isStarter === false ? MUTED : INK).font('Helvetica-Bold').text(item.isStarter === false ? 'SUB' : 'START', side.x + 208, y + 3.5, { width: 40 });
          if (isSuspended) doc.fillColor('#b42318').font('Helvetica-Bold').fontSize(7).text('SUSPENDED', side.x + 120, y + 4, { width: 50, align: 'right' });
        } else {
          doc.moveTo(side.x, y + rowH).lineTo(side.x + colW, y + rowH).lineWidth(0.4).strokeColor(LINE).stroke();
        }
      }

      doc.rect(side.x, top, colW, 15 + rows * rowH).lineWidth(0.7).strokeColor(LINE).stroke();

      if (!players.length) {
        doc.fillColor(MUTED).font('Helvetica-Oblique').fontSize(8)
          .text('Lineup not submitted. Write the players by hand.', side.x + 6, top + 20, { width: colW - 12 });
      }
    }

    // ---------- suspended warning ----------
    let y = teamY + 62 + 15 + 19 * 14.5 + 10; // 160+62+15+275.5+10

    if (suspendedNames.length) {
      doc.roundedRect(L, y, R - L, 26, 5).fill('#fdecea');
      doc.fillColor('#b42318').font('Helvetica-Bold').fontSize(8)
        .text(`SUSPENDED - MUST NOT PLAY: ${suspendedNames.map(s => s.name).join(', ')}`, L + 10, y + 9, { width: R - L - 20, height: 12, ellipsis: true });
      y += 34;
    }

    // ---------- score + events ----------
    const scoreFilled = match.status === 'completed' || match.status === 'live';

    doc.fillColor(BLUE).font('Helvetica-Bold').fontSize(8).text('FULL-TIME SCORE', L, y, { characterSpacing: 1 });
    const boxY = y + 11;

    doc.roundedRect(L, boxY, 150, 30, 5).lineWidth(0.8).strokeColor(BLUE).stroke();
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(18)
      .text(scoreFilled ? `${match.homeScore}  -  ${match.awayScore}` : '____  -  ____', L, boxY + 6, { width: 150, align: 'center' });

    doc.fillColor(MUTED).font('Helvetica').fontSize(8)
      .text(`${match.homeClub.name}  vs  ${match.awayClub.name}`, L + 160, boxY + 4, { width: R - L - 160, height: 10, ellipsis: true });

    const pens = match.homePenalties !== null && match.homePenalties !== undefined;
    doc.text(pens ? `Penalties: ${match.homePenalties} - ${match.awayPenalties}` : 'Penalties (if needed): ____ - ____', L + 160, boxY + 18, { width: R - L - 160 });

    y = boxY + 40;

    doc.fillColor(BLUE).font('Helvetica-Bold').fontSize(8).text('MATCH EVENTS', L, y, { characterSpacing: 1 });
    y += 11;

    doc.rect(L, y, R - L, 14).fill(NAVY);
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.5);
    doc.text('MIN', L + 6, y + 4, { width: 30 });
    doc.text('CLUB', L + 40, y + 4, { width: 150 });
    doc.text('PLAYER', L + 196, y + 4, { width: 200 });
    doc.text('EVENT', L + 402, y + 4, { width: 120 });
    y += 14;

    const events = [...(match.events || [])].sort((a, b) => (a.minute ?? 999) - (b.minute ?? 999));
    const eventRows = 7;

    for (let i = 0; i < eventRows; i++) {
      const ry = y + i * 15;
      const ev = events[i];

      if (ev) {
        const clubName = String(ev.club) === String(match.homeClub._id) ? match.homeClub.name : match.awayClub.name;
        doc.fillColor(INK).font('Helvetica').fontSize(8.5);
        doc.text(ev.minute !== undefined && ev.minute !== null ? `${ev.minute}'` : '', L + 6, ry + 4, { width: 30 });
        doc.text(clubName, L + 40, ry + 4, { width: 150, height: 10, ellipsis: true });
        doc.text(ev.player?.fullName || '', L + 196, ry + 4, { width: 200, height: 10, ellipsis: true });
        doc.text(EVENT_LABELS[ev.type] || ev.type, L + 402, ry + 4, { width: 120 });
      }

      doc.moveTo(L, ry + 15).lineTo(R, ry + 15).lineWidth(0.4).strokeColor(LINE).stroke();
    }

    y += eventRows * 15 + 12;

    // ---------- notes + signatures ----------
    doc.fillColor(BLUE).font('Helvetica-Bold').fontSize(8).text("REFEREE'S NOTES", L, y, { characterSpacing: 1 });
    y += 12;
    for (let i = 0; i < 2; i++) {
      doc.moveTo(L, y + 12 + i * 14).lineTo(R, y + 12 + i * 14).lineWidth(0.4).strokeColor(LINE).stroke();
    }
    y += 40;

    const sigW = (R - L - 30) / 3;
    ['Referee (name and signature)', 'Home captain', 'Away captain'].forEach((label, i) => {
      const sx = L + i * (sigW + 15);
      doc.moveTo(sx, y).lineTo(sx + sigW, y).lineWidth(0.7).strokeColor(INK).stroke();
      doc.fillColor(MUTED).font('Helvetica').fontSize(7.5).text(label, sx, y + 4, { width: sigW });
    });

    // ---------- footer: brand + sponsors ----------
    const footY = 806;
    doc.moveTo(L, footY - 8).lineTo(R, footY - 8).lineWidth(0.7).strokeColor(LINE).stroke();

    if (BRAND_LOGO) {
      try {
        doc.image(BRAND_LOGO, L, footY - 2, { width: 20, height: 20 });
      } catch {
        /* ignore */
      }
    }

    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(8).text('TAMAULA', L + 26, footY, { characterSpacing: 1.5 });
    doc.fillColor(MUTED).font('Helvetica').fontSize(7)
      .text(`Generated ${new Date().toLocaleString('en-GB', { timeZone: 'Africa/Lagos' })}  -  tamaulateam@gmail.com`, L + 26, footY + 10);

    if (sponsors.length) {
      doc.fillColor(MUTED).font('Helvetica').fontSize(7).text('Proudly supported by', 330, footY, { width: R - 330, align: 'right' });

      const names = sponsors.map(s => s.name).join('  |  ');
      const hasLogos = sponsorLogos.some(Boolean);

      if (hasLogos) {
        let sx = R;
        for (let i = sponsorLogos.length - 1; i >= 0; i--) {
          if (!sponsorLogos[i]) continue;
          sx -= 34;
          try {
            doc.image(sponsorLogos[i], sx, footY + 8, { fit: [30, 16], align: 'center', valign: 'center' });
          } catch {
            /* ignore */
          }
        }
      } else {
        doc.fillColor(INK).font('Helvetica-Bold').fontSize(8).text(names, 330, footY + 10, { width: R - 330, align: 'right', height: 10, ellipsis: true });
      }
    }

    doc.end();
  } catch (error) {
    next(error);
  }
});

export default r;
