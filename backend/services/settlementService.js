import pool, { withTransaction } from '../config/db.js';
import { AppError } from '../utils/appError.js';
import { buildPaginationMeta } from '../utils/validators.js';

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function formatSettlementRow(row) {
  const unitsTransferred = round2(row.UnitsTransferred);
  const pricePerUnit = row.PricePerUnit !== undefined && row.PricePerUnit !== null
    ? round2(row.PricePerUnit)
    : null;

  return {
    SettlementID: row.SettlementID,
    ContractID: row.ContractID,
    SettlementMonth: row.SettlementMonth,
    UnitsTransferred: unitsTransferred,
    SettlementStatus: row.SettlementStatus,
    ContractDate: row.ContractDate ?? null,
    ContractStatus: row.ContractStatus ?? null,
    UnitsAgreed: row.UnitsAgreed !== undefined ? round2(row.UnitsAgreed) : null,
    PricePerUnit: pricePerUnit,
    SettlementValue: pricePerUnit !== null ? round2(unitsTransferred * pricePerUnit) : null,
    SellerHouseID: row.SellerHouseID ?? null,
    SellerOwnerName: row.SellerOwnerName ?? null,
    BuyerHouseID: row.BuyerHouseID ?? null,
    BuyerOwnerName: row.BuyerOwnerName ?? null,
  };
}

