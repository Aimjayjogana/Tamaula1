import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import User from '../models/User.js';
import Club from '../models/Club.js';
import Player from '../models/Player.js';

import upload from '../middleware/upload.js';
import { uploadImage, deleteImage } from '../utils/uploadImage.js';

const r = Router();

// ======================================
// PLAYER REGISTRATION
// ======================================

r.post('/register-player', upload.single('image'), async (req, res, next) => {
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

    if (
      !name || !email || !password || !fullName ||
      !dateOfBirth || !gender || !jerseyNumber || !club || !lga
    ) {
      return res.status(400).json({
        message: 'Please complete all required player registration fields.'
      });
    }

    if (!mongoose.Types.ObjectId.isValid(club)) {
      return res.status(400).json({
        message: 'Please select a valid club.'
      });
    }

    const birthDate = new Date(dateOfBirth);

    if (Number.isNaN(birthDate.getTime()) || birthDate >= new Date()) {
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

    // Only allow players to select an approved club in their chosen LGA.
    const selectedClub = await Club.findOne({
      _id: club,
      lga: lga,
      status: 'approved'
    });

    if (!selectedClub) {
      return res.status(400).json({
        message: 'The selected club is not available in this LGA.'
      });
    }

    const existingUser = await User.findOne({
      email: email.toLowerCase()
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
      name,
      email: email.toLowerCase(),
      password: hash,
      phone,
      role: 'player'
    });

    const player = await Player.create({
      user: createdUser._id,
      fullName,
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
      await User.findByIdAndDelete(createdUser._id).catch(() => {});
    }

    next(e);
  }
});


// ======================================
// CLUB REGISTRATION
// ======================================

r.post('/register-club', upload.single('image'), async (req, res, next) => {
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

    if (!name || !email || !password || !clubName || !lga) {
      return res.status(400).json({
        message: 'Please complete all required club registration fields.'
      });
    }

    const existingUser = await User.findOne({
      email: email.toLowerCase()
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

    createdUser = await User.create({
      name,
      email: email.toLowerCase(),
      password: hash,
      phone,
      role: 'club',
      status: 'pending'
    });

    const club = await Club.create({
      name: clubName,
      lga,
      homeGround,
      contactEmail: email.toLowerCase(),
      contactPhone: phone,
      manager: createdUser._id,
      logo: uploadedImage?.url || '',
      logoPublicId: uploadedImage?.publicId || '',
      status: 'pending'
    });

    createdUser.club = club._id;
    await createdUser.save();

    return res.status(201).json({
      message: 'Club registration submitted for admin approval.',
      clubId: club._id,
      logo: club.logo
    });

  } catch (e) {
    if (uploadedImage?.publicId) {
      await deleteImage(uploadedImage.publicId).catch(() => {});
    }

    if (createdUser?._id) {
      await User.findByIdAndDelete(createdUser._id).catch(() => {});
    }

    next(e);
  }
});


// ======================================
// LOGIN
// ======================================

r.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({
      email: email?.toLowerCase()
    });

    if (
      !user ||
      !(await bcrypt.compare(password || '', user.password))
    ) {
      return res.status(401).json({
        message: 'Incorrect email or password.'
      });
    }

    if (user.status !== 'approved') {
      return res.status(403).json({
        message: 'Your account is awaiting approval or has been rejected.'
      });
    }

    const token = jwt.sign(
      { id: user._id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        club: user.club
      }
    });

  } catch (e) {
    next(e);
  }
});

export default r;