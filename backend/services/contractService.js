import pool, { withTransaction } from '../config/db.js';
import { AppError } from '../utils/appError.js';
import { buildPaginationMeta, CONTRACT_STATUSES, parseEnum } from '../utils/validators.js';
import { getPeriodEnergyBalance } from './energyService.js';

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function formatContractRow(row) {
  const unitsAgreed = round2(row.UnitsAgreed);
  const unitsSettled = round2(row.SettledUnits || 0);
  const remainingUnits = Math.max(0, round2(unitsAgreed - unitsSettled));

  return {
    ContractID: row.ContractID,
    SellerHouseID: row.SellerHouseID,
    BuyerHouseID: row.BuyerHouseID,
    ContractDate: row.ContractDate,
    UnitsAgreed: unitsAgreed,
    PricePerUnit: round2(row.PricePerUnit),
    TotalContractValue: round2(unitsAgreed * round2(row.PricePerUnit)),
    ContractStatus: row.ContractStatus,
    SellerOwnerName: row.SellerOwnerName ?? null,
    SellerRole: row.SellerRole ?? null,
    BuyerOwnerName: row.BuyerOwnerName ?? null,
    BuyerRole: row.BuyerRole ?? null,
    SettledUnits: unitsSettled,
    RemainingUnits: remainingUnits,
  };
}

export async function listContracts({
  user,
  page,
  limit,
  offset,
  status,
  startDate,
  endDate,
  sellerHouseId,
  buyerHouseId,
}) {
  const conditions = [];
  const params = [];

  if (user.userRole !== 'ADMIN') {
    conditions.push('(c.SellerHouseID = ? OR c.BuyerHouseID = ?)');
    params.push(user.houseId, user.houseId);
  } else {
    if (sellerHouseId) {
      conditions.push('c.SellerHouseID = ?');
      params.push(sellerHouseId);
    }
    if (buyerHouseId) {
      conditions.push('c.BuyerHouseID = ?');
      params.push(buyerHouseId);
    }
  }

  if (status) {
    conditions.push('c.ContractStatus = ?');
    params.push(status);
  }
  if (startDate) {
    conditions.push('c.ContractDate >= ?');
    params.push(startDate);
  }
  if (endDate) {
    conditions.push('c.ContractDate <= ?');
    params.push(endDate);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM P2P_CONTRACT c ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT c.ContractID, c.SellerHouseID, c.BuyerHouseID, c.ContractDate,
            c.UnitsAgreed, c.PricePerUnit, c.ContractStatus,
            sh.OwnerName AS SellerOwnerName, sh.Role AS SellerRole,
            bh.OwnerName AS BuyerOwnerName, bh.Role AS BuyerRole,
            COALESCE(SUM(CASE WHEN s.SettlementStatus <> 'FAILED' THEN s.UnitsTransferred ELSE 0 END), 0) AS SettledUnits
     FROM P2P_CONTRACT c
     LEFT JOIN HOUSEHOLD sh ON c.SellerHouseID = sh.HouseID
     LEFT JOIN HOUSEHOLD bh ON c.BuyerHouseID = bh.HouseID
     LEFT JOIN MONTHLY_SETTLEMENT s ON c.ContractID = s.ContractID
     ${whereClause}
     GROUP BY c.ContractID, c.SellerHouseID, c.BuyerHouseID, c.ContractDate,
              c.UnitsAgreed, c.PricePerUnit, c.ContractStatus,
              sh.OwnerName, sh.Role, bh.OwnerName, bh.Role
     ORDER BY c.ContractDate DESC, c.ContractID DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    items: rows.map(formatContractRow),
    pagination: buildPaginationMeta(Number(countRows[0].total), page, limit),
  };
}

