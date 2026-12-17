
import { Router } from "express";
import mongoose from "mongoose";

import { protect } from "../middleware/auth.js";
import { requireLgaAdmin } from "../middleware/lgaAdmin.js";

import Club from "../models/Club.js";
import Player from "../models/Player.js";
import Competition from "../models/Competition.js";
import Match from "../models/Match.js";
import PlayerCallUp from "../models/PlayerCallUp.js";
import { parseFormatFields, resolveMatchStage } from "../utils/competitionFormat.js";

const r = Router();

// All routes require an authenticated LGA Admin.
r.use(protect, requireLgaAdmin);

// Always use the LGA assigned to the logged-in admin.
function getAdminLga(req) {
  return String(req.user.lga).trim();
}

// ======================================
// DASHBOARD OVERVIEW
// ======================================

r.get("/summary", async (req, res) => {
  try {
    const lga = getAdminLga(req);

    const clubs = await Club.find({ lga }).select("_id");
    const clubIds = clubs.map((club) => club._id);

    const competitions = await Competition.find({
      scope: "LGA",
      lga
    }).select("_id");

    const competitionIds = competitions.map(
      (competition) => competition._id
    );

    const [
      totalClubs,
      approvedClubs,
      pendingClubs,
      totalPlayers,
      totalCompetitions,
      activeCompetitions,
      totalMatches,
      activeCallUps
    ] = await Promise.all([
      Club.countDocuments({ lga }),
      Club.countDocuments({ lga, status: "approved" }),
      Club.countDocuments({ lga, status: "pending" }),
      Player.countDocuments({ club: { $in: clubIds } }),
      Competition.countDocuments({ scope: "LGA", lga }),
      Competition.countDocuments({
        scope: "LGA",
        lga,
        status: "active"
      }),
      Match.countDocuments({
        competition: { $in: competitionIds }
      }),
      PlayerCallUp.countDocuments({
        lga,
        status: "active"
      })
    ]);

    return res.json({
      lga,
      statistics: {
        totalClubs,
        approvedClubs,
        pendingClubs,
        totalPlayers,
        totalCompetitions,
        activeCompetitions,
        totalMatches,
        activeCallUps
      }
    });
  } catch (error) {
    console.error("LGA dashboard summary error:", error);
    return res.status(500).json({
      message: "Unable to load LGA dashboard statistics."
    });
  }
});

// ======================================
// CLUBS
// LGA Admin can view clubs only.
// Club approval belongs to Super Admin.
// ======================================

r.get("/clubs", async (req, res) => {
  try {
    const clubs = await Club.find({
      lga: getAdminLga(req)
    })
      .select("-__v")
      .sort({ createdAt: -1 });

    return res.json({ clubs });
  } catch (error) {
    console.error("LGA clubs error:", error);
    return res.status(500).json({
      message: "Unable to load clubs."
    });
  }
});

// ======================================
// PLAYERS
// ======================================

r.get("/players", async (req, res) => {
  try {
    const clubs = await Club.find({
      lga: getAdminLga(req)
    }).select("_id");

    const clubIds = clubs.map((club) => club._id);

    const players = await Player.find({
      club: { $in: clubIds }
    })
      .populate("club", "name lga logo")
      .sort({ createdAt: -1 });

    return res.json({ players });
  } catch (error) {
    console.error("LGA players error:", error);
    return res.status(500).json({
      message: "Unable to load players."
    });
  }
});

// ======================================
// COMPETITIONS
// ======================================

// List competitions belonging to this LGA.
r.get("/competitions", async (req, res) => {
  try {
    const competitions = await Competition.find({
      scope: "LGA",
      lga: getAdminLga(req)
    })
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 });

    return res.json({ competitions });
  } catch (error) {
    console.error("LGA competitions error:", error);
    return res.status(500).json({
      message: "Unable to load competitions."
    });
  }
});

