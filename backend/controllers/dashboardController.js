import pool from '../config/db.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getMonthlyHouseholdBreakdown,
  getPeriodEnergyBalance,
} from '../services/energyService.js';
import {
  parseOptionalDateString,
  parsePositiveInt,
} from '../utils/validators.js';

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export const getDashboardSummary = asyncHandler(async (req, res) => {
  const isAdmin = req.user.userRole === 'ADMIN';
  const houseId = req.user.houseId;
  const month = typeof req.query.month === 'string' && req.query.month.trim()
    ? req.query.month.trim()
    : null;
  const startDate = parseOptionalDateString(req.query.startDate, 'startDate');
  const endDate = parseOptionalDateString(req.query.endDate, 'endDate');

  const householdFilter = isAdmin ? '' : 'WHERE h.HouseID = ?';
  const householdParams = isAdmin ? [] : [houseId];

  const [[householdStats]] = await pool.query(
    `SELECT
       COUNT(*) AS totalHouseholds,
       SUM(CASE WHEN Role = 'PROSUMER' THEN 1 ELSE 0 END) AS prosumerCount,
       SUM(CASE WHEN Role = 'CONSUMER' THEN 1 ELSE 0 END) AS consumerCount,
       SUM(CASE WHEN Role = 'BOTH' THEN 1 ELSE 0 END) AS bothCount
     FROM HOUSEHOLD h
     ${householdFilter}`,
    householdParams
  );

  const meterFilter = isAdmin ? '' : 'WHERE m.HouseID = ?';
  const meterParams = isAdmin ? [] : [houseId];

  const [[meterStats]] = await pool.query(
    `SELECT
       COUNT(*) AS totalMeters,
       SUM(CASE WHEN MeterStatus = 'ACTIVE' THEN 1 ELSE 0 END) AS activeMeters,
       SUM(CASE WHEN MeterStatus = 'INACTIVE' THEN 1 ELSE 0 END) AS inactiveMeters,
       SUM(CASE WHEN MeterStatus = 'MAINTENANCE' THEN 1 ELSE 0 END) AS maintenanceMeters
     FROM MICROGRID_METER m
     ${meterFilter}`,
    meterParams
  );

  const genJoinFilter = isAdmin ? '' : 'WHERE m.HouseID = ?';
  const genParams = isAdmin ? [] : [houseId];

  const [[genStats]] = await pool.query(
    `SELECT COALESCE(SUM(g.UnitsGenerated), 0) AS totalGeneration
     FROM ENERGY_GENERATION g
     JOIN MICROGRID_METER m ON g.MeterID = m.MeterID
     ${genJoinFilter}`,
    genParams
  );

  const [[consStats]] = await pool.query(
    `SELECT COALESCE(SUM(c.UnitsConsumed), 0) AS totalConsumption
     FROM ENERGY_CONSUMPTION c
     JOIN MICROGRID_METER m ON c.MeterID = m.MeterID
     ${genJoinFilter}`,
    genParams
  );

  const contractFilter = isAdmin ? '' : 'WHERE (c.SellerHouseID = ? OR c.BuyerHouseID = ?)';
  const contractParams = isAdmin ? [] : [houseId, houseId];

  const [[contractStats]] = await pool.query(
    `SELECT
       COUNT(*) AS totalContracts,
       SUM(CASE WHEN c.ContractStatus = 'ACTIVE' THEN 1 ELSE 0 END) AS activeContracts,
       SUM(CASE WHEN c.ContractStatus = 'COMPLETED' THEN 1 ELSE 0 END) AS completedContracts,
       SUM(CASE WHEN c.ContractStatus = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelledContracts,
       COALESCE(SUM(CASE WHEN c.ContractStatus <> 'CANCELLED' THEN c.UnitsAgreed ELSE 0 END), 0) AS totalUnitsAgreed,
       COALESCE(SUM(CASE WHEN c.ContractStatus <> 'CANCELLED' THEN c.UnitsAgreed * c.PricePerUnit ELSE 0 END), 0) AS totalAgreedValue
     FROM P2P_CONTRACT c
     ${contractFilter}`,
    contractParams
  );

  const settlementFilter = isAdmin ? '' : 'WHERE (c.SellerHouseID = ? OR c.BuyerHouseID = ?)';
  const [settlementByStatus] = await pool.query(
    `SELECT
       s.SettlementStatus,
       COUNT(*) AS count,
       COALESCE(SUM(s.UnitsTransferred), 0) AS totalUnits
     FROM MONTHLY_SETTLEMENT s
     JOIN P2P_CONTRACT c ON s.ContractID = c.ContractID
     ${settlementFilter}
     GROUP BY s.SettlementStatus`,
    contractParams
  );

  const settlementSummary = {
    totalSettlements: 0,
    totalUnitsTransferred: 0,
    byStatus: {
      PENDING: { count: 0, units: 0 },
      PAID: { count: 0, units: 0 },
      FAILED: { count: 0, units: 0 },
    },
  };

  for (const row of settlementByStatus) {
    const count = Number(row.count);
    const units = round2(row.totalUnits);
    settlementSummary.totalSettlements += count;
    if (row.SettlementStatus !== 'FAILED') {
      settlementSummary.totalUnitsTransferred = round2(
        settlementSummary.totalUnitsTransferred + units
      );
    }
    if (settlementSummary.byStatus[row.SettlementStatus]) {
      settlementSummary.byStatus[row.SettlementStatus] = { count, units };
    }
  }

  const periodBalance = await getPeriodEnergyBalance({
    user: req.user,
    month,
    startDate,
    endDate,
  });

  res.status(200).json({
    success: true,
    data: {
      scope: isAdmin ? 'MICROGRID' : 'HOUSEHOLD',
      houseId: isAdmin ? null : houseId,
      totalHouseholds: Number(householdStats.totalHouseholds || 0),
      householdRoles: {
        PROSUMER: Number(householdStats.prosumerCount || 0),
        CONSUMER: Number(householdStats.consumerCount || 0),
        BOTH: Number(householdStats.bothCount || 0),
      },
      totalMeters: Number(meterStats.totalMeters || 0),
      activeMeters: Number(meterStats.activeMeters || 0),
      meterStatuses: {
        ACTIVE: Number(meterStats.activeMeters || 0),
        INACTIVE: Number(meterStats.inactiveMeters || 0),
        MAINTENANCE: Number(meterStats.maintenanceMeters || 0),
      },
      storedTotals: {
        totalGeneration: round2(genStats.totalGeneration),
        totalConsumption: round2(consStats.totalConsumption),
        activeContracts: Number(contractStats.activeContracts || 0),
        totalContracts: Number(contractStats.totalContracts || 0),
        totalUnitsAgreed: round2(contractStats.totalUnitsAgreed),
        totalAgreedValue: round2(contractStats.totalAgreedValue),
        totalUnitsSettled: settlementSummary.totalUnitsTransferred,
      },
      totalGeneration: round2(genStats.totalGeneration),
      totalConsumption: round2(consStats.totalConsumption),
      activeContracts: Number(contractStats.activeContracts || 0),
      totalUnitsAgreed: round2(contractStats.totalUnitsAgreed),
      calculatedPeriodBalance: {
        reportingPeriod: periodBalance.reportingPeriod,
        generatedInPeriod: periodBalance.totals.generatedUnits,
        consumedInPeriod: periodBalance.totals.consumedUnits,
        surplusInPeriod: periodBalance.totals.surplusUnits,
        deficitInPeriod: periodBalance.totals.deficitUnits,
      },
      settlementSummary,
    },
  });
});