export async function getContractById(contractId, user) {
  const [rows] = await pool.query(
    `SELECT c.ContractID, c.SellerHouseID, c.BuyerHouseID, c.ContractDate,
            c.UnitsAgreed, c.PricePerUnit, c.ContractStatus,
            sh.OwnerName AS SellerOwnerName, sh.Role AS SellerRole,
            bh.OwnerName AS BuyerOwnerName, bh.Role AS BuyerRole,
            COALESCE(SUM(CASE WHEN s.SettlementStatus <> 'FAILED' THEN s.UnitsTransferred ELSE 0 END), 0) AS SettledUnits
     FROM P2P_CONTRACT c
     LEFT JOIN HOUSEHOLD sh ON c.SellerHouseID = sh.HouseID
     LEFT JOIN HOUSEHOLD bh ON c.BuyerHouseID = bh.HouseID
     LEFT JOIN MONTHLY_SETTLEMENT s ON c.ContractID = s.ContractID
     WHERE c.ContractID = ?
     GROUP BY c.ContractID, c.SellerHouseID, c.BuyerHouseID, c.ContractDate,
              c.UnitsAgreed, c.PricePerUnit, c.ContractStatus,
              sh.OwnerName, sh.Role, bh.OwnerName, bh.Role`,
    [contractId]
  );

  if (rows.length === 0) {
    throw new AppError(`Contract ${contractId} not found`, 404, 'NOT_FOUND');
  }

  const contract = formatContractRow(rows[0]);
  if (
    user.userRole !== 'ADMIN' &&
    contract.SellerHouseID !== user.houseId &&
    contract.BuyerHouseID !== user.houseId
  ) {
    throw new AppError('You do not have access to this contract', 403, 'FORBIDDEN');
  }

  const [settlements] = await pool.query(
    `SELECT SettlementID, ContractID, SettlementMonth, UnitsTransferred, SettlementStatus
     FROM MONTHLY_SETTLEMENT
     WHERE ContractID = ?
     ORDER BY SettlementID DESC`,
    [contractId]
  );

  return {
    ...contract,
    settlements: settlements.map((s) => ({
      ...s,
      UnitsTransferred: round2(s.UnitsTransferred),
    })),
  };
}

export async function listEligibleSellers({ month = null, startDate = null, endDate = null } = {}) {
  const balance = await getPeriodEnergyBalance({
    month,
    startDate,
    endDate,
    ignoreUserScope: true,
  });

  const eligible = balance.households.filter(
    (h) => ['PROSUMER', 'BOTH'].includes(h.householdRole) && h.meterStatus === 'ACTIVE'
  );

  return {
    reportingPeriod: balance.reportingPeriod,
    sellers: eligible,
  };
}

export async function listTradingParticipants({ user, month = null, startDate = null, endDate = null }) {
  const balance = await getPeriodEnergyBalance({
    month,
    startDate,
    endDate,
    ignoreUserScope: true,
  });

  const eligibleSellers = balance.households.filter(
    (h) =>
      ['PROSUMER', 'BOTH'].includes(h.householdRole) &&
      h.meterStatus === 'ACTIVE' &&
      (user.userRole === 'ADMIN' || h.houseId !== user.houseId)
  );

  const potentialBuyers = balance.households.filter(
    (h) => user.userRole === 'ADMIN' || h.houseId !== user.houseId
  );

  return {
    reportingPeriod: balance.reportingPeriod,
    eligibleSellers,
    potentialBuyers,
  };
}

async function verifySellerEligibility(connection, sellerHouseId) {
  const [sellerRows] = await connection.query(
    `SELECT h.HouseID, h.OwnerName, h.Role, m.MeterID, m.MeterStatus
     FROM HOUSEHOLD h
     LEFT JOIN MICROGRID_METER m ON h.HouseID = m.HouseID
     WHERE h.HouseID = ?`,
    [sellerHouseId]
  );

  if (sellerRows.length === 0) {
    throw new AppError(`Seller household ${sellerHouseId} not found`, 404, 'NOT_FOUND');
  }

  const seller = sellerRows[0];
  if (!['PROSUMER', 'BOTH'].includes(seller.Role)) {
    throw new AppError(
      'Seller must be a PROSUMER or BOTH household',
      400,
      'INELIGIBLE_SELLER'
    );
  }

  if (!seller.MeterID || seller.MeterStatus !== 'ACTIVE') {
    throw new AppError(
      'Seller must have an ACTIVE smart meter',
      400,
      'INACTIVE_SELLER_METER'
    );
  }
}

