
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

// ======================================
// APP INITIALIZATION
// ======================================

const app = express();

app.set('trust proxy', 1);

// ======================================
// SECURITY AND CORS
// ======================================

app.use(helmet());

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

    return callback(new Error('Not allowed by CORS'));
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

app.use(express.json({ limit: '2mb' }));

app.use(express.urlencoded({
  extended: true,
  limit: '2mb'
}));

app.use(morgan('dev'));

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

app.use('/api/auth', authRoutes);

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

  res.status(statusCode).json({
    message:
      process.env.NODE_ENV === 'production'
        ? 'Something went wrong. Please try again.'
        : err.message || 'Internal server error.'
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
