
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import User from '../models/User.js';
import Club from '../models/Club.js';
import Player from '../models/Player.js';

import upload from '../middleware/upload.js';
import { uploadImage, deleteImage } from '../utils/uploadImage.js';
import { getSubscriptionPricing, formatNaira, durationLabel } from '../utils/settings.js';
import {
  limitStrings,
  loginLimiter,
  registerLimiter,
  EMAIL_PATTERN,
  DUMMY_PASSWORD_HASH
} from '../middleware/security.js';

const r = Router();

const MAX_PASSWORD_LENGTH = 128;

const accountFieldLimits = {
  name: 80,
  email: 254,
  password: MAX_PASSWORD_LENGTH,
  phone: 20,
  fullName: 100,
  dateOfBirth: 30,
  gender: 20,
  jerseyNumber: 5,
  club: 40,
  lga: 60,
  clubName: 100,
  homeGround: 120
};

// ======================================
// PLAYER REGISTRATION
// ======================================

r.post('/register-player', registerLimiter, upload.single('image'), limitStrings(accountFieldLimits), async (req, res, next) => {
  let uploadedImage = null;
  let createdUser = null;

  try {
    const {
      name,
      email,
      password,
      phone,
      fullName,
      dateOfBirth,
      gender,
      jerseyNumber,
      club,
      lga
    } = req.body;

    const normalizedEmail = email?.toLowerCase().trim();

    if (
      !name?.trim() ||
      !normalizedEmail ||
      !password ||
      !fullName?.trim() ||
      !dateOfBirth ||
      !gender ||
      jerseyNumber === undefined ||
      !club ||
      !lga
    ) {
      return res.status(400).json({
        message: 'Please complete all required player registration fields.'
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: 'Password must contain at least 8 characters.'
      });
    }

    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      return res.status(400).json({
        message: 'Please provide a valid email address.'
      });
    }

    if (!mongoose.Types.ObjectId.isValid(club)) {
      return res.status(400).json({
        message: 'Please select a valid club.'
      });
    }

    const birthDate = new Date(dateOfBirth);

    if (
      Number.isNaN(birthDate.getTime()) ||
      birthDate >= new Date()
    ) {
      return res.status(400).json({
        message: 'Please provide a valid date of birth.'
      });
    }

    const number = Number(jerseyNumber);

    if (!Number.isInteger(number) || number < 1 || number > 99) {
      return res.status(400).json({
        message: 'Jersey number must be between 1 and 99.'
      });
    }

    // Players can only select an approved club in their chosen LGA.
    const selectedClub = await Club.findOne({
      _id: club,
      lga: lga.trim(),
      status: 'approved'
    });

    if (!selectedClub) {
      return res.status(400).json({
        message: 'The selected club is not available in this LGA.'
      });
    }

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        message: 'An account with this email already exists.'
      });
    }

    if (req.file) {
      uploadedImage = await uploadImage(req.file.buffer, 'players');
    }

    const hash = await bcrypt.hash(password, 12);

    createdUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hash,
      phone,
      role: 'player'
    });

    const player = await Player.create({
      user: createdUser._id,
      fullName: fullName.trim(),
      dateOfBirth: birthDate,
      gender,
      jerseyNumber: number,
      club: selectedClub._id,
      profilePicture: uploadedImage?.url || '',
      profilePicturePublicId: uploadedImage?.publicId || '',
      status: 'pending'
    });

    return res.status(201).json({
      message: 'Registration received. Your club must approve your player request.',
      playerId: player._id,
      profilePicture: player.profilePicture
    });

  } catch (e) {
    if (uploadedImage?.publicId) {
      await deleteImage(uploadedImage.publicId).catch(() => {});
    }

    if (createdUser?._id) {
      await Player.deleteOne({ user: createdUser._id }).catch(() => {});
      await User.findByIdAndDelete(createdUser._id).catch(() => {});
    }

    next(e);
  }
});


// ======================================
// CLUB REGISTRATION
// ======================================

