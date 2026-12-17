import jwt from 'jsonwebtoken';
import User from '../models/User.js';

/**
 * Requires a valid session token.
 * - Only HS256 tokens signed with our secret are accepted.
 * - Accounts that have been rejected/disabled lose access immediately,
 *   even if their token has not expired yet.
 */
export async function protect(req, res, next) {
  try {
    const header = String(req.headers.authorization || '');
    const [scheme, token] = header.split(' ');

    if (!token || scheme.toLowerCase() !== 'bearer') {
      return res.status(401).json({ message: 'Sign in required' });
    }

    let payload;

    try {
      payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
      return res.status(401).json({ message: 'Invalid or expired session' });
    }

    if (!payload || typeof payload.id !== 'string') {
      return res.status(401).json({ message: 'Invalid or expired session' });
    }

    const user = await User.findById(payload.id).select('-password');

    if (!user) {
      return res.status(401).json({ message: 'Account not found' });
    }

    if (user.status === 'rejected') {
      return res.status(403).json({ message: 'This account has been disabled.' });
    }

    // A password change (for example after a reset) signs out every older session.
    if (
      user.passwordChangedAt &&
      Number(payload.iat) < Math.floor(user.passwordChangedAt.getTime() / 1000)
    ) {
      return res.status(401).json({ message: 'Your password was changed. Please sign in again.' });
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export const allow = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role)
    ? next()
    : res.status(403).json({ message: 'You do not have permission for this action' });
