import { Router } from 'express';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';

import { protect, allow } from '../middleware/auth.js';
import upload from '../middleware/upload.js';
import { uploadImage, deleteImage } from '../utils/uploadImage.js';
import Sponsor from '../models/Sponsor.js';
import Competition from '../models/Competition.js';

/* =========================================================
   SUPER ADMIN: manage sponsors     /api/admin/sponsors
   PUBLIC: show sponsors + tracking /api/public/sponsors
========================================================= */

const uploads = upload.fields([
  { name: 'banner', maxCount: 1 },
  { name: 'logo', maxCount: 1 }
]);

const clean = (value, max) => String(value ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, max);

function parseDate(value) {
  if (value === undefined || value === null || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function toBool(value, fallback) {
  if (value === undefined) return fallback;
  return value === true || value === 'true' || value === '1' || value === 'on';
}

function adminShape(sponsor) {
  return {
    _id: sponsor._id,
    name: sponsor.name,
    tagline: sponsor.tagline,
    websiteUrl: sponsor.websiteUrl,
    bannerUrl: sponsor.bannerUrl,
    logoUrl: sponsor.logoUrl,
    scope: sponsor.scope,
    competition: sponsor.competition,
    startsAt: sponsor.startsAt,
    endsAt: sponsor.endsAt,
    active: sponsor.active,
    sortOrder: sponsor.sortOrder,
    impressions: sponsor.impressions,
    clicks: sponsor.clicks,
    createdAt: sponsor.createdAt
  };
}

function liveFilter(now = new Date()) {
  return {
    active: true,
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: null }, { endsAt: { $gt: now } }] }
    ]
  };
}

/* ---------------------------------------------------------
   ADMIN ROUTER
--------------------------------------------------------- */

export const adminSponsorsRouter = Router();
const a = adminSponsorsRouter;

a.use(protect, allow('super_admin'));

a.get('/', async (req, res, next) => {
  try {
    const sponsors = await Sponsor.find()
      .populate('competition', 'name')
      .sort({ active: -1, sortOrder: 1, createdAt: -1 });

    res.json({
      sponsors: sponsors.map(item => ({ ...adminShape(item), competition: item.competition }))
    });
  } catch (error) {
    next(error);
  }
});

async function applyBody(sponsor, body, files) {
  if (body.name !== undefined) sponsor.name = clean(body.name, 80);
  if (body.tagline !== undefined) sponsor.tagline = clean(body.tagline, 120);
  if (body.websiteUrl !== undefined) sponsor.websiteUrl = clean(body.websiteUrl, 300);

  if (body.scope !== undefined) {
    if (!['all', 'competition'].includes(body.scope)) throw Object.assign(new Error('Invalid sponsor scope.'), { status: 400 });
    sponsor.scope = body.scope;
  }

  if (body.competition !== undefined) {
    if (body.competition === '' || body.competition === null) {
      sponsor.competition = null;
    } else {
      if (!mongoose.isValidObjectId(body.competition)) throw Object.assign(new Error('Invalid competition.'), { status: 400 });
      const exists = await Competition.exists({ _id: body.competition });
      if (!exists) throw Object.assign(new Error('Competition not found.'), { status: 404 });
      sponsor.competition = body.competition;
    }
  }

  for (const [field, key] of [['startsAt', 'startsAt'], ['endsAt', 'endsAt']]) {
    if (body[field] !== undefined) {
      const date = parseDate(body[field]);
      if (date === undefined) throw Object.assign(new Error(`${key} is not a valid date.`), { status: 400 });
      sponsor[key] = date;
    }
  }

  if (body.active !== undefined) sponsor.active = toBool(body.active, true);

  if (body.sortOrder !== undefined) {
    const order = Number(body.sortOrder);
    if (!Number.isInteger(order) || order < -999 || order > 999) {
      throw Object.assign(new Error('Display order must be a whole number between -999 and 999.'), { status: 400 });
    }
    sponsor.sortOrder = order;
  }

  const oldIds = [];

  if (files?.banner?.[0]) {
    if (sponsor.bannerPublicId) oldIds.push(sponsor.bannerPublicId);
    const uploaded = await uploadImage(files.banner[0].buffer, 'sponsors');
    sponsor.bannerUrl = uploaded.url;
    sponsor.bannerPublicId = uploaded.publicId;
  }

  if (files?.logo?.[0]) {
    if (sponsor.logoPublicId) oldIds.push(sponsor.logoPublicId);
    const uploaded = await uploadImage(files.logo[0].buffer, 'sponsors');
    sponsor.logoUrl = uploaded.url;
    sponsor.logoPublicId = uploaded.publicId;
  }

  return oldIds;
}

