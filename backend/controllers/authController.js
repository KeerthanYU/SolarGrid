import { asyncHandler } from '../utils/asyncHandler.js';
import {
  AUTH_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  generateCsrfToken,
  getCookieOptions,
  parseExpiryToMs,
} from '../middleware/authMiddleware.js';
import {
  createHouseholdUser,
  getCurrentUserProfile,
  listUserAccounts,
  loginWithCredentials,
  updateUserStatus,
} from '../services/authService.js';
import {
  ACCOUNT_STATUSES,
  USER_ROLES,
  parseEnum,
  parsePagination,
} from '../utils/validators.js';

export const getCsrfToken = asyncHandler(async (req, res) => {
  const csrfToken = generateCsrfToken();
  res.cookie(CSRF_COOKIE_NAME, csrfToken, getCookieOptions({ httpOnly: false }));
  res.status(200).json({
    success: true,
    data: { csrfToken },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validatedBody;
  const { token, user } = await loginWithCredentials(email, password);

  const maxAgeMs = parseExpiryToMs(process.env.JWT_EXPIRES_IN || '1d');
  const csrfToken = generateCsrfToken();

  res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions({ httpOnly: true, maxAgeMs }));
  res.cookie(CSRF_COOKIE_NAME, csrfToken, getCookieOptions({ httpOnly: false, maxAgeMs }));

  res.status(200).json({
    success: true,
    data: {
      user,
      csrfToken,
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  const clearHttpOnly = getCookieOptions({ httpOnly: true });
  const clearReadable = getCookieOptions({ httpOnly: false });

  res.clearCookie(AUTH_COOKIE_NAME, clearHttpOnly);
  res.clearCookie(CSRF_COOKIE_NAME, clearReadable);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});

export const me = asyncHandler(async (req, res) => {
  const user = await getCurrentUserProfile(req.user.userId);
  res.status(200).json({
    success: true,
    data: user,
  });
});

export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const userRole = req.query.role
    ? parseEnum(req.query.role, USER_ROLES, 'role')
    : null;
  const accountStatus = req.query.status
    ? parseEnum(req.query.status, ACCOUNT_STATUSES, 'status')
    : null;

  const result = await listUserAccounts({
    page,
    limit,
    offset,
    userRole,
    accountStatus,
  });

  res.status(200).json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
});

export const createUser = asyncHandler(async (req, res) => {
  const created = await createHouseholdUser(req.validatedBody);
  res.status(201).json({
    success: true,
    data: created,
  });
});

export const patchUserStatus = asyncHandler(async (req, res) => {
  const updated = await updateUserStatus(
    req.params.id,
    req.body?.accountStatus,
    req.user.userId
  );
  res.status(200).json({
    success: true,
    data: updated,
  });
});
