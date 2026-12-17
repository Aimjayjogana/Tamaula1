import rateLimit from 'express-rate-limit';

// ---------------------------------------------------------------
// INPUT SANITISING
// Removes MongoDB operators ("$ne", "$gt", ...) and prototype
// pollution keys from anything the client sends, so a value like
// { "email": { "$ne": null } } can never reach a database query.
// ---------------------------------------------------------------

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function clean(value, depth = 0) {
  if (depth > 10) return null;

  if (Array.isArray(value)) {
    return value.map(item => clean(item, depth + 1));
  }

  if (value && typeof value === 'object' && !Buffer.isBuffer(value) && !(value instanceof Date)) {
    const output = {};

    for (const [key, item] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.') || FORBIDDEN_KEYS.has(key)) continue;
      output[key] = clean(item, depth + 1);
    }

    return output;
  }

  return value;
}

export function sanitizeInput(req, res, next) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    req.body = clean(req.body);
  }

  if (req.query && typeof req.query === 'object') {
    req.query = clean(req.query);
  }

  next();
}

// ---------------------------------------------------------------
// FIELD VALIDATION
// limitStrings({ email: 254 }) -> every listed field that is present
// must be a plain string no longer than the given length.
// ---------------------------------------------------------------

export function limitStrings(limits) {
  return (req, res, next) => {
    for (const [field, max] of Object.entries(limits)) {
      const value = req.body?.[field];

      if (value === undefined || value === null) continue;

      if (typeof value !== 'string') {
        return res.status(400).json({ message: 'Some of the information you entered is not valid.' });
      }

      if (value.length > max) {
        return res.status(400).json({ message: `"${field}" is too long (maximum ${max} characters).` });
      }
    }

    next();
  };
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ---------------------------------------------------------------
// BRUTE-FORCE PROTECTION
// ---------------------------------------------------------------

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many sign-in attempts. Please wait 15 minutes and try again.' }
});

export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many registrations from this connection. Please try again later.' }
});

// Used so an unknown email takes as long to reject as a wrong password.
export const DUMMY_PASSWORD_HASH = '$2a$12$BDp.SJQWnYUQtqu46JwPQ.QCaLa.G5Uj16a2743wup5lPQz5mXAP6';

export const forgotPasswordLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many reset requests. Please try again in an hour.' }
});

export const resetPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many attempts. Please wait a few minutes and try again.' }
});
