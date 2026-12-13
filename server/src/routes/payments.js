
import PDFDocument from "pdfkit";
import fs from "fs";
import { fileURLToPath } from "url";
import { Router } from "express";
import crypto from "crypto";

import User from "../models/User.js";
import Club from "../models/Club.js";
import Payment from "../models/Payment.js";
import Competition from "../models/Competition.js";
import CompetitionRegistration from "../models/CompetitionRegistration.js";

import { protect, allow } from "../middleware/auth.js";
import {
  getSubscriptionPricing,
  durationLabel,
} from "../utils/settings.js";

const r = Router();

// Logo shown on PDF receipts (skipped quietly if the file is missing).
const RECEIPT_LOGO = (() => {
  try {
    const file = fileURLToPath(new URL("../assets/logo-mark.png", import.meta.url));
    return fs.existsSync(file) ? file : null;
  } catch {
    return null;
  }
})();

// NOTE: The subscription price and duration are NOT hardcoded.
// The Super Admin sets them from the dashboard (Setting model).
// The price is locked onto each Payment record when it is created, so a
// price change never breaks a payment that is already in progress.
const LEGACY_DURATION_MONTHS = 12;

const PAYSTACK_BASE_URL = "https://api.paystack.co";

// ======================================
// PAYSTACK API HELPER
// ======================================