export async function createContract(
  { sellerHouseId, buyerHouseId, contractDate, unitsAgreed, pricePerUnit, contractStatus },
  user
) {
  if (user.userRole === 'CONSUMER') {
    if (sellerHouseId === user.houseId) {
      throw new AppError(
        'Consumer accounts do not have permission to sell energy',
        403,
        'FORBIDDEN'
      );
    }
    if (buyerHouseId !== user.houseId) {
      throw new AppError(
        'Consumer accounts can only create purchase contracts for their own household',
        403,
        'FORBIDDEN'
      );
    }
  } else if (user.userRole === 'PROSUMER') {
    if (sellerHouseId !== user.houseId && buyerHouseId !== user.houseId) {
      throw new AppError(
        'Prosumer accounts can only create contracts involving their own household',
        403,
        'FORBIDDEN'
      );
    }
  }

  if (sellerHouseId === buyerHouseId) {
    throw new AppError('Seller and buyer households must be different', 400, 'VALIDATION_ERROR');
  }

  return withTransaction(async (connection) => {
    const [buyerRows] = await connection.query(
      `SELECT HouseID FROM HOUSEHOLD WHERE HouseID = ?`,
      [buyerHouseId]
    );
    if (buyerRows.length === 0) {
      throw new AppError(`Buyer household ${buyerHouseId} not found`, 404, 'NOT_FOUND');
    }

    await verifySellerEligibility(connection, sellerHouseId);

    // Final DB-level safeguards remain active: CHK_DIFFERENT_HOUSES and CHECK_SELLER trigger
    const [insertResult] = await connection.query(
      `INSERT INTO P2P_CONTRACT (SellerHouseID, BuyerHouseID, ContractDate, UnitsAgreed, PricePerUnit, ContractStatus)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [sellerHouseId, buyerHouseId, contractDate, unitsAgreed, pricePerUnit, contractStatus]
    );

    const [created] = await connection.query(
      `SELECT c.ContractID, c.SellerHouseID, c.BuyerHouseID, c.ContractDate,
              c.UnitsAgreed, c.PricePerUnit, c.ContractStatus,
              sh.OwnerName AS SellerOwnerName, sh.Role AS SellerRole,
              bh.OwnerName AS BuyerOwnerName, bh.Role AS BuyerRole,
              0 AS SettledUnits
       FROM P2P_CONTRACT c
       LEFT JOIN HOUSEHOLD sh ON c.SellerHouseID = sh.HouseID
       LEFT JOIN HOUSEHOLD bh ON c.BuyerHouseID = bh.HouseID
       WHERE c.ContractID = ?`,
      [insertResult.insertId]
    );

    return formatContractRow(created[0]);
  });
}

export async function updateContract(contractId, updates, user) {
  return withTransaction(async (connection) => {
    const [existingRows] = await connection.query(
      `SELECT * FROM P2P_CONTRACT WHERE ContractID = ? FOR UPDATE`,
      [contractId]
    );

    if (existingRows.length === 0) {
      throw new AppError(`Contract ${contractId} not found`, 404, 'NOT_FOUND');
    }

    const existing = existingRows[0];

    if (user.userRole !== 'ADMIN') {
      const isSeller = existing.SellerHouseID === user.houseId;
      const isBuyer = existing.BuyerHouseID === user.houseId;
      if (!isSeller && !isBuyer) {
        throw new AppError('You do not have permission to update this contract', 403, 'FORBIDDEN');
      }

      const forbiddenKeys = Object.keys(updates).filter((k) => k !== 'contractStatus');
      if (forbiddenKeys.length > 0) {
        throw new AppError(
          'Only administrators may modify contract parties, date, quantity, or price',
          403,
          'FORBIDDEN'
        );
      }

      const nextStatus = parseEnum(updates.contractStatus, CONTRACT_STATUSES, 'ContractStatus');
      if (user.userRole === 'CONSUMER' && nextStatus !== 'CANCELLED') {
        throw new AppError(
          'Buyers can only cancel an active contract',
          403,
          'FORBIDDEN'
        );
      }
      if (existing.ContractStatus !== 'ACTIVE' && nextStatus !== existing.ContractStatus) {
        throw new AppError(
          `Cannot transition contract from ${existing.ContractStatus} to ${nextStatus}`,
          400,
          'INVALID_STATUS_TRANSITION'
        );
      }
    }

    const nextSellerHouseId =
      updates.sellerHouseId !== undefined ? updates.sellerHouseId : existing.SellerHouseID;
    const nextBuyerHouseId =
      updates.buyerHouseId !== undefined ? updates.buyerHouseId : existing.BuyerHouseID;
    const nextContractDate =
      updates.contractDate !== undefined ? updates.contractDate : existing.ContractDate;
    const nextUnitsAgreed =
      updates.unitsAgreed !== undefined ? updates.unitsAgreed : round2(existing.UnitsAgreed);
    const nextPricePerUnit =
      updates.pricePerUnit !== undefined ? updates.pricePerUnit : round2(existing.PricePerUnit);
    const nextContractStatus =
      updates.contractStatus !== undefined ? updates.contractStatus : existing.ContractStatus;

    if (
      nextSellerHouseId !== null &&
      nextBuyerHouseId !== null &&
      nextSellerHouseId === nextBuyerHouseId
    ) {
      throw new AppError('Seller and buyer households must be different', 400, 'VALIDATION_ERROR');
    }

    if (updates.sellerHouseId !== undefined && nextSellerHouseId !== null) {
      await verifySellerEligibility(connection, nextSellerHouseId);
    }

    if (updates.buyerHouseId !== undefined && nextBuyerHouseId !== null) {
      const [buyerRows] = await connection.query(
        `SELECT HouseID FROM HOUSEHOLD WHERE HouseID = ?`,
        [nextBuyerHouseId]
      );
      if (buyerRows.length === 0) {
        throw new AppError(`Buyer household ${nextBuyerHouseId} not found`, 404, 'NOT_FOUND');
      }
    }

    const [settledRows] = await connection.query(
      `SELECT COALESCE(SUM(UnitsTransferred), 0) AS settledUnits
       FROM MONTHLY_SETTLEMENT
       WHERE ContractID = ? AND SettlementStatus <> 'FAILED'`,
      [contractId]
    );
    const settledUnits = round2(settledRows[0].settledUnits);
    if (nextUnitsAgreed < settledUnits) {
      throw new AppError(
        `UnitsAgreed (${nextUnitsAgreed}) cannot be lower than already settled units (${settledUnits})`,
        400,
        'UNIT_ALLOCATION_CONFLICT'
      );
    }

    await connection.query(
      `UPDATE P2P_CONTRACT
       SET SellerHouseID = ?, BuyerHouseID = ?, ContractDate = ?,
           UnitsAgreed = ?, PricePerUnit = ?, ContractStatus = ?
       WHERE ContractID = ?`,
      [
        nextSellerHouseId,
        nextBuyerHouseId,
        nextContractDate,
        nextUnitsAgreed,
        nextPricePerUnit,
        nextContractStatus,
        contractId,
      ]
    );

    const [updated] = await connection.query(
      `SELECT c.ContractID, c.SellerHouseID, c.BuyerHouseID, c.ContractDate,
              c.UnitsAgreed, c.PricePerUnit, c.ContractStatus,
              sh.OwnerName AS SellerOwnerName, sh.Role AS SellerRole,
              bh.OwnerName AS BuyerOwnerName, bh.Role AS BuyerRole,
              COALESCE(SUM(CASE WHEN s.SettlementStatus <> 'FAILED' THEN s.UnitsTransferred ELSE 0 END), 0) AS SettledUnits
       FROM P2P_CONTRACT c
       LEFT JOIN HOUSEHOLD sh ON c.SellerHouseID = sh.HouseID
       LEFT JOIN HOUSEHOLD bh ON c.BuyerHouseID = bh.HouseID
       LEFT JOIN MONTHLY_SETTLEMENT s ON c.ContractID = s.ContractID
       WHERE c.ContractID = ?
       GROUP BY c.ContractID, c.SellerHouseID, c.BuyerHouseID, c.ContractDate,
                c.UnitsAgreed, c.PricePerUnit, c.ContractStatus,
                sh.OwnerName, sh.Role, bh.OwnerName, bh.Role`,
      [contractId]
    );

    return formatContractRow(updated[0]);
  });
}

export async function deleteContract(contractId) {
  const [existing] = await pool.query(
    `SELECT ContractID FROM P2P_CONTRACT WHERE ContractID = ?`,
    [contractId]
  );

  if (existing.length === 0) {
    throw new AppError(`Contract ${contractId} not found`, 404, 'NOT_FOUND');
  }

  await pool.query(`DELETE FROM P2P_CONTRACT WHERE ContractID = ?`, [contractId]);
  return { deletedContractId: contractId };
}
