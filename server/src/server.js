
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';

// ======================================
// ROUTE IMPORTS
// ======================================

import lgaAdminRoutes from "./routes/lgaAdmin.js";
import competitionPaymentsRoutes from "./routes/competitionPayments.js";
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';
import clubRoutes from './routes/club.js';
import playerRoutes from './routes/player.js';
import matchRoutes from './routes/matches.js';
import transferRoutes from './routes/transfers.js';
import paymentRoutes from './routes/payments.js';
import messageRoutes from './routes/messages.js';
import documentRoutes from './routes/documents.js';
import manualPaymentRoutes from './routes/manualPayments.js';
import { adminSponsorsRouter, publicSponsorsRouter } from './routes/sponsors.js';
import { createCompetitionToolsRouter } from './routes/competitionTools.js';
import { protect, allow } from './middleware/auth.js';
import { sanitizeInput } from './middleware/security.js';

// ======================================
// APP INITIALIZATION
// ======================================

const app = express();

app.set('trust proxy', 1);

// ======================================
// SECURITY AND CORS
// ======================================

app.disable('x-powered-by');

// This server only returns JSON, so it never needs to load scripts,
// styles or frames: lock the browser policy down completely.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"]
      }
    },
    referrerPolicy: { policy: 'no-referrer' },
    crossOriginResourcePolicy: { policy: 'same-site' }
  })
);

const allowedOrigins = [
  process.env.CLIENT_URL,
  'http://localhost:5173'
].filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    // Allow requests without an origin, such as server-to-server requests.
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    const error = new Error('Not allowed by CORS');
    error.status = 403;
    return callback(error);
  },
  credentials: true
}));

// ======================================
// PAYSTACK WEBHOOK BODY PARSER
// IMPORTANT: MUST COME BEFORE express.json()
// ======================================

app.use(
  '/api/payments/webhook',
  express.raw({ type: 'application/json' }),
  (req, res, next) => {
    try {
      req.rawBody = req.body;

      req.body = JSON.parse(req.body.toString('utf8'));

      next();
    } catch (error) {
      return res.status(400).json({
        message: 'Invalid webhook request body.'
      });
    }
  }
);

// ======================================
// GENERAL MIDDLEWARE
// ======================================

// JSON bodies in this app are small. Image uploads use multipart, not JSON.
app.use(express.json({ limit: '200kb' }));

app.use(express.urlencoded({
  extended: true,
  limit: '200kb'
}));

// Strip MongoDB operators ($ne, $gt...) and prototype keys from all input.
// The Paystack webhook is excluded: its signature covers the raw body.
app.use((req, res, next) =>
  req.path === '/api/payments/webhook' ? next() : sanitizeInput(req, res, next)
);

app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// ======================================
// API RATE LIMITING
// ======================================

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many requests. Please try again later.'
  }
});

app.use('/api', apiLimiter);

// ======================================
// HEALTH CHECK
// ======================================

app.get('/', (req, res) => {
  res.json({
    message: 'TAMAULA API is running.',
    status: 'OK'
  });
});

// ======================================
// API ROUTES
// ======================================

// Competition formats (league / groups / friendly) for Super Admin and LGA Admins
app.use('/api/admin/competition-tools', protect, allow('super_admin'), createCompetitionToolsRouter());
app.use('/api/lga-admin/competition-tools', protect, allow('lga_admin'), createCompetitionToolsRouter());

app.use('/api/auth', authRoutes);

app.use('/api/messages', messageRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/admin/subscriptions', manualPaymentRoutes);

// Sponsors: Super Admin management + public display/tracking (mounted before the broader /api/admin and /api/public routers)
app.use('/api/admin/sponsors', adminSponsorsRouter);
app.use('/api/public/sponsors', publicSponsorsRouter);

app.use('/api/public', publicRoutes);

app.use('/api/admin', adminRoutes);

app.use('/api/club', clubRoutes);

app.use('/api/player', playerRoutes);

app.use('/api/matches', matchRoutes);
app.use("/api/lga-admin", lgaAdminRoutes);
app.use('/api/transfers', transferRoutes);
app.use("/api/competition-payments", competitionPaymentsRoutes);
// Paystack payment and subscription routes
app.use('/api/payments', paymentRoutes);

// ======================================
// 404 HANDLER
// ======================================

app.use((req, res) => {
  res.status(404).json({
    message: 'API endpoint not found.'
  });
});

// ======================================
// GLOBAL ERROR HANDLER
// ======================================

app.use((err, req, res, next) => {
  console.error('Server error:', err);

  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.status || err.statusCode || 500;

  // Errors we raise on purpose for the client (validation, CORS, bad JSON)
  // are safe to show. Unexpected server errors are never leaked.
  const safeToShow = statusCode >= 400 && statusCode < 500;

  res.status(statusCode).json({
    message:
      safeToShow || process.env.NODE_ENV !== 'production'
        ? err.message || 'Request failed.'
        : 'Something went wrong. Please try again.'
  });
});

// ======================================
// DATABASE AND SERVER STARTUP
// ======================================

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error('MONGO_URI is missing from environment variables.');
    }

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is missing from environment variables.');
    }

    if (process.env.JWT_SECRET.length < 32) {
      console.warn(
        '\n[SECURITY WARNING] JWT_SECRET is shorter than 32 characters. ' +
        'Anyone who guesses it can forge logins. Replace it with a random ' +
        'string of 64+ characters (all users will need to sign in again).\n'
      );
    }

    if (process.env.NODE_ENV !== 'production') {
      console.warn('[notice] NODE_ENV is not "production": detailed errors are shown to clients.');
    }

    await mongoose.connect(process.env.MONGO_URI);

    console.log('MongoDB connected successfully.');

    app.listen(PORT, () => {
      console.log(`TAMAULA API running on port ${PORT}`);
    });

  } catch (error) {
    console.error('Server startup failed:', error);
    process.exit(1);
  }
}

startServer();

export default app;
