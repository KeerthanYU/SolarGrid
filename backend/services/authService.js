import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool, { withTransaction } from '../config/db.js';
import { AppError } from '../utils/appError.js';
import { getJwtSecret } from '../middleware/authMiddleware.js';
import {
  ACCOUNT_STATUSES,
  buildPaginationMeta,
  parseEnum,
} from '../utils/validators.js';

function sanitizeUserRow(row) {
  return {
    userId: row.UserID,
    houseId: row.HouseID,
    name: row.Name,
    email: row.Email,
    userRole: row.UserRole,
    accountStatus: row.AccountStatus,
    createdAt: row.CreatedAt,
    household: row.HouseID
      ? {
          houseId: row.HouseID,
          ownerName: row.HouseholdOwnerName ?? null,
          address: row.HouseholdAddress ?? null,
          role: row.HouseholdRole ?? null,
        }
      : null,
    meter: row.MeterID
      ? {
          meterId: row.MeterID,
          meterNumber: row.MeterNumber,
          meterStatus: row.MeterStatus,
        }
      : null,
  };
}

export async function loginWithCredentials(email, password) {
  const [rows] = await pool.query(
    `SELECT u.UserID, u.HouseID, u.Name, u.Email, u.PasswordHash,
            u.UserRole, u.AccountStatus, u.CreatedAt,
            h.OwnerName AS HouseholdOwnerName,
            h.Address AS HouseholdAddress,
            h.Role AS HouseholdRole,
            m.MeterID, m.MeterNumber, m.MeterStatus
     FROM USER_ACCOUNT u
     LEFT JOIN HOUSEHOLD h ON u.HouseID = h.HouseID
     LEFT JOIN MICROGRID_METER m ON h.HouseID = m.HouseID
     WHERE u.Email = ?`,
    [email]
  );

  if (rows.length === 0) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const userRow = rows[0];
  const passwordMatches = await bcrypt.compare(password, userRow.PasswordHash);
  if (!passwordMatches) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (userRow.AccountStatus !== 'ACTIVE') {
    throw new AppError('Your account is currently inactive', 403, 'ACCOUNT_INACTIVE');
  }

  if (userRow.UserRole !== 'ADMIN' && (userRow.HouseID === null || userRow.HouseID === undefined)) {
    throw new AppError(
      'This account is not linked to an active household',
      403,
      'HOUSEHOLD_MISSING'
    );
  }

  const token = jwt.sign(
    {
      userId: userRow.UserID,
      userRole: userRow.UserRole,
      houseId: userRow.HouseID,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
  );

  return {
    token,
    user: sanitizeUserRow(userRow),
  };
}

export async function getCurrentUserProfile(userId) {
  const [rows] = await pool.query(
    `SELECT u.UserID, u.HouseID, u.Name, u.Email,
            u.UserRole, u.AccountStatus, u.CreatedAt,
            h.OwnerName AS HouseholdOwnerName,
            h.Address AS HouseholdAddress,
            h.Role AS HouseholdRole,
            m.MeterID, m.MeterNumber, m.MeterStatus
     FROM USER_ACCOUNT u
     LEFT JOIN HOUSEHOLD h ON u.HouseID = h.HouseID
     LEFT JOIN MICROGRID_METER m ON h.HouseID = m.HouseID
     WHERE u.UserID = ?`,
    [userId]
  );

  if (rows.length === 0) {
    throw new AppError('User account not found', 404, 'NOT_FOUND');
  }

  return sanitizeUserRow(rows[0]);
}

export async function listUserAccounts({ page, limit, offset, userRole, accountStatus }) {
  const conditions = [];
  const params = [];

  if (userRole) {
    conditions.push('u.UserRole = ?');
    params.push(userRole);
  }
  if (accountStatus) {
    conditions.push('u.AccountStatus = ?');
    params.push(accountStatus);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM USER_ACCOUNT u ${whereClause}`,
    params
  );
  const total = Number(countRows[0].total);

  const [rows] = await pool.query(
    `SELECT u.UserID, u.HouseID, u.Name, u.Email,
            u.UserRole, u.AccountStatus, u.CreatedAt,
            h.OwnerName AS HouseholdOwnerName,
            h.Address AS HouseholdAddress,
            h.Role AS HouseholdRole,
            m.MeterID, m.MeterNumber, m.MeterStatus
     FROM USER_ACCOUNT u
     LEFT JOIN HOUSEHOLD h ON u.HouseID = h.HouseID
     LEFT JOIN MICROGRID_METER m ON h.HouseID = m.HouseID
     ${whereClause}
     ORDER BY u.UserID DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    items: rows.map(sanitizeUserRow),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function createHouseholdUser({
  name,
  email,
  password,
  userRole,
  houseId,
  accountStatus,
}) {
  return withTransaction(async (connection) => {
    const [houseRows] = await connection.query(
      `SELECT HouseID, OwnerName, Address, Role FROM HOUSEHOLD WHERE HouseID = ?`,
      [houseId]
    );

    if (houseRows.length === 0) {
      throw new AppError(`Household with ID ${houseId} not found`, 404, 'NOT_FOUND');
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const [insertResult] = await connection.query(
      `INSERT INTO USER_ACCOUNT (HouseID, Name, Email, PasswordHash, UserRole, AccountStatus)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [houseId, name, email, passwordHash, userRole, accountStatus]
    );

    const [createdRows] = await connection.query(
      `SELECT u.UserID, u.HouseID, u.Name, u.Email,
              u.UserRole, u.AccountStatus, u.CreatedAt,
              h.OwnerName AS HouseholdOwnerName,
              h.Address AS HouseholdAddress,
              h.Role AS HouseholdRole,
              m.MeterID, m.MeterNumber, m.MeterStatus
       FROM USER_ACCOUNT u
       LEFT JOIN HOUSEHOLD h ON u.HouseID = h.HouseID
       LEFT JOIN MICROGRID_METER m ON h.HouseID = m.HouseID
       WHERE u.UserID = ?`,
      [insertResult.insertId]
    );

    return sanitizeUserRow(createdRows[0]);
  });
}

export async function updateUserStatus(targetUserId, accountStatus, actingUserId) {
  const validStatus = parseEnum(accountStatus, ACCOUNT_STATUSES, 'AccountStatus');

  if (targetUserId === actingUserId && validStatus === 'INACTIVE') {
    throw new AppError(
      'Administrators cannot deactivate their own active session account',
      400,
      'VALIDATION_ERROR'
    );
  }

  const [existing] = await pool.query(
    `SELECT UserID FROM USER_ACCOUNT WHERE UserID = ?`,
    [targetUserId]
  );
  if (existing.length === 0) {
    throw new AppError(`User account ${targetUserId} not found`, 404, 'NOT_FOUND');
  }

  await pool.query(
    `UPDATE USER_ACCOUNT SET AccountStatus = ? WHERE UserID = ?`,
    [validStatus, targetUserId]
  );

  return getCurrentUserProfile(targetUserId);
}
