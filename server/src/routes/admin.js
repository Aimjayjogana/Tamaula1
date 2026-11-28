
import { Router } from "express";
import mongoose from "mongoose";

import { protect, allow } from "../middleware/auth.js";
import Club from "../models/Club.js";
import User from "../models/User.js";
import Player from "../models/Player.js";
import Competition from "../models/Competition.js";
import CompetitionRegistration from "../models/CompetitionRegistration.js";
import Match from "../models/Match.js";
import { calculateStandings } from "../utils/standings.js";

const r = Router();

r.use(protect, allow("admin"));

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
      return res.status(400).json({ message: "Invalid club ID" });
    }

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({ message: "Invalid decision" });
    }

    const club = await Club.findById(id);

    if (!club) {
      return res.status(404).json({ message: "Club not found" });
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
      status
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        message: "Competition name is required"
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

    const competition = await Competition.create({
      name: name.trim(),
      season,
      description,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      registrationDeadline: registrationDeadline || undefined,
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

    const match = await Match.create({
      competition,
      homeClub,
      awayClub,
      kickoff: kickoffDate,
      venue,
      round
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

export default r;
