import pool, { withTransaction } from '../config/db.js';
import { AppError } from '../utils/appError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  METER_STATUSES,
  buildPaginationMeta,
  parseEnum,
  parsePagination,
  parsePositiveInt,
} from '../utils/validators.js';

export const listMeters = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const conditions = [];
  const params = [];

  if (req.user.userRole !== 'ADMIN') {
    conditions.push('m.HouseID = ?');
    params.push(req.user.houseId);
  } else if (req.query.houseId) {
    conditions.push('m.HouseID = ?');
    params.push(parsePositiveInt(req.query.houseId, 'houseId'));
  }

  if (req.query.status) {
    const status = parseEnum(req.query.status, METER_STATUSES, 'status');
    conditions.push('m.MeterStatus = ?');
    params.push(status);
  }

  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const term = req.query.search.trim();
    conditions.push('(m.MeterNumber LIKE ? OR h.OwnerName LIKE ?)');
    params.push(`%${term}%`, `%${term}%`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM MICROGRID_METER m
     LEFT JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
     ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT m.MeterID, m.HouseID, m.MeterNumber, m.InstallationDate, m.MeterStatus,
            h.OwnerName, h.Address, h.Role AS HouseholdRole
     FROM MICROGRID_METER m
     LEFT JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
     ${whereClause}
     ORDER BY m.MeterID ASC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  res.status(200).json({
    success: true,
    data: rows,
    pagination: buildPaginationMeta(Number(countRows[0].total), page, limit),
  });
});

export const getMeterById = asyncHandler(async (req, res) => {
  const meterId = req.params.id;
  const [rows] = await pool.query(
    `SELECT m.MeterID, m.HouseID, m.MeterNumber, m.InstallationDate, m.MeterStatus,
            h.OwnerName, h.Address, h.Role AS HouseholdRole
     FROM MICROGRID_METER m
     LEFT JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
     WHERE m.MeterID = ?`,
    [meterId]
  );

  if (rows.length === 0) {
    throw new AppError(`Meter ${meterId} not found`, 404, 'NOT_FOUND');
  }

  const meter = rows[0];
  if (req.user.userRole !== 'ADMIN' && meter.HouseID !== req.user.houseId) {
    throw new AppError('You do not have permission to view this meter', 403, 'FORBIDDEN');
  }

  res.status(200).json({
    success: true,
    data: meter,
  });
});

export const createMeter = asyncHandler(async (req, res) => {
  const { houseId, meterNumber, installationDate, meterStatus } = req.validatedBody;

  const created = await withTransaction(async (connection) => {
    if (houseId !== null && houseId !== undefined) {
      const [houseRows] = await connection.query(
        `SELECT HouseID FROM HOUSEHOLD WHERE HouseID = ?`,
        [houseId]
      );
      if (houseRows.length === 0) {
        throw new AppError(`Household ${houseId} not found`, 404, 'NOT_FOUND');
      }

      const [existingMeter] = await connection.query(
        `SELECT MeterID FROM MICROGRID_METER WHERE HouseID = ?`,
        [houseId]
      );
      if (existingMeter.length > 0) {
        throw new AppError(
          `Household ${houseId} already has an assigned smart meter`,
          409,
          'DUPLICATE_ENTRY'
        );
      }
    }

    const [insertResult] = await connection.query(
      `INSERT INTO MICROGRID_METER (HouseID, MeterNumber, InstallationDate, MeterStatus)
       VALUES (?, ?, ?, ?)`,
      [houseId ?? null, meterNumber, installationDate, meterStatus || 'ACTIVE']
    );

    const [rows] = await connection.query(
      `SELECT m.MeterID, m.HouseID, m.MeterNumber, m.InstallationDate, m.MeterStatus,
              h.OwnerName, h.Address, h.Role AS HouseholdRole
       FROM MICROGRID_METER m
       LEFT JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
       WHERE m.MeterID = ?`,
      [insertResult.insertId]
    );
    return rows[0];
  });

  res.status(201).json({
    success: true,
    data: created,
  });
});

export const updateMeter = asyncHandler(async (req, res) => {
  const meterId = req.params.id;
  const updates = req.validatedBody;

  const updated = await withTransaction(async (connection) => {
    const [existingRows] = await connection.query(
      `SELECT * FROM MICROGRID_METER WHERE MeterID = ? FOR UPDATE`,
      [meterId]
    );
    if (existingRows.length === 0) {
      throw new AppError(`Meter ${meterId} not found`, 404, 'NOT_FOUND');
    }

    const existing = existingRows[0];
    const nextHouseId =
      updates.houseId !== undefined ? updates.houseId : existing.HouseID;
    const nextMeterNumber =
      updates.meterNumber !== undefined ? updates.meterNumber : existing.MeterNumber;
    const nextInstallationDate =
      updates.installationDate !== undefined
        ? updates.installationDate
        : existing.InstallationDate;
    const nextMeterStatus =
      updates.meterStatus !== undefined ? updates.meterStatus : existing.MeterStatus;

    if (nextHouseId !== null && nextHouseId !== undefined) {
      const [houseRows] = await connection.query(
        `SELECT HouseID FROM HOUSEHOLD WHERE HouseID = ?`,
        [nextHouseId]
      );
      if (houseRows.length === 0) {
        throw new AppError(`Household ${nextHouseId} not found`, 404, 'NOT_FOUND');
      }

      const [otherMeter] = await connection.query(
        `SELECT MeterID FROM MICROGRID_METER WHERE HouseID = ? AND MeterID <> ?`,
        [nextHouseId, meterId]
      );
      if (otherMeter.length > 0) {
        throw new AppError(
          `Household ${nextHouseId} already has another assigned smart meter`,
          409,
          'DUPLICATE_ENTRY'
        );
      }
    }

    await connection.query(
      `UPDATE MICROGRID_METER
       SET HouseID = ?, MeterNumber = ?, InstallationDate = ?, MeterStatus = ?
       WHERE MeterID = ?`,
      [nextHouseId, nextMeterNumber, nextInstallationDate, nextMeterStatus, meterId]
    );

    const [rows] = await connection.query(
      `SELECT m.MeterID, m.HouseID, m.MeterNumber, m.InstallationDate, m.MeterStatus,
              h.OwnerName, h.Address, h.Role AS HouseholdRole
       FROM MICROGRID_METER m
       LEFT JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
       WHERE m.MeterID = ?`,
      [meterId]
    );
    return rows[0];
  });

  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const deleteMeter = asyncHandler(async (req, res) => {
  const meterId = req.params.id;
  const [existing] = await pool.query(
    `SELECT MeterID FROM MICROGRID_METER WHERE MeterID = ?`,
    [meterId]
  );
  if (existing.length === 0) {
    throw new AppError(`Meter ${meterId} not found`, 404, 'NOT_FOUND');
  }

  await pool.query(`DELETE FROM MICROGRID_METER WHERE MeterID = ?`, [meterId]);

  res.status(200).json({
    success: true,
    message: `Meter ${meterId} deleted successfully`,
  });
});