// Create an LGA competition.
r.post("/competitions", async (req, res) => {
  try {
    const {
      name,
      description,
      season,
      startDate,
      endDate,
      registrationDeadline,
      registrationFee,
      eligibility
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({
        message: "Competition name is required."
      });
    }

    const fee = Number(registrationFee ?? 0);

    if (!Number.isFinite(fee) || fee < 0) {
      return res.status(400).json({
        message: "Registration fee must be a valid amount of zero or more."
      });
    }

    const dates = {
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
      registrationDeadline: registrationDeadline
        ? new Date(registrationDeadline)
        : null
    };

    for (const [field, value] of Object.entries(dates)) {
      if (value && Number.isNaN(value.getTime())) {
        return res.status(400).json({
          message: `${field} is not a valid date.`
        });
      }
    }

    if (
      dates.startDate &&
      dates.endDate &&
      dates.endDate < dates.startDate
    ) {
      return res.status(400).json({
        message: "End date cannot be earlier than start date."
      });
    }

    if (
      dates.registrationDeadline &&
      dates.startDate &&
      dates.registrationDeadline > dates.startDate
    ) {
      return res.status(400).json({
        message: "Registration deadline cannot be after the competition start date."
      });
    }

    const { fields: formatFields, error: formatError } = parseFormatFields(req.body);

    if (formatError) {
      return res.status(400).json({ message: formatError });
    }

    const competition = await Competition.create({
      ...formatFields,
      name: String(name).trim(),
      description: description || "",
      season: season || "",
      ...dates,
      registrationFee: fee,
      currency: "NGN",
      scope: "LGA",
      lga: getAdminLga(req),
      status: "draft",
      eligibility: {
        approvedClubsOnly:
          eligibility?.approvedClubsOnly !== false,
        activeSubscriptionRequired:
          eligibility?.activeSubscriptionRequired !== false
      },
      createdBy: req.user._id
    });

    return res.status(201).json({
      message: "LGA competition created successfully.",
      competition
    });
  } catch (error) {
    console.error("LGA competition creation error:", error);
    return res.status(500).json({
      message: "Unable to create competition."
    });
  }
});

// ======================================
// MATCH MANAGEMENT
// ======================================

// List matches belonging to this LGA's competitions.
r.get("/matches", async (req, res) => {
  try {
    const competitions = await Competition.find({
      scope: "LGA",
      lga: getAdminLga(req)
    }).select("_id");

    const competitionIds = competitions.map(
      (competition) => competition._id
    );

    const matches = await Match.find({
      competition: { $in: competitionIds }
    })
      .populate("competition", "name season scope lga")
      .populate("homeClub", "name logo lga")
      .populate("awayClub", "name logo lga")
      .populate("events.player", "fullName jerseyNumber")
      .sort({ kickoff: 1 });

    return res.json({ matches });
  } catch (error) {
    console.error("LGA matches error:", error);
    return res.status(500).json({
      message: "Unable to load LGA matches."
    });
  }
});

// Create a match between two approved clubs in this LGA.
r.post("/matches", async (req, res) => {
  try {
    const {
      competition,
      homeClub,
      awayClub,
      kickoff,
      venue,
      round
    } = req.body;

    if (
      !mongoose.isValidObjectId(competition) ||
      !mongoose.isValidObjectId(homeClub) ||
      !mongoose.isValidObjectId(awayClub)
    ) {
      return res.status(400).json({
        message: "Invalid competition or club selection."
      });
    }

    if (String(homeClub) === String(awayClub)) {
      return res.status(400).json({
        message: "A club cannot play against itself."
      });
    }

    const selectedCompetition = await Competition.findOne({
      _id: competition,
      scope: "LGA",
      lga: getAdminLga(req)
    });

    if (!selectedCompetition) {
      return res.status(403).json({
        message: "You cannot create matches for this competition."
      });
    }

    const clubs = await Club.find({
      _id: { $in: [homeClub, awayClub] },
      lga: getAdminLga(req),
      status: "approved"
    }).select("_id");

    if (clubs.length !== 2) {
      return res.status(403).json({
        message: "Both clubs must be approved clubs in your LGA."
      });
    }

    let matchKickoff = null;

    if (kickoff) {
      matchKickoff = new Date(kickoff);

      if (Number.isNaN(matchKickoff.getTime())) {
        return res.status(400).json({
          message: "Invalid match kickoff date."
        });
      }
    }

    const { stage, group } = resolveMatchStage(selectedCompetition, req.body);

    const match = await Match.create({
      competition: selectedCompetition._id,
      homeClub,
      awayClub,
      kickoff: matchKickoff,
      venue: venue || "",
      round: round || "",
      stage,
      group,
      status: "scheduled",
      homeScore: 0,
      awayScore: 0
    });

    const populatedMatch = await Match.findById(match._id)
      .populate("competition", "name season scope lga")
      .populate("homeClub", "name logo lga")
      .populate("awayClub", "name logo lga");

    return res.status(201).json({
      message: "LGA match created successfully.",
      match: populatedMatch
    });
  } catch (error) {
    console.error("LGA match creation error:", error);
    return res.status(500).json({
      message: "Unable to create match."
    });
  }
});