export const getDashboardGeneration = asyncHandler(async (req, res) => {
  const isAdmin = req.user.userRole === 'ADMIN';
  const startDate = parseOptionalDateString(req.query.startDate, 'startDate');
  const endDate = parseOptionalDateString(req.query.endDate, 'endDate');
  const requestedHouseId = req.query.houseId
    ? parsePositiveInt(req.query.houseId, 'houseId')
    : null;

  const conditions = [];
  const params = [];

  if (!isAdmin) {
    conditions.push('m.HouseID = ?');
    params.push(req.user.houseId);
  } else if (requestedHouseId) {
    conditions.push('m.HouseID = ?');
    params.push(requestedHouseId);
  }

  if (startDate) {
    conditions.push('g.GenerationDate >= ?');
    params.push(startDate);
  }
  if (endDate) {
    conditions.push('g.GenerationDate <= ?');
    params.push(endDate);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [daily] = await pool.query(
    `SELECT g.GenerationDate AS date,
            ROUND(SUM(g.UnitsGenerated), 2) AS totalUnits,
            COUNT(*) AS recordCount
     FROM ENERGY_GENERATION g
     JOIN MICROGRID_METER m ON g.MeterID = m.MeterID
     ${whereClause}
     GROUP BY g.GenerationDate
     ORDER BY g.GenerationDate ASC`,
    params
  );

  const [monthly] = await pool.query(
    `SELECT DATE_FORMAT(g.GenerationDate, '%Y-%m') AS month,
            ROUND(SUM(g.UnitsGenerated), 2) AS totalUnits,
            COUNT(*) AS recordCount
     FROM ENERGY_GENERATION g
     JOIN MICROGRID_METER m ON g.MeterID = m.MeterID
     ${whereClause}
     GROUP BY DATE_FORMAT(g.GenerationDate, '%Y-%m')
     ORDER BY month ASC`,
    params
  );

  const [byHousehold] = await pool.query(
    `SELECT h.HouseID AS houseId,
            h.OwnerName AS ownerName,
            h.Role AS householdRole,
            ROUND(SUM(g.UnitsGenerated), 2) AS totalUnits,
            COUNT(*) AS recordCount
     FROM ENERGY_GENERATION g
     JOIN MICROGRID_METER m ON g.MeterID = m.MeterID
     JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
     ${whereClause}
     GROUP BY h.HouseID, h.OwnerName, h.Role
     ORDER BY totalUnits DESC`,
    params
  );

  res.status(200).json({
    success: true,
    data: {
      scope: isAdmin ? 'MICROGRID' : 'HOUSEHOLD',
      daily: daily.map((r) => ({ ...r, totalUnits: round2(r.totalUnits) })),
      monthly: monthly.map((r) => ({ ...r, totalUnits: round2(r.totalUnits) })),
      byHousehold: byHousehold.map((r) => ({ ...r, totalUnits: round2(r.totalUnits) })),
    },
  });
});

export const getDashboardConsumption = asyncHandler(async (req, res) => {
  const isAdmin = req.user.userRole === 'ADMIN';
  const startDate = parseOptionalDateString(req.query.startDate, 'startDate');
  const endDate = parseOptionalDateString(req.query.endDate, 'endDate');
  const requestedHouseId = req.query.houseId
    ? parsePositiveInt(req.query.houseId, 'houseId')
    : null;

  const conditions = [];
  const params = [];

  if (!isAdmin) {
    conditions.push('m.HouseID = ?');
    params.push(req.user.houseId);
  } else if (requestedHouseId) {
    conditions.push('m.HouseID = ?');
    params.push(requestedHouseId);
  }

  if (startDate) {
    conditions.push('c.ConsumptionDate >= ?');
    params.push(startDate);
  }
  if (endDate) {
    conditions.push('c.ConsumptionDate <= ?');
    params.push(endDate);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [daily] = await pool.query(
    `SELECT c.ConsumptionDate AS date,
            ROUND(SUM(c.UnitsConsumed), 2) AS totalUnits,
            COUNT(*) AS recordCount
     FROM ENERGY_CONSUMPTION c
     JOIN MICROGRID_METER m ON c.MeterID = m.MeterID
     ${whereClause}
     GROUP BY c.ConsumptionDate
     ORDER BY c.ConsumptionDate ASC`,
    params
  );

  const [monthly] = await pool.query(
    `SELECT DATE_FORMAT(c.ConsumptionDate, '%Y-%m') AS month,
            ROUND(SUM(c.UnitsConsumed), 2) AS totalUnits,
            COUNT(*) AS recordCount
     FROM ENERGY_CONSUMPTION c
     JOIN MICROGRID_METER m ON c.MeterID = m.MeterID
     ${whereClause}
     GROUP BY DATE_FORMAT(c.ConsumptionDate, '%Y-%m')
     ORDER BY month ASC`,
    params
  );

  const [byHousehold] = await pool.query(
    `SELECT h.HouseID AS houseId,
            h.OwnerName AS ownerName,
            h.Role AS householdRole,
            ROUND(SUM(c.UnitsConsumed), 2) AS totalUnits,
            COUNT(*) AS recordCount
     FROM ENERGY_CONSUMPTION c
     JOIN MICROGRID_METER m ON c.MeterID = m.MeterID
     JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
     ${whereClause}
     GROUP BY h.HouseID, h.OwnerName, h.Role
     ORDER BY totalUnits DESC`,
    params
  );

  res.status(200).json({
    success: true,
    data: {
      scope: isAdmin ? 'MICROGRID' : 'HOUSEHOLD',
      daily: daily.map((r) => ({ ...r, totalUnits: round2(r.totalUnits) })),
      monthly: monthly.map((r) => ({ ...r, totalUnits: round2(r.totalUnits) })),
      byHousehold: byHousehold.map((r) => ({ ...r, totalUnits: round2(r.totalUnits) })),
    },
  });
});

export const getDashboardTrading = asyncHandler(async (req, res) => {
  const isAdmin = req.user.userRole === 'ADMIN';
  const startDate = parseOptionalDateString(req.query.startDate, 'startDate');
  const endDate = parseOptionalDateString(req.query.endDate, 'endDate');

  const conditions = [];
  const params = [];

  if (!isAdmin) {
    conditions.push('(c.SellerHouseID = ? OR c.BuyerHouseID = ?)');
    params.push(req.user.houseId, req.user.houseId);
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

  const [contractsByStatus] = await pool.query(
    `SELECT c.ContractStatus AS status,
            COUNT(*) AS contractCount,
            ROUND(COALESCE(SUM(c.UnitsAgreed), 0), 2) AS totalUnitsAgreed,
            ROUND(COALESCE(SUM(c.UnitsAgreed * c.PricePerUnit), 0), 2) AS totalValue
     FROM P2P_CONTRACT c
     ${whereClause}
     GROUP BY c.ContractStatus`,
    params
  );

  const [dailyTrading] = await pool.query(
    `SELECT c.ContractDate AS date,
            COUNT(*) AS contractCount,
            ROUND(COALESCE(SUM(c.UnitsAgreed), 0), 2) AS totalUnitsAgreed,
            ROUND(COALESCE(SUM(c.UnitsAgreed * c.PricePerUnit), 0), 2) AS totalValue
     FROM P2P_CONTRACT c
     ${whereClause}
     GROUP BY c.ContractDate
     ORDER BY c.ContractDate ASC`,
    params
  );

  const settlementConditions = [];
  const settlementParams = [];
  if (!isAdmin) {
    settlementConditions.push('(c.SellerHouseID = ? OR c.BuyerHouseID = ?)');
    settlementParams.push(req.user.houseId, req.user.houseId);
  }
  const settlementWhere =
    settlementConditions.length > 0 ? `WHERE ${settlementConditions.join(' AND ')}` : '';

  const [monthlySettlements] = await pool.query(
    `SELECT s.SettlementMonth AS settlementMonth,
            s.SettlementStatus AS settlementStatus,
            COUNT(*) AS settlementCount,
            ROUND(COALESCE(SUM(s.UnitsTransferred), 0), 2) AS totalUnitsTransferred
     FROM MONTHLY_SETTLEMENT s
     JOIN P2P_CONTRACT c ON s.ContractID = c.ContractID
     ${settlementWhere}
     GROUP BY s.SettlementMonth, s.SettlementStatus
     ORDER BY s.SettlementMonth ASC, s.SettlementStatus ASC`,
    settlementParams
  );

  res.status(200).json({
    success: true,
    data: {
      scope: isAdmin ? 'MICROGRID' : 'HOUSEHOLD',
      contractsByStatus: contractsByStatus.map((r) => ({
        ...r,
        totalUnitsAgreed: round2(r.totalUnitsAgreed),
        totalValue: round2(r.totalValue),
      })),
      dailyTrading: dailyTrading.map((r) => ({
        ...r,
        totalUnitsAgreed: round2(r.totalUnitsAgreed),
        totalValue: round2(r.totalValue),
      })),
      monthlySettlements: monthlySettlements.map((r) => ({
        ...r,
        totalUnitsTransferred: round2(r.totalUnitsTransferred),
      })),
    },
  });
});

export const getDashboardRecentActivity = asyncHandler(async (req, res) => {
  const isAdmin = req.user.userRole === 'ADMIN';
  const rawLimit = Number(req.query.limit || 10);
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 10;

  const filterClause = isAdmin ? '' : 'WHERE (c.SellerHouseID = ? OR c.BuyerHouseID = ?)';
  const filterParams = isAdmin ? [] : [req.user.houseId, req.user.houseId];

  const [recentContracts] = await pool.query(
    `SELECT c.ContractID, c.SellerHouseID, c.BuyerHouseID, c.ContractDate,
            c.UnitsAgreed, c.PricePerUnit, c.ContractStatus,
            sh.OwnerName AS SellerOwnerName,
            bh.OwnerName AS BuyerOwnerName
     FROM P2P_CONTRACT c
     LEFT JOIN HOUSEHOLD sh ON c.SellerHouseID = sh.HouseID
     LEFT JOIN HOUSEHOLD bh ON c.BuyerHouseID = bh.HouseID
     ${filterClause}
     ORDER BY c.ContractDate DESC, c.ContractID DESC
     LIMIT ?`,
    [...filterParams, limit]
  );

  const [recentSettlements] = await pool.query(
    `SELECT s.SettlementID, s.ContractID, s.SettlementMonth,
            s.UnitsTransferred, s.SettlementStatus,
            c.SellerHouseID, c.BuyerHouseID,
            sh.OwnerName AS SellerOwnerName,
            bh.OwnerName AS BuyerOwnerName
     FROM MONTHLY_SETTLEMENT s
     JOIN P2P_CONTRACT c ON s.ContractID = c.ContractID
     LEFT JOIN HOUSEHOLD sh ON c.SellerHouseID = sh.HouseID
     LEFT JOIN HOUSEHOLD bh ON c.BuyerHouseID = bh.HouseID
     ${filterClause}
     ORDER BY s.SettlementID DESC
     LIMIT ?`,
    [...filterParams, limit]
  );

  res.status(200).json({
    success: true,
    data: {
      scope: isAdmin ? 'MICROGRID' : 'HOUSEHOLD',
      recentContracts: recentContracts.map((c) => ({
        ...c,
        UnitsAgreed: round2(c.UnitsAgreed),
        PricePerUnit: round2(c.PricePerUnit),
      })),
      recentSettlements: recentSettlements.map((s) => ({
        ...s,
        UnitsTransferred: round2(s.UnitsTransferred),
      })),
    },
  });
});

export const getDashboardEnergyBalance = asyncHandler(async (req, res) => {
  const startDate = parseOptionalDateString(req.query.startDate, 'startDate');
  const endDate = parseOptionalDateString(req.query.endDate, 'endDate');
  const month = typeof req.query.month === 'string' && req.query.month.trim()
    ? req.query.month.trim()
    : null;
  const houseId = req.query.houseId
    ? parsePositiveInt(req.query.houseId, 'houseId')
    : null;

  const balance = await getPeriodEnergyBalance({
    user: req.user,
    houseId,
    month,
    startDate,
    endDate,
  });

  const monthlyHistory = await getMonthlyHouseholdBreakdown({
    user: req.user,
    houseId,
    startDate,
    endDate,
  });

  res.status(200).json({
    success: true,
    data: {
      ...balance,
      monthlyHistory,
    },
  });
});