export async function listSettlements({
  user,
  page,
  limit,
  offset,
  month,
  status,
  contractId,
}) {
  const conditions = [];
  const params = [];

  if (user.userRole !== 'ADMIN') {
    conditions.push('(c.SellerHouseID = ? OR c.BuyerHouseID = ?)');
    params.push(user.houseId, user.houseId);
  }

  if (month) {
    conditions.push('LOWER(s.SettlementMonth) LIKE ?');
    params.push(`%${month.trim().toLowerCase()}%`);
  }
  if (status) {
    conditions.push('s.SettlementStatus = ?');
    params.push(status);
  }
  if (contractId) {
    conditions.push('s.ContractID = ?');
    params.push(contractId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM MONTHLY_SETTLEMENT s
     JOIN P2P_CONTRACT c ON s.ContractID = c.ContractID
     ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT s.SettlementID, s.ContractID, s.SettlementMonth, s.UnitsTransferred, s.SettlementStatus,
            c.ContractDate, c.ContractStatus, c.UnitsAgreed, c.PricePerUnit,
            c.SellerHouseID, c.BuyerHouseID,
            sh.OwnerName AS SellerOwnerName,
            bh.OwnerName AS BuyerOwnerName
     FROM MONTHLY_SETTLEMENT s
     JOIN P2P_CONTRACT c ON s.ContractID = c.ContractID
     LEFT JOIN HOUSEHOLD sh ON c.SellerHouseID = sh.HouseID
     LEFT JOIN HOUSEHOLD bh ON c.BuyerHouseID = bh.HouseID
     ${whereClause}
     ORDER BY s.SettlementID DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    items: rows.map(formatSettlementRow),
    pagination: buildPaginationMeta(Number(countRows[0].total), page, limit),
  };
}

export async function getSettlementById(settlementId, user) {
  const [rows] = await pool.query(
    `SELECT s.SettlementID, s.ContractID, s.SettlementMonth, s.UnitsTransferred, s.SettlementStatus,
            c.ContractDate, c.ContractStatus, c.UnitsAgreed, c.PricePerUnit,
            c.SellerHouseID, c.BuyerHouseID,
            sh.OwnerName AS SellerOwnerName,
            bh.OwnerName AS BuyerOwnerName
     FROM MONTHLY_SETTLEMENT s
     JOIN P2P_CONTRACT c ON s.ContractID = c.ContractID
     LEFT JOIN HOUSEHOLD sh ON c.SellerHouseID = sh.HouseID
     LEFT JOIN HOUSEHOLD bh ON c.BuyerHouseID = bh.HouseID
     WHERE s.SettlementID = ?`,
    [settlementId]
  );

  if (rows.length === 0) {
    throw new AppError(`Settlement ${settlementId} not found`, 404, 'NOT_FOUND');
  }

  const settlement = formatSettlementRow(rows[0]);
  if (
    user.userRole !== 'ADMIN' &&
    settlement.SellerHouseID !== user.houseId &&
    settlement.BuyerHouseID !== user.houseId
  ) {
    throw new AppError('You do not have access to this settlement record', 403, 'FORBIDDEN');
  }

  return settlement;
}

export async function createSettlement({
  contractId,
  settlementMonth,
  unitsTransferred,
  settlementStatus,
}) {
  return withTransaction(async (connection) => {
    const [contractRows] = await connection.query(
      `SELECT ContractID, UnitsAgreed, ContractStatus
       FROM P2P_CONTRACT
       WHERE ContractID = ?
       FOR UPDATE`,
      [contractId]
    );

    if (contractRows.length === 0) {
      throw new AppError(`Contract ${contractId} not found`, 404, 'NOT_FOUND');
    }

    const contract = contractRows[0];
    if (contract.ContractStatus === 'CANCELLED') {
      throw new AppError(
        'Cannot create a settlement for a cancelled contract',
        400,
        'CONTRACT_CANCELLED'
      );
    }

    const [sumRows] = await connection.query(
      `SELECT COALESCE(SUM(UnitsTransferred), 0) AS cumulativeUnits
       FROM MONTHLY_SETTLEMENT
       WHERE ContractID = ? AND SettlementStatus <> 'FAILED'
       FOR UPDATE`,
      [contractId]
    );

    const cumulativeUnits = round2(sumRows[0].cumulativeUnits);
    const unitsAgreed = round2(contract.UnitsAgreed);

    if (
      settlementStatus !== 'FAILED' &&
      round2(cumulativeUnits + unitsTransferred) > unitsAgreed
    ) {
      throw new AppError(
        `Cumulative UnitsTransferred (${round2(cumulativeUnits + unitsTransferred)}) cannot exceed contract UnitsAgreed (${unitsAgreed})`,
        400,
        'SETTLEMENT_LIMIT_EXCEEDED',
        {
          contractId,
          unitsAgreed,
          alreadySettledUnits: cumulativeUnits,
          requestedUnits: unitsTransferred,
          remainingUnits: Math.max(0, round2(unitsAgreed - cumulativeUnits)),
        }
      );
    }

    const [insertResult] = await connection.query(
      `INSERT INTO MONTHLY_SETTLEMENT (ContractID, SettlementMonth, UnitsTransferred, SettlementStatus)
       VALUES (?, ?, ?, ?)`,
      [contractId, settlementMonth, unitsTransferred, settlementStatus]
    );

    const [createdRows] = await connection.query(
      `SELECT s.SettlementID, s.ContractID, s.SettlementMonth, s.UnitsTransferred, s.SettlementStatus,
              c.ContractDate, c.ContractStatus, c.UnitsAgreed, c.PricePerUnit,
              c.SellerHouseID, c.BuyerHouseID,
              sh.OwnerName AS SellerOwnerName,
              bh.OwnerName AS BuyerOwnerName
       FROM MONTHLY_SETTLEMENT s
       JOIN P2P_CONTRACT c ON s.ContractID = c.ContractID
       LEFT JOIN HOUSEHOLD sh ON c.SellerHouseID = sh.HouseID
       LEFT JOIN HOUSEHOLD bh ON c.BuyerHouseID = bh.HouseID
       WHERE s.SettlementID = ?`,
      [insertResult.insertId]
    );

    return formatSettlementRow(createdRows[0]);
  });
}

export async function updateSettlement(settlementId, updates) {
  return withTransaction(async (connection) => {
    const [existingRows] = await connection.query(
      `SELECT * FROM MONTHLY_SETTLEMENT WHERE SettlementID = ? FOR UPDATE`,
      [settlementId]
    );

    if (existingRows.length === 0) {
      throw new AppError(`Settlement ${settlementId} not found`, 404, 'NOT_FOUND');
    }

    const existing = existingRows[0];

    const [contractRows] = await connection.query(
      `SELECT ContractID, UnitsAgreed, ContractStatus
       FROM P2P_CONTRACT
       WHERE ContractID = ?
       FOR UPDATE`,
      [existing.ContractID]
    );

    if (contractRows.length === 0) {
      throw new AppError(`Associated contract ${existing.ContractID} not found`, 404, 'NOT_FOUND');
    }

    const contract = contractRows[0];
    const nextMonth =
      updates.settlementMonth !== undefined ? updates.settlementMonth : existing.SettlementMonth;
    const nextUnits =
      updates.unitsTransferred !== undefined
        ? updates.unitsTransferred
        : round2(existing.UnitsTransferred);
    const nextStatus =
      updates.settlementStatus !== undefined ? updates.settlementStatus : existing.SettlementStatus;

    const [otherRows] = await connection.query(
      `SELECT COALESCE(SUM(UnitsTransferred), 0) AS otherUnits
       FROM MONTHLY_SETTLEMENT
       WHERE ContractID = ? AND SettlementID <> ? AND SettlementStatus <> 'FAILED'
       FOR UPDATE`,
      [existing.ContractID, settlementId]
    );

    const otherUnits = round2(otherRows[0].otherUnits);
    const unitsAgreed = round2(contract.UnitsAgreed);

    if (nextStatus !== 'FAILED' && round2(otherUnits + nextUnits) > unitsAgreed) {
      throw new AppError(
        `Cumulative UnitsTransferred (${round2(otherUnits + nextUnits)}) cannot exceed contract UnitsAgreed (${unitsAgreed})`,
        400,
        'SETTLEMENT_LIMIT_EXCEEDED',
        {
          contractId: existing.ContractID,
          unitsAgreed,
          otherSettledUnits: otherUnits,
          requestedUnits: nextUnits,
          remainingUnits: Math.max(0, round2(unitsAgreed - otherUnits)),
        }
      );
    }

    await connection.query(
      `UPDATE MONTHLY_SETTLEMENT
       SET SettlementMonth = ?, UnitsTransferred = ?, SettlementStatus = ?
       WHERE SettlementID = ?`,
      [nextMonth, nextUnits, nextStatus, settlementId]
    );

    const [updatedRows] = await connection.query(
      `SELECT s.SettlementID, s.ContractID, s.SettlementMonth, s.UnitsTransferred, s.SettlementStatus,
              c.ContractDate, c.ContractStatus, c.UnitsAgreed, c.PricePerUnit,
              c.SellerHouseID, c.BuyerHouseID,
              sh.OwnerName AS SellerOwnerName,
              bh.OwnerName AS BuyerOwnerName
       FROM MONTHLY_SETTLEMENT s
       JOIN P2P_CONTRACT c ON s.ContractID = c.ContractID
       LEFT JOIN HOUSEHOLD sh ON c.SellerHouseID = sh.HouseID
       LEFT JOIN HOUSEHOLD bh ON c.BuyerHouseID = bh.HouseID
       WHERE s.SettlementID = ?`,
      [settlementId]
    );

    return formatSettlementRow(updatedRows[0]);
  });
}
