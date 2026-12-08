import express from "express";
import crypto from "crypto";

import { protect } from "../middleware/auth.js";
import User from "../models/User.js";
import Club from "../models/Club.js";
import Competition from "../models/Competition.js";
import CompetitionRegistration from "../models/CompetitionRegistration.js";
import Payment from "../models/Payment.js";

const router = express.Router();

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY;

async function paystackRequest(endpoint, options = {}) {
  if (!PAYSTACK_SECRET_KEY) {
    throw new Error("Paystack is not configured.");
  }

  const response = await fetch(`https://api.paystack.co${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const result = await response.json();

  if (!response.ok || !result.status) {
    throw new Error(result.message || "Paystack request failed.");
  }

  return result.data;
}

function getFrontendUrl() {
  return (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
}

// Initialize a competition registration payment.
router.post("/initialize", protect, async (req, res) => {
  try {
    if (req.user.role !== "club") {
      return res.status(403).json({
        message: "Only club accounts can pay competition registration fees.",
      });
    }

    const { competitionId } = req.body;

    if (!competitionId) {
      return res.status(400).json({
        message: "Competition ID is required.",
      });
    }

    const user = await User.findById(req.user._id);
    if (!user || !user.club) {
      return res.status(403).json({
        message: "Your account is not linked to a club.",
      });
    }

    const club = await Club.findById(user.club);
    if (!club) {
      return res.status(404).json({ message: "Club not found." });
    }

    if (
      club.status !== "approved" ||
      club.subscriptionStatus !== "active"
    ) {
      return res.status(403).json({
        message: "Your club must be approved and have an active subscription.",
      });
    }

    const competition = await Competition.findById(competitionId);

    if (!competition || competition.status !== "active") {
      return res.status(404).json({
        message: "Active competition not found.",
      });
    }

    // LGA competitions are restricted to clubs in that LGA.
    if (
      competition.scope === "LGA" &&
      String(competition.lga || "").trim().toLowerCase() !==
        String(club.lga || "").trim().toLowerCase()
    ) {
      return res.status(403).json({
        message: "Your club is not eligible for this LGA competition.",
      });
    }

    if (
      competition.registrationDeadline &&
      new Date() > new Date(competition.registrationDeadline)
    ) {
      return res.status(400).json({
        message: "The registration deadline has passed.",
      });
    }

    const fee = Number(competition.registrationFee || 0);

    if (!Number.isFinite(fee) || fee <= 0) {
      return res.status(400).json({
        message: "This competition does not require an online registration payment.",
      });
    }

    let registration = await CompetitionRegistration.findOne({
      competition: competition._id,
      club: club._id,
    });

    if (registration?.paymentStatus === "paid") {
      return res.status(409).json({
        message: "Your club has already paid for this competition.",
      });
    }

    if (registration?.status === "approved") {
      return res.status(409).json({
        message: "Your club is already registered for this competition.",
      });
    }

    if (!registration) {
      registration = await CompetitionRegistration.create({
        competition: competition._id,
        club: club._id,
        status: "pending",
        paymentStatus: "unpaid",
        registrationFee: fee,
      });
    } else {
      registration.registrationFee = fee;
      await registration.save();
    }

    const reference = `TAMAULA-COMP-${crypto.randomUUID()}`;

    const payment = await Payment.create({
      club: club._id,
      user: user._id,
      purpose: "competition_registration",
      competition: competition._id,
      competitionRegistration: registration._id,
      provider: "paystack",
      reference,
      // Payment.amount is ALWAYS stored in kobo (see Payment model).
      amount: Math.round(fee * 100),
      currency: competition.currency || "NGN",
      status: "pending",
    });

    registration.payment = payment._id;
    registration.paymentStatus = "pending";
    await registration.save();

    const paystackData = await paystackRequest("/transaction/initialize", {
      method: "POST",
      body: JSON.stringify({
        email: user.email,
        amount: Math.round(fee * 100),
        currency: competition.currency || "NGN",
        reference,
        callback_url: `${getFrontendUrl()}/competition-payment/verify`,
        metadata: {
          purpose: "competition_registration",
          paymentId: String(payment._id),
          competitionId: String(competition._id),
          registrationId: String(registration._id),
          clubId: String(club._id),
        },
      }),
    });

    return res.status(200).json({
      message: "Payment initialized successfully.",
      authorizationUrl: paystackData.authorization_url,
      reference: paystackData.reference,
    });
  } catch (error) {
    console.error("Competition payment initialization error:", error);

    return res.status(500).json({
      message: error.message || "Unable to initialize competition payment.",
    });
  }
});

// Verify a competition payment after the club returns from Paystack.
router.get("/verify/:reference", protect, async (req, res) => {
  try {
    if (req.user.role !== "club") {
      return res.status(403).json({
        message: "Only club accounts can verify this payment.",
      });
    }

    const payment = await Payment.findOne({
      reference: req.params.reference,
      purpose: "competition_registration",
    });

    if (!payment) {
      return res.status(404).json({ message: "Payment not found." });
    }

    if (String(payment.user) !== String(req.user._id)) {
      return res.status(403).json({
        message: "You are not authorized to verify this payment.",
      });
    }

    if (payment.status === "success") {
      return res.json({
        message: "Payment has already been verified.",
        status: "success",
      });
    }

    const verified = await paystackRequest(
      `/transaction/verify/${encodeURIComponent(payment.reference)}`
    );

    // payment.amount is already in kobo.
    const expectedAmount = Number(payment.amount);

    if (
      verified.status !== "success" ||
      Number(verified.amount) !== expectedAmount ||
      verified.currency !== payment.currency
    ) {
      payment.status = "failed";
      await payment.save();

      return res.status(400).json({
        message: "Payment verification failed. The amount or currency did not match.",
        status: "failed",
      });
    }

    const registration = await CompetitionRegistration.findById(
      payment.competitionRegistration
    );

    if (!registration) {
      return res.status(404).json({
        message: "Competition registration record not found.",
      });
    }

    // Update payment and registration only after successful provider verification.
    payment.status = "success";
    payment.paidAt = verified.paid_at
      ? new Date(verified.paid_at)
      : new Date();
    payment.paystackTransactionId = String(verified.id);
    await payment.save();

    registration.paymentStatus = "paid";
    registration.status = "approved";
    registration.approvedAt = new Date();
    await registration.save();

    return res.json({
      message: "Competition registration payment verified successfully.",
      status: "success",
      competition: payment.competition,
      registrationId: registration._id,
    });
  } catch (error) {
    console.error("Competition payment verification error:", error);

    return res.status(500).json({
      message: error.message || "Unable to verify competition payment.",
    });
  }
});

export default router;