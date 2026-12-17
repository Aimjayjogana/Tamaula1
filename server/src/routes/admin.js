
import { Router } from "express";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

import { protect, allow } from "../middleware/auth.js";
import Club from "../models/Club.js";
import User from "../models/User.js";
import Player from "../models/Player.js";
import Competition from "../models/Competition.js";
import CompetitionRegistration from "../models/CompetitionRegistration.js";
import Match from "../models/Match.js";
import { calculateStandings } from "../utils/standings.js";
import Payment from "../models/Payment.js";
import { parseFormatFields, resolveMatchStage } from "../utils/competitionFormat.js";
import Setting from "../models/Setting.js";
import {
  getPlatformSettings,
  getSubscriptionPricing,
  getDisciplineRules,
} from "../utils/settings.js";
import { allActiveSuspensions } from "../utils/discipline.js";

const r = Router();

r.use(protect, allow("super_admin"));

const validId = (id) => mongoose.Types.ObjectId.isValid(id);

const EVENT_TYPES = [
  "goal",
  "assist",
  "yellow_card",
  "red_card"
];

const MATCH_STATUSES = [
  "scheduled",
  "live",
  "completed",
  "postponed"
];

// ============================================
// MATCH HELPERS
// ============================================

function updateMatchScore(match) {
  let homeScore = 0;
  let awayScore = 0;

  for (const event of match.events) {
    if (event.type !== "goal") continue;

    if (String(event.club) === String(match.homeClub)) {
      homeScore++;
    } else if (String(event.club) === String(match.awayClub)) {
      awayScore++;
    }
  }

  match.homeScore = homeScore;
  match.awayScore = awayScore;
}

async function getPopulatedMatch(id) {
  return Match.findById(id)
    .populate("homeClub", "name logo")
    .populate("awayClub", "name logo")
    .populate("competition", "name season")
    .populate(
      "events.player",
      "fullName username profilePicture jerseyNumber"
    )
    .populate("events.club", "name logo");
}

async function recalculatePlayerStats(playerIds) {
  const ids = [
    ...new Set(
      playerIds.filter(Boolean).map(String)
    )
  ].filter(validId);

  if (!ids.length) return;

  const objectIds = ids.map(
    id => new mongoose.Types.ObjectId(id)
  );

  const matches = await Match.find({
    "events.player": { $in: objectIds }
  }).select("events");

  const totals = new Map();

  for (const id of ids) {
    totals.set(id, {
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0
    });
  }

  for (const match of matches) {
    for (const event of match.events) {
      if (!event.player) continue;

      const stats = totals.get(String(event.player));

      if (!stats) continue;

      if (event.type === "goal") stats.goals++;
      if (event.type === "assist") stats.assists++;
      if (event.type === "yellow_card") stats.yellowCards++;
      if (event.type === "red_card") stats.redCards++;
    }
  }

  await Promise.all(
    [...totals.entries()].map(([playerId, stats]) =>
      Player.findByIdAndUpdate(playerId, {
        $set: {
          "stats.goals": stats.goals,
          "stats.assists": stats.assists,
          "stats.yellowCards": stats.yellowCards,
          "stats.redCards": stats.redCards
        }
      })
    )
  );
}

async function validateEvent({ player, club, type, minute }, match) {
  if (!EVENT_TYPES.includes(type)) {
    return "Invalid event type";
  }

  if (!validId(player)) {
    return "Select a valid player";
  }

  if (!validId(club)) {
    return "Select a valid club";
  }

  if (!Number.isInteger(minute) || minute < 0 || minute > 130) {
    return "Match minute must be between 0 and 130";
  }

  const playingClub =
    String(club) === String(match.homeClub) ||
    String(club) === String(match.awayClub);

  if (!playingClub) {
    return "This club is not playing in this match";
  }

  const selectedPlayer = await Player.findOne({
    _id: player,
    club,
    status: "approved"
  });

  if (!selectedPlayer) {
    return "Player not found, not approved, or not registered with this club";
  }

  return null;
}

// ============================================
// ADMIN SUMMARY
// ============================================