async function paystackRequest(endpoint, options = {}) {
  if (!process.env.PAYSTACK_SECRET_KEY) {
    throw new Error("Paystack secret key is not configured.");
  }

  const response = await fetch(`${PAYSTACK_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const result = await response.json();

  if (!response.ok || !result.status) {
    throw new Error(result.message || "Paystack request failed.");
  }

  return result.data;
}

function isSubscriptionPayment(payment) {
  return (
    payment &&
    (payment.purpose === "subscription" ||
      payment.purpose === undefined ||
      payment.purpose === null)
  );
}

function isCompetitionPayment(payment) {
  return payment?.purpose === "competition_registration";
}

function validPaystackSignature(req) {
  const signature = req.headers["x-paystack-signature"];
  const rawBody = req.rawBody;

  if (!signature || !rawBody || !process.env.PAYSTACK_SECRET_KEY) {
    return false;
  }

  const expected = crypto
    .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
    .update(rawBody)
    .digest("hex");

  const receivedBuffer = Buffer.from(signature, "hex");
  const expectedBuffer = Buffer.from(expected, "hex");

  return (
    receivedBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(receivedBuffer, expectedBuffer)
  );
}

function getSubscriptionStart(club, now) {
  const currentExpiry = club.subscriptionExpiryDate
    ? new Date(club.subscriptionExpiryDate)
    : null;

  const active =
    club.subscriptionStatus === "active" &&
    currentExpiry &&
    currentExpiry > now;

  return {
    active,
    startDate: active ? currentExpiry : now,
  };
}

// ======================================
// ACTIVATE ANNUAL SUBSCRIPTION
// ======================================

async function activateSubscription(payment, verified) {
  if (!isSubscriptionPayment(payment)) {
    throw new Error("This is not a subscription payment.");
  }

  if (payment.status === "success") {
    return;
  }

  if (
    verified.reference !== payment.reference ||
    verified.status !== "success" ||
    Number(verified.amount) !== Number(payment.amount) ||
    verified.currency !== (payment.currency || "NGN")
  ) {
    throw new Error("Subscription payment verification failed.");
  }

  const club = await Club.findById(payment.club);

  if (!club) {
    throw new Error("Club associated with this payment was not found.");
  }

  const now = new Date();
  const { active, startDate } = getSubscriptionStart(club, now);

  const expiryDate = new Date(startDate);
  expiryDate.setMonth(
    expiryDate.getMonth() +
      (Number(payment.subscriptionDurationMonths) || LEGACY_DURATION_MONTHS)
  );

  club.subscriptionStatus = "active";

  if (!active) {
    club.subscriptionStartDate = startDate;
  }

  club.subscriptionExpiryDate = expiryDate;
  club.lastPaymentReference = payment.reference;

  payment.status = "success";
  payment.paidAt = verified.paid_at
    ? new Date(verified.paid_at)
    : now;
  payment.subscriptionStartDate = startDate;
  payment.subscriptionExpiryDate = expiryDate;
  payment.paystackTransactionId = String(verified.id || "");

  await payment.save();
  await club.save();
}

// ======================================
// CONFIRM COMPETITION REGISTRATION
// ======================================

async function confirmCompetitionPayment(payment, verified) {
  if (!isCompetitionPayment(payment)) {
    throw new Error("This is not a competition registration payment.");
  }

  if (
    verified.reference !== payment.reference ||
    verified.status !== "success" ||
    Number(verified.amount) !== Number(payment.amount) ||
    verified.currency !== payment.currency
  ) {
    throw new Error("Competition payment verification failed.");
  }

  if (payment.status === "success") {
    return;
  }

  const registration = await CompetitionRegistration.findById(
    payment.competitionRegistration
  );

  if (!registration) {
    throw new Error("Competition registration was not found.");
  }

  const competition = await Competition.findById(payment.competition);

  if (!competition) {
    throw new Error("Competition was not found.");
  }

  payment.status = "success";
  payment.paidAt = verified.paid_at
    ? new Date(verified.paid_at)
    : new Date();
  payment.paystackTransactionId = String(verified.id || "");

  registration.paymentStatus = "paid";
  registration.status = "approved";

  if (!registration.approvedAt) {
    registration.approvedAt = new Date();
  }

  await payment.save();
  await registration.save();
}

// ======================================
// INITIALISE CLUB SUBSCRIPTION PAYMENT
// POST /api/payments/initialize
// ======================================

r.post(
  "/initialize",
  protect,
  allow("club"),
  async (req, res, next) => {
    let payment = null;

    try {
      const user = await User.findById(req.user._id);

      if (!user || !user.club) {
        return res.status(404).json({
          message: "Club account not found.",
        });
      }

      const club = await Club.findById(user.club);

      if (!club) {
        return res.status(404).json({
          message: "Club not found.",
        });
      }

      const now = new Date();

      const isSubscriptionActive =
        club.subscriptionStatus === "active" &&
        club.subscriptionExpiryDate &&
        new Date(club.subscriptionExpiryDate) > now;

      if (isSubscriptionActive) {
        return res.status(400).json({
          message: "Your club subscription is already active.",
          expiryDate: club.subscriptionExpiryDate,
        });
      }

      // Read the CURRENT price set by the Super Admin.
      const pricing = await getSubscriptionPricing();

      const reference = `TAMAULA-${crypto.randomUUID()}`;

      payment = await Payment.create({
        club: club._id,
        user: user._id,
        purpose: "subscription",
        provider: "paystack",
        reference,
        amount: pricing.amountKobo,
        currency: pricing.currency,
        subscriptionDurationMonths: pricing.durationMonths,
        status: "pending",
      });

      const callbackUrl = process.env.PAYSTACK_CALLBACK_URL;

      if (!callbackUrl) {
        await Payment.findByIdAndDelete(payment._id);

        return res.status(500).json({
          message: "Paystack callback URL is not configured.",
        });
      }

      const paystackData = await paystackRequest(
        "/transaction/initialize",
        {
          method: "POST",
          body: JSON.stringify({
            email: user.email,
            amount: pricing.amountKobo,
            currency: pricing.currency,
            reference,
            callback_url: callbackUrl,
            metadata: {
              clubId: String(club._id),
              userId: String(user._id),
              purpose: `TAMAULA ${durationLabel(pricing.durationMonths)} club subscription`,
            },
          }),
        }
      );

      return res.json({
        message: "Payment initialized successfully.",
        authorizationUrl: paystackData.authorization_url,
        reference: paystackData.reference,
        accessCode: paystackData.access_code,
        amount: pricing.amount,
        currency: pricing.currency,
        durationMonths: pricing.durationMonths,
      });
    } catch (error) {
      if (payment?._id) {
        await Payment.findByIdAndUpdate(payment._id, {
          status: "failed",
        }).catch(() => {});
      }

      next(error);
    }
  }
);

// ======================================
// VERIFY CLUB SUBSCRIPTION PAYMENT
// GET /api/payments/verify/:reference
// ======================================

r.get(
  "/verify/:reference",
  protect,
  allow("club"),
  async (req, res, next) => {
    try {
      const payment = await Payment.findOne({
        reference: req.params.reference,
        user: req.user._id,
        provider: "paystack",
        $or: [
          { purpose: "subscription" },
          { purpose: { $exists: false } },
        ],
      });

      if (!payment) {
        return res.status(404).json({
          message: "Subscription payment record not found.",
        });
      }

      if (payment.status === "success") {
        const club = await Club.findById(payment.club);

        return res.json({
          message: "Payment has already been verified.",
          subscription: {
            status: club?.subscriptionStatus,
            expiryDate: club?.subscriptionExpiryDate,
          },
        });
      }

      const verified = await paystackRequest(
        `/transaction/verify/${encodeURIComponent(payment.reference)}`
      );

      if (
        verified.reference !== payment.reference ||
        verified.status !== "success" ||
        Number(verified.amount) !== Number(payment.amount) ||
        verified.currency !== (payment.currency || "NGN")
      ) {
        if (
          verified.status === "failed" ||
          verified.status === "abandoned"
        ) {
          payment.status = "failed";
          await payment.save();
        }

        return res.status(400).json({
          message: "Payment could not be verified successfully.",
        });
      }

      const club = await Club.findOne({
        _id: payment.club,
        manager: req.user._id,
      });

      if (!club) {
        return res.status(403).json({
          message: "This payment does not belong to your club.",
        });
      }

      await activateSubscription(payment, verified);

      return res.json({
        message:
          "Payment verified successfully. Your club subscription is now active.",
        subscription: {
          status: club.subscriptionStatus,
          startDate: club.subscriptionStartDate,
          expiryDate: club.subscriptionExpiryDate,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// ======================================
// INITIALISE COMPETITION REGISTRATION PAYMENT
// POST /api/payments/competition/initialize
// ======================================

r.post(
  "/competition/initialize",
  protect,
  allow("club"),
  async (req, res, next) => {
    let payment = null;

    try {
      const { competitionId } = req.body;

      if (!competitionId) {
        return res.status(400).json({
          message: "Competition ID is required.",
        });
      }

      const user = await User.findById(req.user._id);

      if (!user?.club) {
        return res.status(403).json({
          message: "Your account is not linked to a club.",
        });
      }

      const club = await Club.findById(user.club);

      if (!club || String(club.manager) !== String(user._id)) {
        return res.status(403).json({
          message: "You are not authorized to pay for this club.",
        });
      }

      if (
        club.status !== "approved" ||
        club.subscriptionStatus !== "active" ||
        !club.subscriptionExpiryDate ||
        new Date(club.subscriptionExpiryDate) <= new Date()
      ) {
        return res.status(403).json({
          message: "Your club must have an active subscription.",
        });
      }

      const competition = await Competition.findById(competitionId);

      if (!competition || competition.status !== "active") {
        return res.status(404).json({
          message: "Active competition not found.",
        });
      }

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
          message: "The competition registration deadline has passed.",
        });
      }

      const feeInNaira = Number(competition.registrationFee || 0);

      if (!Number.isFinite(feeInNaira) || feeInNaira <= 0) {
        return res.status(400).json({
          message: "This competition does not require an online payment.",
        });
      }

      const currency = competition.currency || "NGN";

      if (currency !== "NGN") {
        return res.status(400).json({
          message: "Only NGN competition payments are currently supported.",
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
          registrationFee: feeInNaira,
        });
      } else {
        registration.registrationFee = feeInNaira;
        await registration.save();
      }

      const amountInKobo = Math.round(feeInNaira * 100);
      const reference = `TAMAULA-COMP-${crypto.randomUUID()}`;

      payment = await Payment.create({
        club: club._id,
        user: user._id,
        purpose: "competition_registration",
        competition: competition._id,
        competitionRegistration: registration._id,
        provider: "paystack",
        reference,
        amount: amountInKobo,
        currency,
        status: "pending",
      });

      registration.payment = payment._id;
      registration.paymentStatus = "pending";
      await registration.save();

      const callbackUrl = process.env.PAYSTACK_COMPETITION_CALLBACK_URL;

      if (!callbackUrl) {
        payment.status = "failed";
        await payment.save();

        return res.status(500).json({
          message:
            "Competition payment callback URL is not configured. Add PAYSTACK_COMPETITION_CALLBACK_URL to your server environment.",
        });
      }

      const paystackData = await paystackRequest(
        "/transaction/initialize",
        {
          method: "POST",
          body: JSON.stringify({
            email: user.email,
            amount: amountInKobo,
            currency,
            reference,
            callback_url: callbackUrl,
            metadata: {
              purpose: "competition_registration",
              clubId: String(club._id),
              userId: String(user._id),
              competitionId: String(competition._id),
              registrationId: String(registration._id),
              paymentId: String(payment._id),
            },
          }),
        }
      );

      return res.json({
        message: "Competition payment initialized successfully.",
        authorizationUrl: paystackData.authorization_url,
        reference: paystackData.reference,
        accessCode: paystackData.access_code,
        amount: feeInNaira,
        currency,
      });
    } catch (error) {
      if (payment?._id) {
        await Payment.findByIdAndUpdate(payment._id, {
          status: "failed",
        }).catch(() => {});
      }

      next(error);
    }
  }
);

// ======================================
// VERIFY COMPETITION REGISTRATION PAYMENT
// GET /api/payments/competition/verify/:reference
// ======================================

r.get(
  "/competition/verify/:reference",
  protect,
  allow("club"),
  async (req, res, next) => {
    try {
      const payment = await Payment.findOne({
        reference: req.params.reference,
        user: req.user._id,
        provider: "paystack",
        purpose: "competition_registration",
      });

      if (!payment) {
        return res.status(404).json({
          message: "Competition payment record not found.",
        });
      }

      if (payment.status === "success") {
        return res.json({
          message: "Competition payment has already been verified.",
          status: "success",
          registrationId: payment.competitionRegistration,
        });
      }

      const verified = await paystackRequest(
        `/transaction/verify/${encodeURIComponent(payment.reference)}`
      );

      if (
        verified.reference !== payment.reference ||
        verified.status !== "success" ||
        Number(verified.amount) !== Number(payment.amount) ||
        verified.currency !== payment.currency
      ) {
        if (
          verified.status === "failed" ||
          verified.status === "abandoned"
        ) {
          payment.status = "failed";
          await payment.save();
        }

        return res.status(400).json({
          message: "Competition payment could not be verified.",
          status: "failed",
        });
      }

      await confirmCompetitionPayment(payment, verified);

      return res.json({
        message: "Competition registration payment verified successfully.",
        status: "success",
        registrationId: payment.competitionRegistration,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ======================================
// GET CLUB SUBSCRIPTION STATUS
// GET /api/payments/status
// ======================================

r.get(
  "/status",
  protect,
  allow("club"),
  async (req, res, next) => {
    try {
      const club = await Club.findOne({
        _id: req.user.club,
        manager: req.user._id,
      }).select(
        "subscriptionStatus subscriptionStartDate subscriptionExpiryDate lastPaymentReference"
      );

      if (!club) {
        return res.status(404).json({
          message: "Club not found.",
        });
      }

      const now = new Date();
      const pricing = await getSubscriptionPricing();

      const active =
        club.subscriptionStatus === "active" &&
        club.subscriptionExpiryDate &&
        new Date(club.subscriptionExpiryDate) > now;

      return res.json({
        subscription: {
          status: active
            ? "active"
            : club.subscriptionStatus === "active"
              ? "expired"
              : club.subscriptionStatus,
          active: Boolean(active),
          amount: pricing.amount,
          amountKobo: pricing.amountKobo,
          currency: pricing.currency,
          durationMonths: pricing.durationMonths,
          startDate: club.subscriptionStartDate,
          expiryDate: club.subscriptionExpiryDate,
          lastPaymentReference: club.lastPaymentReference,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// ======================================
// GET CLUB COMPETITION PAYMENT HISTORY
// GET /api/payments/competition/history
// ======================================

r.get(
  "/competition/history",
  protect,
  allow("club"),
  async (req, res, next) => {
    try {
      const payments = await Payment.find({
        user: req.user._id,
        club: req.user.club,
        purpose: "competition_registration",
      })
        .populate("competition", "name season scope lga")
        .populate("competitionRegistration", "status paymentStatus")
        .sort({ createdAt: -1 });

      return res.json({
        payments: payments.map((payment) => ({
          id: payment._id,
          reference: payment.reference,
          amount: payment.amount / 100,
          currency: payment.currency,
          status: payment.status,
          paidAt: payment.paidAt,
          createdAt: payment.createdAt,
          competition: payment.competition,
          registration: payment.competitionRegistration,
        })),
      });
    } catch (error) {
      next(error);
    }
  }
);

// ======================================
// PAYSTACK WEBHOOK
// POST /api/payments/webhook
// ======================================

r.post("/webhook", async (req, res) => {
  try {
    if (!validPaystackSignature(req)) {
      return res.sendStatus(401);
    }

    const event = req.body;

    if (event.event !== "charge.success" || !event.data?.reference) {
      return res.sendStatus(200);
    }

    const payment = await Payment.findOne({
      reference: event.data.reference,
      provider: "paystack",
    });

    if (!payment || payment.status === "success") {
      return res.sendStatus(200);
    }

    // Always verify directly with Paystack.
    const verified = await paystackRequest(
      `/transaction/verify/${encodeURIComponent(payment.reference)}`
    );

    if (isSubscriptionPayment(payment)) {
      if (
        Number(event.data.amount) !== Number(payment.amount) ||
        event.data.currency !== (payment.currency || "NGN")
      ) {
        return res.sendStatus(200);
      }

      await activateSubscription(payment, verified);
      return res.sendStatus(200);
    }

    if (isCompetitionPayment(payment)) {
      if (
        Number(event.data.amount) !== Number(payment.amount) ||
        event.data.currency !== payment.currency
      ) {
        return res.sendStatus(200);
      }

      await confirmCompetitionPayment(payment, verified);
      return res.sendStatus(200);
    }

    return res.sendStatus(200);
  } catch (error) {
    console.error("Paystack webhook error:", error);
    return res.sendStatus(500);
  }
});


// ======================================
// DOWNLOAD COMPETITION REGISTRATION RECEIPT
// GET /api/payments/competition/receipt/:paymentId
// ======================================

r.get(
  "/competition/receipt/:paymentId",
  protect,
  allow("club"),
  async (req, res, next) => {
    try {
      const payment = await Payment.findOne({
        _id: req.params.paymentId,
        user: req.user._id,
        club: req.user.club,
        purpose: "competition_registration",
        status: "success",
      })
        .populate("club", "name lga")
        .populate("competition", "name season scope lga")
        .populate(
          "competitionRegistration",
          "status paymentStatus registeredAt approvedAt"
        );

      if (!payment) {
        return res.status(404).json({
          message:
            "Verified competition payment not found, or you are not authorized to access this receipt.",
        });
      }

      if (
        payment.competitionRegistration?.paymentStatus !== "paid"
      ) {
        return res.status(403).json({
          message: "This registration has not been confirmed as paid.",
        });
      }

      if (!payment.competition || !payment.club) {
        return res.status(404).json({
          message: "Competition or club information is unavailable.",
        });
      }

      const doc = new PDFDocument({
        size: "A4",
        margins: {
          top: 55,
          bottom: 55,
          left: 55,
          right: 55,
        },
        info: {
          Title: "TAMAULA Competition Registration Receipt",
          Author: "TAMAULA",
          Subject: "Verified competition registration payment",
        },
      });

      const filename = `TAMAULA-Receipt-${payment.reference}.pdf`;

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`
      );
      res.setHeader("Cache-Control", "private, no-store");

      doc.on("error", (error) => {
        console.error("Receipt PDF error:", error);
        if (!res.headersSent) {
          res.status(500).end();
        } else {
          res.destroy(error);
        }
      });

      doc.pipe(res);

      const left = 55;
      const right = 540;

      // TAMAULA header
      doc
        .font("Helvetica-Bold")
        .fontSize(27)
        .fillColor("#172554")
        .text("TAMAULA", left, 55);

      if (RECEIPT_LOGO) {
        try {
          doc.image(RECEIPT_LOGO, right - 54, 46, { width: 54 });
        } catch {
          // A logo problem must never stop the receipt from downloading.
        }
      }

      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#64748b")
        .text("FOOTBALL MANAGEMENT PLATFORM", left, 86);

      doc
        .moveTo(left, 112)
        .lineTo(right, 112)
        .strokeColor("#cbd5e1")
        .stroke();

      // Receipt heading
      doc
        .font("Helvetica-Bold")
        .fontSize(21)
        .fillColor("#0f172a")
        .text("PAYMENT RECEIPT", left, 140);

      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor("#15803d")
        .text("PAYMENT VERIFIED", left, 173);

      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#64748b")
        .text(
          `Receipt reference: ${payment.reference}`,
          left,
          195
        );

      // Amount section
      doc
        .roundedRect(left, 230, 485, 85, 8)
        .fillColor("#f1f5f9")
        .fill();

      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor("#475569")
        .text("AMOUNT PAID", left + 20, 249);

      doc
        .font("Helvetica-Bold")
        .fontSize(25)
        .fillColor("#0f172a")
        .text(
          `NGN ${(payment.amount / 100).toLocaleString("en-NG", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`,
          left + 20,
          269
        );

      let y = 350;

      function sectionHeading(text) {
        doc
          .font("Helvetica-Bold")
          .fontSize(11)
          .fillColor("#172554")
          .text(text, left, y);

        y += 25;
      }

      function detail(label, value) {
        doc
          .font("Helvetica")
          .fontSize(9)
          .fillColor("#64748b")
          .text(label, left, y, { width: 170 });

        doc
          .font("Helvetica-Bold")
          .fontSize(9)
          .fillColor("#0f172a")
          .text(String(value ?? "Not available"), left + 175, y, {
            width: 300,
          });

        y += 25;
      }

      sectionHeading("CLUB INFORMATION");

      detail("Club name", payment.club.name);
      detail("Local Government Area", payment.club.lga);

      y += 12;
      sectionHeading("COMPETITION INFORMATION");

      detail("Competition", payment.competition.name);
      detail("Season", payment.competition.season || "Not specified");
      detail("Competition scope", payment.competition.scope);
      detail(
        "Competition LGA",
        payment.competition.lga || "Kano State"
      );

      y += 12;
      sectionHeading("PAYMENT INFORMATION");

      detail("Payment reference", payment.reference);
      detail("Payment provider", "Paystack");
      detail("Currency", payment.currency);
      detail(
        "Payment date",
        payment.paidAt
          ? new Date(payment.paidAt).toLocaleString("en-NG", {
              dateStyle: "medium",
              timeStyle: "short",
            })
          : "Not available"
      );
      detail("Registration status", "Approved");
      detail("Payment status", "Paid");

      y += 25;

      doc
        .moveTo(left, y)
        .lineTo(right, y)
        .strokeColor("#cbd5e1")
        .stroke();

      y += 20;

      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor("#15803d")
        .text("Thank you for registering with TAMAULA.", left, y);

      y += 22;

      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#64748b")
        .text(
          "This receipt confirms that TAMAULA has verified the competition registration payment with Paystack.",
          left,
          y,
          { width: 485 }
        );

      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#94a3b8")
        .text(
          "Computer-generated receipt. No physical signature is required.",
          left,
          740,
          { width: 485, align: "center" }
        );

      doc.end();
    } catch (error) {
      next(error);
    }
  }
);

export default r;