function handleError(error, res, next) {
  if (error?.status) return res.status(error.status).json({ message: error.message });

  if (error?.name === 'ValidationError') {
    const first = Object.values(error.errors || {})[0];
    return res.status(400).json({ message: first?.message || 'Invalid sponsor details.' });
  }

  return next(error);
}

a.post('/', uploads, async (req, res, next) => {
  try {
    const sponsor = new Sponsor({ createdBy: req.user._id });
    await applyBody(sponsor, req.body || {}, req.files);

    if (!sponsor.name) {
      return res.status(400).json({ message: 'Sponsor name is required.' });
    }

    if (!sponsor.bannerUrl && !sponsor.logoUrl) {
      return res.status(400).json({ message: 'Upload a banner image or a logo for the sponsor.' });
    }

    await sponsor.save();

    res.status(201).json({ message: 'Sponsor added.', sponsor: adminShape(sponsor) });
  } catch (error) {
    handleError(error, res, next);
  }
});

a.patch('/:id', uploads, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid sponsor.' });

    const sponsor = await Sponsor.findById(req.params.id);
    if (!sponsor) return res.status(404).json({ message: 'Sponsor not found.' });

    const oldIds = await applyBody(sponsor, req.body || {}, req.files);
    await sponsor.save();

    await Promise.all(oldIds.map(id => deleteImage(id).catch(() => {})));

    res.json({ message: 'Sponsor updated.', sponsor: adminShape(sponsor) });
  } catch (error) {
    handleError(error, res, next);
  }
});

a.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid sponsor.' });

    const sponsor = await Sponsor.findByIdAndDelete(req.params.id);
    if (!sponsor) return res.status(404).json({ message: 'Sponsor not found.' });

    await Promise.all([sponsor.bannerPublicId, sponsor.logoPublicId].map(id => deleteImage(id).catch(() => {})));

    res.json({ message: 'Sponsor removed.' });
  } catch (error) {
    next(error);
  }
});

/* ---------------------------------------------------------
   PUBLIC ROUTER
--------------------------------------------------------- */

export const publicSponsorsRouter = Router();
const p = publicSponsorsRouter;

const trackLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests.' }
});

function publicShape(sponsor) {
  return {
    id: sponsor._id,
    name: sponsor.name,
    tagline: sponsor.tagline,
    banner: sponsor.bannerUrl,
    logo: sponsor.logoUrl,
    hasLink: Boolean(sponsor.websiteUrl),
    scope: sponsor.scope
  };
}

// GET /api/public/sponsors?competition=<id>
//   without competition: sponsors for the whole site (home, competitions list)
//   with competition:    site-wide sponsors + that competition's own sponsors
p.get('/', async (req, res, next) => {
  try {
    const competition = typeof req.query.competition === 'string' ? req.query.competition : '';

    const scopeFilter = mongoose.isValidObjectId(competition)
      ? { $or: [{ scope: 'all' }, { scope: 'competition', competition }] }
      : { scope: 'all' };

    const sponsors = await Sponsor.find({ ...liveFilter(), ...scopeFilter })
      .sort({ sortOrder: 1, createdAt: -1 })
      .limit(12);

    res.set('Cache-Control', 'public, max-age=60');
    res.json({ sponsors: sponsors.map(publicShape) });
  } catch (error) {
    next(error);
  }
});

p.post('/:id/view', trackLimiter, async (req, res) => {
  if (mongoose.isValidObjectId(req.params.id)) {
    await Sponsor.updateOne({ _id: req.params.id, active: true }, { $inc: { impressions: 1 } }).catch(() => {});
  }

  res.status(204).end();
});

// Counts the click, then sends the visitor to the sponsor's website.
p.get('/:id/click', trackLimiter, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).end();

    const sponsor = await Sponsor.findOneAndUpdate(
      { _id: req.params.id, active: true },
      { $inc: { clicks: 1 } },
      { new: true }
    ).select('websiteUrl');

    if (!sponsor?.websiteUrl || !/^https:\/\//i.test(sponsor.websiteUrl)) return res.status(404).end();

    res.redirect(302, sponsor.websiteUrl);
  } catch (error) {
    next(error);
  }
});

/** Sponsors for one competition (used on match sheets and result images). */
export async function sponsorsForCompetition(competitionId) {
  return Sponsor.find({
    ...liveFilter(),
    $or: [{ scope: 'all' }, { scope: 'competition', competition: competitionId }]
  })
    .sort({ sortOrder: 1, createdAt: -1 })
    .limit(4);
}
