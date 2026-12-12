import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new AppError('JWT_SECRET is not configured on the server.', 500);
  }
  return secret;
};

/**
 * Protects routes by verifying a Bearer JWT token (or ?token= for file downloads).
 */
export const protect = asyncHandler(async (req, res, next) => {
  let token = '';

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1];
  } else if (typeof req.query?.token === 'string' && req.query.token.trim()) {
    token = req.query.token.trim();
  }

  if (!token) {
    return next(new AppError('Authentication required. Please log in.', 401));
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getJwtSecret());
  } catch {
    return next(new AppError('Invalid or expired session token.', 401));
  }

  const user = await User.findById(decoded.id).lean();
  if (!user) {
    return next(new AppError('User account no longer exists.', 401));
  }

  req.user = user;
  return next();
});

export default { protect };

