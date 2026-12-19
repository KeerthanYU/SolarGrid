import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { AppError } from '../utils/appError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const AUTH_COOKIE_NAME = 'solargrid_token';
export const CSRF_COOKIE_NAME = 'XSRF-TOKEN';
export const CSRF_HEADER_NAME = 'X-XSRF-TOKEN';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 16) {
    throw new AppError(
      'Server authentication secret is not properly configured',
      500,
      'CONFIG_ERROR'
    );
  }
  return secret;
}

export function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function getCookieOptions({ httpOnly = true, maxAgeMs } = {}) {
  const isProduction = process.env.NODE_ENV === 'production';
  const options = {
    httpOnly,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
  };
  if (typeof maxAgeMs === 'number') {
    options.maxAge = maxAgeMs;
  }
  return options;
}

export function parseExpiryToMs(expiresIn = '1d') {
  if (typeof expiresIn === 'number' && Number.isFinite(expiresIn)) {
    return expiresIn * 1000;
  }
  const match = String(expiresIn).trim().match(/^(\d+)([smhd])$/i);
  if (!match) {
    return 24 * 60 * 60 * 1000;
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * multipliers[unit];
}

function timingSafeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies the HTTP-only JWT cookie and loads live user privileges from MySQL.
 */
export const authenticate = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getJwtSecret());
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError('Invalid or expired authentication session', 401, 'UNAUTHORIZED');
  }

  const [rows] = await pool.query(
    `SELECT UserID, HouseID, Name, Email, UserRole, AccountStatus
     FROM USER_ACCOUNT
     WHERE UserID = ?`,
    [decoded.userId]
  );

  if (rows.length === 0) {
    throw new AppError('Authenticated user account not found', 401, 'UNAUTHORIZED');
  }

  const user = rows[0];
  if (user.AccountStatus !== 'ACTIVE') {
    throw new AppError('Your account is currently inactive', 403, 'ACCOUNT_INACTIVE');
  }

  if (user.UserRole !== 'ADMIN' && (user.HouseID === null || user.HouseID === undefined)) {
    throw new AppError(
      'Household association missing for this account',
      403,
      'HOUSEHOLD_MISSING'
    );
  }

  req.user = {
    userId: user.UserID,
    houseId: user.HouseID,
    name: user.Name,
    email: user.Email,
    userRole: user.UserRole,
    accountStatus: user.AccountStatus,
  };

  next();
});

/**
 * Restricts route access to specified USER_ACCOUNT.UserRole values.
 */
export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.userRole)) {
      return next(
        new AppError(
          'You do not have permission to perform this action',
          403,
          'FORBIDDEN'
        )
      );
    }
    return next();
  };
}

/**
 * Double-submit cookie CSRF protection + Origin check for state-changing requests.
 */
export function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  // Login establishes a new session and issues a fresh CSRF token.
  if (req.path === '/api/auth/login') {
    return next();
  }

  const allowedOrigin = process.env.FRONTEND_URL || 'http://localhost:5173';
  const requestOrigin = req.get('origin');
  if (requestOrigin && requestOrigin !== allowedOrigin) {
    return next(new AppError('Request origin is not permitted', 403, 'CSRF_ORIGIN_MISMATCH'));
  }

  const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME];
  const csrfHeader = req.get(CSRF_HEADER_NAME);

  if (!csrfCookie || !csrfHeader || !timingSafeCompare(csrfCookie, csrfHeader)) {
    return next(
      new AppError('Missing or invalid CSRF token', 403, 'CSRF_TOKEN_INVALID')
    );
  }

  return next();
}