r.get("/summary", async (req, res, next) => {
  try {
    const [
      clubs,
      players,
      competitions,
      matches,
      pendingClubs,
      pendingEntries
    ] = await Promise.all([
      Club.countDocuments({ status: "approved" }),
      Player.countDocuments({ status: "approved" }),
      Competition.countDocuments(),
      Match.countDocuments(),
      Club.countDocuments({ status: "pending" }),
      CompetitionRegistration.countDocuments({ status: "pending" })
    ]);

    res.json({
      clubs,
      players,
      competitions,
      matches,
      pendingClubs,
      pendingEntries
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// LGA ADMIN ACCOUNT MANAGEMENT
// SUPER ADMIN ONLY
// ============================================

// GET /api/admin/lga-admins
// List all LGA Admin accounts

r.get("/lga-admins", async (req, res, next) => {
  try {
    const admins = await User.find({
      role: "lga_admin"
    })
      .select("-password")
      .sort({ createdAt: -1 })
      .lean();

    res.json(admins);
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/lga-admins
// Create a new LGA Admin account

r.post("/lga-admins", async (req, res, next) => {
  try {
    const { name, email, password, lga } = req.body;

    const normalizedName = name?.trim();
    const normalizedEmail = email?.toLowerCase().trim();
    const normalizedLga = lga?.trim();

    if (
      !normalizedName ||
      !normalizedEmail ||
      !password ||
      !normalizedLga
    ) {
      return res.status(400).json({
        message: "Name, email, password and LGA are required."
      });
    }

    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        message: "Password must contain at least 8 characters."
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        message: "Please provide a valid email address."
      });
    }

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        message: "An account with this email already exists."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const admin = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      password: hashedPassword,
      role: "lga_admin",
      lga: normalizedLga,
      status: "approved"
    });

    return res.status(201).json({
      message: `${normalizedLga} LGA Admin account created successfully.`,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        lga: admin.lga,
        status: admin.status,
        createdAt: admin.createdAt
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "An account with this email already exists."
      });
    }

    next(error);
  }
});

// ============================================
// PENDING CLUB APPLICATIONS
// ============================================

r.get("/pending-clubs", async (req, res, next) => {
  try {
    const clubs = await Club.find({ status: "pending" })
      .populate("manager", "name email")
      .sort("-createdAt");

    res.json(clubs);
  } catch (error) {
    next(error);
  }
});

// ============================================
// CLUB APPROVAL
// ============================================

r.patch("/clubs/:id/decision", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!validId(id)) {
      return res.status(400).json({
        message: "Invalid club ID"
      });
    }

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({
        message: "Invalid decision"
      });
    }

    const club = await Club.findById(id);

    if (!club) {
      return res.status(404).json({
        message: "Club not found"
      });
    }

    club.status = status;
    await club.save();

    if (club.manager) {
      await User.findByIdAndUpdate(club.manager, { status });
    }

    res.json({
      message: `Club ${status} successfully`,
      club
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// PENDING COMPETITION ENTRIES
// ============================================

r.get("/pending-competition-entries", async (req, res, next) => {
  try {
    const entries = await CompetitionRegistration.find({
      status: "pending"
    })
      .populate("club", "name logo lga")
      .populate("competition", "name season")
      .sort("-createdAt");

    res.json(entries);
  } catch (error) {
    next(error);
  }
});

// ============================================
// COMPETITION ENTRY DECISION
// ============================================

r.patch("/competition-entries/:id/decision", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!validId(id)) {
      return res.status(400).json({
        message: "Invalid application ID"
      });
    }

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({
        message: "Invalid decision"
      });
    }

    const entry = await CompetitionRegistration.findByIdAndUpdate(
      id,
      { status },
      { new: true, runValidators: true }
    )
      .populate("club", "name logo")
      .populate("competition", "name season");

    if (!entry) {
      return res.status(404).json({
        message: "Competition application not found"
      });
    }

    res.json({
      message: `Competition application ${status}`,
      entry
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// CREATE COMPETITION
// ============================================

r.post("/competitions", async (req, res, next) => {
  try {
    const {
      name,
      season,
      description,
      startDate,
      endDate,
      registrationDeadline,
      registrationFee,
      status
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        message: "Competition name is required"
      });
    }

    // Registration fee is entered in naira. 0 means free registration.
    const fee = Number(registrationFee ?? 0);

    if (!Number.isFinite(fee) || fee < 0) {
      return res.status(400).json({
        message: "Registration fee must be zero or a positive amount"
      });
    }

    if (status && !["draft", "active", "completed"].includes(status)) {
      return res.status(400).json({
        message: "Invalid competition status"
      });
    }

    if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
      return res.status(400).json({
        message: "End date cannot be before start date"
      });
    }

    const { fields: formatFields, error: formatError } = parseFormatFields(req.body);

    if (formatError) {
      return res.status(400).json({ message: formatError });
    }

    const competition = await Competition.create({
      ...formatFields,
      name: name.trim(),
      season,
      description,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      registrationDeadline: registrationDeadline || undefined,
      registrationFee: Math.round(fee * 100) / 100,
      status: status || "draft",
      createdBy: req.user._id
    });

    res.status(201).json({
      message: "Competition created successfully",
      competition
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// GET ALL ADMIN MATCHES
// GET /api/admin/matches
// ============================================

r.get("/matches", async (req, res, next) => {
  try {
    const matches = await Match.find()
      .populate("homeClub", "name logo")
      .populate("awayClub", "name logo")
      .populate("competition", "name season")
      .populate("events.player", "fullName jerseyNumber")
      .sort({ kickoff: -1 });

    res.json(matches);
  } catch (error) {
    next(error);
  }
});

// ============================================
// GET ONE MATCH WITH EVENTS
// GET /api/admin/matches/:id
// ============================================

r.get("/matches/:id", async (req, res, next) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid match ID"
      });
    }

    const match = await getPopulatedMatch(req.params.id);

    if (!match) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    res.json(match);
  } catch (error) {
    next(error);
  }
});

// ============================================
// CREATE FIXTURE
// ============================================

r.post("/matches", async (req, res, next) => {
  try {
    const {
      competition,
      homeClub,
      awayClub,
      kickoff,
      venue,
      round
    } = req.body;

    if (!competition || !homeClub || !awayClub || !kickoff) {
      return res.status(400).json({
        message: "Competition, both clubs and kickoff are required"
      });
    }

    if (![competition, homeClub, awayClub].every(validId)) {
      return res.status(400).json({
        message: "One or more selected records are invalid"
      });
    }

    if (String(homeClub) === String(awayClub)) {
      return res.status(400).json({
        message: "A club cannot play against itself"
      });
    }

    const kickoffDate = new Date(kickoff);

    if (Number.isNaN(kickoffDate.getTime())) {
      return res.status(400).json({
        message: "Invalid kickoff date"
      });
    }

    const [competitionRecord, home, away] = await Promise.all([
      Competition.findById(competition),
      Club.findById(homeClub),
      Club.findById(awayClub)
    ]);

    if (!competitionRecord) {
      return res.status(404).json({
        message: "Competition not found"
      });
    }

    if (!home || !away) {
      return res.status(404).json({
        message: "One or both clubs were not found"
      });
    }

    if (home.status !== "approved" || away.status !== "approved") {
      return res.status(400).json({
        message: "Only approved clubs can be scheduled"
      });
    }

    const { stage, group } = resolveMatchStage(competitionRecord, req.body);

    const match = await Match.create({
      competition,
      homeClub,
      awayClub,
      kickoff: kickoffDate,
      venue,
      round,
      stage,
      group
    });

    res.status(201).json({
      message: "Fixture created successfully",
      match: await getPopulatedMatch(match._id)
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// UPDATE MATCH STATUS
// PATCH /api/admin/matches/:id/status
// ============================================

r.patch("/matches/:id/status", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!validId(id)) {
      return res.status(400).json({
        message: "Invalid match ID"
      });
    }

    if (!MATCH_STATUSES.includes(status)) {
      return res.status(400).json({
        message: "Invalid match status"
      });
    }

    const match = await Match.findById(id);

    if (!match) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    match.status = status;

    await match.save();

    res.json({
      message: "Match status updated successfully",
      match: await getPopulatedMatch(id)
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// ADD MATCH EVENT
// POST /api/admin/matches/:id/events
// ============================================

r.post("/matches/:id/events", async (req, res, next) => {
  try {
    const { player, club, type, minute, notes } = req.body;

    const match = await Match.findById(req.params.id);

    if (!match) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    const validationError = await validateEvent(
      { player, club, type, minute },
      match
    );

    if (validationError) {
      return res.status(400).json({
        message: validationError
      });
    }

    match.events.push({
      player,
      club,
      type,
      minute,
      notes: notes || ""
    });

    updateMatchScore(match);

    await match.save();

    await recalculatePlayerStats([player]);

    res.status(201).json({
      message: "Match event recorded successfully",
      match: await getPopulatedMatch(match._id)
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// EDIT MATCH EVENT
// PATCH /api/admin/matches/:id/events/:eventId
// ============================================

r.patch("/matches/:id/events/:eventId", async (req, res, next) => {
  try {
    const match = await Match.findById(req.params.id);

    if (!match) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    const event = match.events.id(req.params.eventId);

    if (!event) {
      return res.status(404).json({
        message: "Match event not found"
      });
    }

    const oldPlayerId = event.player
      ? String(event.player)
      : null;

    const updatedData = {
      player: req.body.player ?? String(event.player),
      club: req.body.club ?? String(event.club),
      type: req.body.type ?? event.type,
      minute: req.body.minute ?? event.minute,
      notes: req.body.notes ?? event.notes
    };

    const validationError = await validateEvent(updatedData, match);

    if (validationError) {
      return res.status(400).json({
        message: validationError
      });
    }

    event.player = updatedData.player;
    event.club = updatedData.club;
    event.type = updatedData.type;
    event.minute = updatedData.minute;
    event.notes = updatedData.notes;

    updateMatchScore(match);

    await match.save();

    await recalculatePlayerStats([
      oldPlayerId,
      updatedData.player
    ]);

    res.json({
      message: "Match event updated successfully",
      match: await getPopulatedMatch(match._id)
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// DELETE MATCH EVENT
// DELETE /api/admin/matches/:id/events/:eventId
// ============================================

r.delete("/matches/:id/events/:eventId", async (req, res, next) => {
  try {
    const match = await Match.findById(req.params.id);

    if (!match) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    const event = match.events.id(req.params.eventId);

    if (!event) {
      return res.status(404).json({
        message: "Match event not found"
      });
    }

    const playerId = event.player
      ? String(event.player)
      : null;

    event.deleteOne();

    updateMatchScore(match);

    await match.save();

    if (playerId) {
      await recalculatePlayerStats([playerId]);
    }

    res.json({
      message: "Match event deleted successfully",
      match: await getPopulatedMatch(match._id)
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// COMPLETE MATCH
// PATCH /api/admin/matches/:id/complete
// ============================================

r.patch("/matches/:id/complete", async (req, res, next) => {
  try {
    const match = await Match.findById(req.params.id);

    if (!match) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    updateMatchScore(match);

    // Knockout matches cannot end level: a penalty result is required.
    if (
      match.stage === "knockout" &&
      match.homeScore === match.awayScore &&
      (match.homePenalties === null ||
        match.homePenalties === undefined ||
        match.homePenalties === match.awayPenalties)
    ) {
      return res.status(400).json({
        message:
          "This knockout match is level. Record the penalty shoot-out result before completing it."
      });
    }

    match.status = "completed";

    await match.save();

    const standings = await calculateStandings(match.competition);

    res.json({
      message: "Match completed successfully",
      match: await getPopulatedMatch(match._id),
      standings
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// LEGACY MANUAL SCORE UPDATE
// ============================================

r.patch("/matches/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { homeScore, awayScore, status } = req.body;

    if (!validId(id)) {
      return res.status(400).json({
        message: "Invalid match ID"
      });
    }

    const update = {};

    if (homeScore !== undefined) {
      if (!Number.isInteger(homeScore) || homeScore < 0) {
        return res.status(400).json({
          message: "Home score must be a non-negative whole number"
        });
      }

      update.homeScore = homeScore;
    }

    if (awayScore !== undefined) {
      if (!Number.isInteger(awayScore) || awayScore < 0) {
        return res.status(400).json({
          message: "Away score must be a non-negative whole number"
        });
      }

      update.awayScore = awayScore;
    }

    if (status !== undefined) {
      if (!MATCH_STATUSES.includes(status)) {
        return res.status(400).json({
          message: "Invalid match status"
        });
      }

      update.status = status;
    }

    if (!Object.keys(update).length) {
      return res.status(400).json({
        message: "No valid match updates were provided"
      });
    }

    const match = await Match.findByIdAndUpdate(
      id,
      update,
      { new: true, runValidators: true }
    );

    if (!match) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    res.json({
      message: "Match updated successfully",
      match: await getPopulatedMatch(id)
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// SUBSCRIPTION PRICING (SUPER ADMIN)
// The yearly club subscription price lives in the database.
// Changing it here takes effect immediately, with no code change
// and no redeploy. Payments already in progress keep the price
// they were created with.
// ============================================

const MIN_SUBSCRIPTION_NAIRA = 100;
const MAX_SUBSCRIPTION_NAIRA = 1000000;

async function buildSubscriptionSettingsResponse() {
  const [settings, pricing, activeClubs, revenue] = await Promise.all([
    getPlatformSettings(),
    getSubscriptionPricing(),
    Club.countDocuments({
      subscriptionStatus: "active",
      subscriptionExpiryDate: { $gt: new Date() },
    }),
    Payment.aggregate([
      {
        $match: {
          purpose: { $in: ["subscription", null] },
          status: "success",
        },
      },
      {
        $group: {
          _id: null,
          totalKobo: { $sum: "$amount" },
          count: { $sum: 1 },
          manualCount: { $sum: { $cond: [{ $eq: ["$provider", "manual"] }, 1, 0] } },
          manualKobo: { $sum: { $cond: [{ $eq: ["$provider", "manual"] }, "$amount", 0] } },
        },
      },
    ]),
  ]);

  const history = [...(settings.priceHistory || [])]
    .sort((a, b) => new Date(b.changedAt) - new Date(a.changedAt))
    .slice(0, 20)
    .map((entry) => ({
      previousAmount: entry.previousAmountKobo / 100,
      newAmount: entry.newAmountKobo / 100,
      previousDurationMonths: entry.previousDurationMonths,
      newDurationMonths: entry.newDurationMonths,
      changedByName: entry.changedByName,
      note: entry.note,
      changedAt: entry.changedAt,
    }));

  return {
    pricing: {
      amount: pricing.amount,
      amountKobo: pricing.amountKobo,
      durationMonths: pricing.durationMonths,
      currency: pricing.currency,
      updatedAt: settings.updatedAt,
      limits: {
        minAmount: MIN_SUBSCRIPTION_NAIRA,
        maxAmount: MAX_SUBSCRIPTION_NAIRA,
      },
    },
    stats: {
      activeSubscribers: activeClubs,
      successfulPayments: revenue[0]?.count || 0,
      totalCollected: (revenue[0]?.totalKobo || 0) / 100,
      manualPayments: revenue[0]?.manualCount || 0,
      manualCollected: (revenue[0]?.manualKobo || 0) / 100,
    },
    history,
  };
}

r.get("/settings/subscription", async (req, res, next) => {
  try {
    res.json(await buildSubscriptionSettingsResponse());
  } catch (error) {
    next(error);
  }
});

r.put("/settings/subscription", async (req, res, next) => {
  try {
    const { amount, durationMonths, note } = req.body || {};

    const nairaAmount = Number(amount);

    if (
      amount === undefined ||
      amount === null ||
      amount === "" ||
      !Number.isFinite(nairaAmount)
    ) {
      return res.status(400).json({
        message: "Enter a valid subscription price in naira.",
      });
    }

    if (
      nairaAmount < MIN_SUBSCRIPTION_NAIRA ||
      nairaAmount > MAX_SUBSCRIPTION_NAIRA
    ) {
      return res.status(400).json({
        message: `The subscription price must be between \u20A6${MIN_SUBSCRIPTION_NAIRA.toLocaleString(
          "en-NG"
        )} and \u20A6${MAX_SUBSCRIPTION_NAIRA.toLocaleString("en-NG")}.`,
      });
    }

    // Prevent floating point surprises: at most 2 decimal places.
    const amountKobo = Math.round(nairaAmount * 100);

    if (Math.abs(amountKobo / 100 - nairaAmount) > 1e-9) {
      return res.status(400).json({
        message: "The subscription price can have at most 2 decimal places.",
      });
    }

    const settings = await getPlatformSettings();

    const months =
      durationMonths === undefined ||
      durationMonths === null ||
      durationMonths === ""
        ? settings.subscription.durationMonths
        : Number(durationMonths);

    if (!Number.isInteger(months) || months < 1 || months > 36) {
      return res.status(400).json({
        message: "Subscription duration must be a whole number of months from 1 to 36.",
      });
    }

    const cleanNote = String(note || "").trim().slice(0, 300);

    const unchanged =
      settings.subscription.amountKobo === amountKobo &&
      settings.subscription.durationMonths === months;

    if (unchanged) {
      return res.status(400).json({
        message: "That is already the current subscription price and duration.",
      });
    }

    await Setting.updateOne(
      { _id: settings._id },
      {
        $set: {
          "subscription.amountKobo": amountKobo,
          "subscription.durationMonths": months,
          updatedBy: req.user._id,
        },
        $push: {
          priceHistory: {
            $each: [
              {
                previousAmountKobo: settings.subscription.amountKobo,
                newAmountKobo: amountKobo,
                previousDurationMonths: settings.subscription.durationMonths,
                newDurationMonths: months,
                changedBy: req.user._id,
                changedByName: req.user.name || req.user.email,
                note: cleanNote,
                changedAt: new Date(),
              },
            ],
            $slice: -50,
          },
        },
      },
      { runValidators: true }
    );

    res.json({
      message: "Subscription pricing updated. New club payments will use this price immediately.",
      ...(await buildSubscriptionSettingsResponse()),
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// DISCIPLINE RULES (SUPER ADMIN)
// Controls automatic suspensions. Bans are calculated from recorded
// cards, so changing a rule applies to all competitions immediately.
// ============================================

r.get("/settings/discipline", async (req, res, next) => {
  try {
    res.json({ rules: await getDisciplineRules() });
  } catch (error) {
    next(error);
  }
});

r.put("/settings/discipline", async (req, res, next) => {
  try {
    const body = req.body || {};
    const toInt = value => (typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : NaN);

    const next_ = {
      enabled: body.enabled === undefined ? undefined : Boolean(body.enabled),
      yellowCardsForSuspension: toInt(body.yellowCardsForSuspension),
      yellowSuspensionMatches: toInt(body.yellowSuspensionMatches),
      redCardSuspensionMatches: toInt(body.redCardSuspensionMatches),
    };

    const limits = [
      ["yellowCardsForSuspension", 1, 10, "Yellow cards before a ban"],
      ["yellowSuspensionMatches", 1, 5, "Yellow card ban length"],
      ["redCardSuspensionMatches", 1, 10, "Red card ban length"],
    ];

    for (const [key, min, max, label] of limits) {
      const value = next_[key];

      if (!Number.isInteger(value) || value < min || value > max) {
        return res.status(400).json({
          message: `${label} must be a whole number from ${min} to ${max}.`,
        });
      }
    }

    const settings = await getPlatformSettings();

    await Setting.updateOne(
      { _id: settings._id },
      {
        $set: {
          "discipline.enabled": next_.enabled === undefined ? true : next_.enabled,
          "discipline.yellowCardsForSuspension": next_.yellowCardsForSuspension,
          "discipline.yellowSuspensionMatches": next_.yellowSuspensionMatches,
          "discipline.redCardSuspensionMatches": next_.redCardSuspensionMatches,
          updatedBy: req.user._id,
        },
      },
      { runValidators: true }
    );

    res.json({
      message: "Discipline rules updated. Suspensions now follow the new rules.",
      rules: await getDisciplineRules(),
    });
  } catch (error) {
    next(error);
  }
});

r.get("/discipline/suspensions", async (req, res, next) => {
  try {
    res.json({ suspensions: await allActiveSuspensions() });
  } catch (error) {
    next(error);
  }
});

r.get("/subscription-payments", async (req, res, next) => {
  try {
    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 25, 1),
      100
    );

    const payments = await Payment.find({
      purpose: { $in: ["subscription", null] },
    })
      .populate("club", "name lga logo")
      .sort({ createdAt: -1 })
      .limit(limit);

    res.json({
      payments: payments.map((payment) => ({
        id: payment._id,
        reference: payment.reference,
        provider: payment.provider || "paystack",
        method: payment.manualMethod || null,
        recordedByName: payment.recordedByName || null,
        note: payment.note || "",
        reversalReason: payment.reversalReason || null,
        club: payment.club
          ? { _id: payment.club._id, id: payment.club._id, name: payment.club.name, lga: payment.club.lga, logo: payment.club.logo || '' }
          : null,
        amount: payment.amount / 100,
        currency: payment.currency,
        status: payment.status,
        paidAt: payment.paidAt,
        createdAt: payment.createdAt,
        subscriptionExpiryDate: payment.subscriptionExpiryDate,
      })),
    });
  } catch (error) {
    next(error);
  }
});


export default r;
