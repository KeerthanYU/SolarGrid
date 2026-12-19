import pool, { withTransaction } from '../config/db.js';
import { AppError } from '../utils/appError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  HOUSEHOLD_ROLES,
  buildPaginationMeta,
  parseEnum,
  parsePagination,
} from '../utils/validators.js';

export const listHouseholds = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const conditions = [];
  const params = [];

  if (req.user.userRole !== 'ADMIN') {
    conditions.push('h.HouseID = ?');
    params.push(req.user.houseId);
  }

  if (req.query.role) {
    const role = parseEnum(req.query.role, HOUSEHOLD_ROLES, 'role');
    conditions.push('h.Role = ?');
    params.push(role);
  }

  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const term = req.query.search.trim();
    const numericId = Number(term);
    if (Number.isInteger(numericId) && numericId > 0) {
      conditions.push('(h.HouseID = ? OR h.OwnerName LIKE ? OR h.Address LIKE ?)');
      params.push(numericId, `%${term}%`, `%${term}%`);
    } else {
      conditions.push('(h.OwnerName LIKE ? OR h.Address LIKE ?)');
      params.push(`%${term}%`, `%${term}%`);
    }
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM HOUSEHOLD h ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT h.HouseID, h.OwnerName, h.Address, h.Role,
            m.MeterID, m.MeterNumber, m.InstallationDate, m.MeterStatus
     FROM HOUSEHOLD h
     LEFT JOIN MICROGRID_METER m ON h.HouseID = m.HouseID
     ${whereClause}
     ORDER BY h.HouseID ASC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  res.status(200).json({
    success: true,
    data: rows,
    pagination: buildPaginationMeta(Number(countRows[0].total), page, limit),
  });
});

export const getHouseholdById = asyncHandler(async (req, res) => {
  const houseId = req.params.id;
  if (req.user.userRole !== 'ADMIN' && houseId !== req.user.houseId) {
    throw new AppError('You do not have permission to view this household', 403, 'FORBIDDEN');
  }

  const [rows] = await pool.query(
    `SELECT h.HouseID, h.OwnerName, h.Address, h.Role,
            m.MeterID, m.MeterNumber, m.InstallationDate, m.MeterStatus
     FROM HOUSEHOLD h
     LEFT JOIN MICROGRID_METER m ON h.HouseID = m.HouseID
     WHERE h.HouseID = ?`,
    [houseId]
  );

  if (rows.length === 0) {
    throw new AppError(`Household ${houseId} not found`, 404, 'NOT_FOUND');
  }

  res.status(200).json({
    success: true,
    data: rows[0],
  });
});

export const createHousehold = asyncHandler(async (req, res) => {
  const { ownerName, address, role } = req.validatedBody;
  const [result] = await pool.query(
    `INSERT INTO HOUSEHOLD (OwnerName, Address, Role) VALUES (?, ?, ?)`,
    [ownerName, address, role]
  );

  const [created] = await pool.query(
    `SELECT HouseID, OwnerName, Address, Role FROM HOUSEHOLD WHERE HouseID = ?`,
    [result.insertId]
  );

  res.status(201).json({
    success: true,
    data: created[0],
  });
});

export const updateHousehold = asyncHandler(async (req, res) => {
  const houseId = req.params.id;
  const { ownerName, address, role } = req.validatedBody;

  const updated = await withTransaction(async (connection) => {
    const [existing] = await connection.query(
      `SELECT HouseID FROM HOUSEHOLD WHERE HouseID = ? FOR UPDATE`,
      [houseId]
    );
    if (existing.length === 0) {
      throw new AppError(`Household ${houseId} not found`, 404, 'NOT_FOUND');
    }

    await connection.query(
      `UPDATE HOUSEHOLD SET OwnerName = ?, Address = ?, Role = ? WHERE HouseID = ?`,
      [ownerName, address, role, houseId]
    );

    const [rows] = await connection.query(
      `SELECT h.HouseID, h.OwnerName, h.Address, h.Role,
              m.MeterID, m.MeterNumber, m.InstallationDate, m.MeterStatus
       FROM HOUSEHOLD h
       LEFT JOIN MICROGRID_METER m ON h.HouseID = m.HouseID
       WHERE h.HouseID = ?`,
      [houseId]
    );
    return rows[0];
  });

  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const deleteHousehold = asyncHandler(async (req, res) => {
  const houseId = req.params.id;

  await withTransaction(async (connection) => {
    const [existing] = await connection.query(
      `SELECT HouseID FROM HOUSEHOLD WHERE HouseID = ? FOR UPDATE`,
      [houseId]
    );
    if (existing.length === 0) {
      throw new AppError(`Household ${houseId} not found`, 404, 'NOT_FOUND');
    }

    const [linkedUsers] = await connection.query(
      `SELECT COUNT(*) AS userCount FROM USER_ACCOUNT WHERE HouseID = ?`,
      [houseId]
    );
    if (Number(linkedUsers[0].userCount) > 0) {
      throw new AppError(
        'Cannot delete household while user accounts are still linked to it',
        409,
        'HOUSEHOLD_HAS_USERS'
      );
    }

    const [linkedContracts] = await connection.query(
      `SELECT COUNT(*) AS activeCount
       FROM P2P_CONTRACT
       WHERE (SellerHouseID = ? OR BuyerHouseID = ?) AND ContractStatus = 'ACTIVE'`,
      [houseId, houseId]
    );
    if (Number(linkedContracts[0].activeCount) > 0) {
      throw new AppError(
        'Cannot delete household while it has active P2P trading contracts',
        409,
        'HOUSEHOLD_HAS_ACTIVE_CONTRACTS'
      );
    }

    await connection.query(`DELETE FROM HOUSEHOLD WHERE HouseID = ?`, [houseId]);
  });

  res.status(200).json({
    success: true,
    message: `Household ${houseId} deleted successfully`,
  });
});