// ======================================
// PLAYER CALL-UPS
// Temporary LGA squad selection.
// Does not transfer the player.
// ======================================

// List call-ups belonging to this LGA.
r.get("/call-ups", async (req, res) => {
  try {
    const callUps = await PlayerCallUp.find({
      lga: getAdminLga(req)
    })
      .populate("player")
      .populate("originalClub", "name logo lga")
      .populate("selectedBy", "name email")
      .sort({ createdAt: -1 });

    return res.json({ callUps });
  } catch (error) {
    console.error("LGA call-ups error:", error);
    return res.status(500).json({
      message: "Unable to load player call-ups."
    });
  }
});

// Select a player for an LGA squad.
r.post("/call-ups", async (req, res) => {
  try {
    const {
      player,
      squadName,
      category,
      startDate,
      endDate,
      notes
    } = req.body;

    if (!mongoose.isValidObjectId(player)) {
      return res.status(400).json({
        message: "A valid player must be selected."
      });
    }

    if (!squadName || !String(squadName).trim()) {
      return res.status(400).json({
        message: "Squad name is required."
      });
    }

    const clubs = await Club.find({
      lga: getAdminLga(req)
    }).select("_id");

    const clubIds = clubs.map((club) => club._id);

    const selectedPlayer = await Player.findOne({
      _id: player,
      club: { $in: clubIds }
    });

    if (!selectedPlayer) {
      return res.status(403).json({
        message: "This player does not belong to a club in your LGA."
      });
    }

    const dates = {
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null
    };

    for (const [field, value] of Object.entries(dates)) {
      if (value && Number.isNaN(value.getTime())) {
        return res.status(400).json({
          message: `${field} is not a valid date.`
        });
      }
    }

    if (
      dates.startDate &&
      dates.endDate &&
      dates.endDate < dates.startDate
    ) {
      return res.status(400).json({
        message: "End date cannot be earlier than start date."
      });
    }

    const callUp = await PlayerCallUp.create({
      player: selectedPlayer._id,
      originalClub: selectedPlayer.club,
      lga: getAdminLga(req),
      category: category || "Senior",
      squadName: String(squadName).trim(),
      selectedBy: req.user._id,
      ...dates,
      notes: notes || "",
      status: "active"
    });

    const populatedCallUp = await PlayerCallUp.findById(callUp._id)
      .populate("player")
      .populate("originalClub", "name logo lga")
      .populate("selectedBy", "name email");

    return res.status(201).json({
      message: "Player successfully selected for the LGA squad.",
      callUp: populatedCallUp
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "This player already has an active call-up."
      });
    }

    console.error("Create player call-up error:", error);
    return res.status(500).json({
      message: "Unable to create player call-up."
    });
  }
});

// Release a player from an active LGA call-up.
r.patch("/call-ups/:id/release", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid call-up ID."
      });
    }

    const callUp = await PlayerCallUp.findOne({
      _id: req.params.id,
      lga: getAdminLga(req),
      status: "active"
    });

    if (!callUp) {
      return res.status(404).json({
        message: "Active call-up not found in your LGA."
      });
    }

    callUp.status = "released";
    callUp.releasedAt = new Date();
    callUp.releaseNotes = req.body.releaseNotes || "";

    await callUp.save();

    return res.json({
      message: "Player released from the LGA squad successfully.",
      callUp
    });
  } catch (error) {
    console.error("Release player call-up error:", error);
    return res.status(500).json({
      message: "Unable to release player."
    });
  }
});

export default r;