r.post('/register-club', registerLimiter, upload.single('image'), limitStrings(accountFieldLimits), async (req, res, next) => {
  let uploadedImage = null;
  let createdUser = null;

  try {
    const {
      name,
      email,
      password,
      clubName,
      lga,
      homeGround,
      phone
    } = req.body;

    const normalizedEmail = email?.toLowerCase().trim();

    if (
      !name?.trim() ||
      !normalizedEmail ||
      !password ||
      !clubName?.trim() ||
      !lga?.trim()
    ) {
      return res.status(400).json({
        message: 'Please complete all required club registration fields.'
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: 'Password must contain at least 8 characters.'
      });
    }

    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      return res.status(400).json({
        message: 'Please provide a valid email address.'
      });
    }

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        message: 'An account with this email already exists.'
      });
    }

    if (req.file) {
      uploadedImage = await uploadImage(req.file.buffer, 'clubs');
    }

    const hash = await bcrypt.hash(password, 12);

    // Club accounts are approved immediately.
    // Dashboard access is controlled separately by subscription payment.
    createdUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hash,
      phone,
      role: 'club',
      status: 'approved'
    });

    const club = await Club.create({
      name: clubName.trim(),
      lga: lga.trim(),
      homeGround,
      contactEmail: normalizedEmail,
      contactPhone: phone,
      manager: createdUser._id,
      logo: uploadedImage?.url || '',
      logoPublicId: uploadedImage?.publicId || '',
      status: 'approved'
    });

    createdUser.club = club._id;
    await createdUser.save();

    // The price is set by the Super Admin, never hardcoded.
    const pricing = await getSubscriptionPricing();

    return res.status(201).json({
      message: `Club account created successfully. Please sign in and pay the ${durationLabel(pricing.durationMonths)} subscription of ${formatNaira(pricing.amountKobo)} to access your dashboard.`,
      clubId: club._id,
      logo: club.logo,
      subscriptionRequired: true,
      subscriptionStatus: 'pending',
      subscriptionAmount: pricing.amount,
      subscriptionDurationMonths: pricing.durationMonths
    });

  } catch (e) {
    if (uploadedImage?.publicId) {
      await deleteImage(uploadedImage.publicId).catch(() => {});
    }

    if (createdUser?._id) {
      await Club.deleteOne({ manager: createdUser._id }).catch(() => {});
      await User.findByIdAndDelete(createdUser._id).catch(() => {});
    }

    next(e);
  }
});


// ======================================
// LOGIN
// ======================================

r.post('/login', loginLimiter, limitStrings({ email: 254, password: MAX_PASSWORD_LENGTH }), async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const normalizedEmail = email?.toLowerCase().trim();

    if (!normalizedEmail || !password || typeof password !== 'string') {
      return res.status(400).json({
        message: 'Email and password are required.'
      });
    }

    const user = await User.findOne({
      email: normalizedEmail
    });

    // Always run bcrypt, even for unknown emails, so response time does
    // not reveal whether an account exists.
    const passwordMatches = await bcrypt.compare(
      password,
      user?.password || DUMMY_PASSWORD_HASH
    );

    if (!user || !passwordMatches) {
      return res.status(401).json({
        message: 'Incorrect email or password.'
      });
    }

    // Only approved accounts can sign in.
    // This applies to Super Admins, LGA Admins and players.
    // Club subscription is checked separately.
    if (user.role !== 'club' && user.status !== 'approved') {
      return res.status(403).json({
        message: 'Your account is awaiting approval or has been rejected.'
      });
    }

    // ======================================
    // LGA ADMIN VALIDATION
    // ======================================

    if (user.role === 'lga_admin' && !user.lga) {
      return res.status(403).json({
        message: 'Your LGA Admin account has no assigned LGA. Contact the Super Administrator.'
      });
    }

    // ======================================
    // CLUB SUBSCRIPTION
    // ======================================

    let clubSubscription = null;

    if (user.role === 'club') {
      const club = user.club
        ? await Club.findById(user.club).select(
            'name lga status subscriptionStatus subscriptionStartDate subscriptionExpiryDate'
          )
        : null;

      if (!club) {
        return res.status(403).json({
          message: 'Your club account is not properly linked. Please contact support.'
        });
      }

      if (club.status === 'rejected') {
        return res.status(403).json({
          message: 'This club has been rejected. Contact tamaulateam@gmail.com for help.'
        });
      }

      const now = new Date();
      const pricing = await getSubscriptionPricing();

      const subscriptionActive =
        club.subscriptionStatus === 'active' &&
        club.subscriptionExpiryDate &&
        new Date(club.subscriptionExpiryDate) > now;

      clubSubscription = {
        status: subscriptionActive
          ? 'active'
          : club.subscriptionStatus || 'pending',
        active: Boolean(subscriptionActive),
        startDate: club.subscriptionStartDate || null,
        expiryDate: club.subscriptionExpiryDate || null,
        amount: pricing.amount,
        durationMonths: pricing.durationMonths,
        renewalRequired: !subscriptionActive
      };
    }

    // ======================================
    // GENERATE JWT
    // ======================================

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is not configured.');
    }

    const token = jwt.sign(
      { id: user._id },
      process.env.JWT_SECRET,
      // Administrators get shorter sessions than clubs and players.
      {
        expiresIn: ['super_admin', 'lga_admin'].includes(user.role) ? '12h' : '7d',
        algorithm: 'HS256'
      }
    );

    // ======================================
    // USER RESPONSE
    // ======================================

    const userResponse = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      club: user.club || null,

      // Only LGA Admin accounts have an assigned LGA.
      lga: user.role === 'lga_admin' ? user.lga : null
    };

    return res.json({
      token,
      user: userResponse,

      ...(user.role === 'club' && {
        subscription: clubSubscription
      })
    });

  } catch (e) {
    next(e);
  }
});

export default r;
