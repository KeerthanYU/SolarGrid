import pool, { withTransaction } from '../config/db.js';
import { AppError } from '../utils/appError.js';
import { buildPaginationMeta, parseDateString } from '../utils/validators.js';

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function buildEnergyFilters({ user, startDate, endDate, houseId, meterId, dateColumn }) {
  const conditions = [];
  const params = [];

  if (user.userRole !== 'ADMIN') {
    conditions.push('m.HouseID = ?');
    params.push(user.houseId);
  } else if (houseId) {
    conditions.push('m.HouseID = ?');
    params.push(houseId);
  }

  if (meterId) {
    conditions.push('m.MeterID = ?');
    params.push(meterId);
  }

  if (startDate) {
    conditions.push(`${dateColumn} >= ?`);
    params.push(startDate);
  }

  if (endDate) {
    conditions.push(`${dateColumn} <= ?`);
    params.push(endDate);
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

export async function listGenerationRecords({
  user,
  page,
  limit,
  offset,
  startDate,
  endDate,
  houseId,
  meterId,
}) {
  if (user.userRole === 'CONSUMER') {
    throw new AppError(
      'Consumer accounts do not have solar generation records access',
      403,
      'FORBIDDEN'
    );
  }

  const { whereClause, params } = buildEnergyFilters({
    user,
    startDate,
    endDate,
    houseId,
    meterId,
    dateColumn: 'g.GenerationDate',
  });

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM ENERGY_GENERATION g
     JOIN MICROGRID_METER m ON g.MeterID = m.MeterID
     JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
     ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT g.GenerationID, g.MeterID, g.GenerationDate, g.UnitsGenerated,
            m.MeterNumber, m.MeterStatus,
            h.HouseID, h.OwnerName, h.Role AS HouseholdRole
     FROM ENERGY_GENERATION g
     JOIN MICROGRID_METER m ON g.MeterID = m.MeterID
     JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
     ${whereClause}
     ORDER BY g.GenerationDate DESC, g.GenerationID DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    items: rows.map((r) => ({
      ...r,
      UnitsGenerated: round2(r.UnitsGenerated),
    })),
    pagination: buildPaginationMeta(Number(countRows[0].total), page, limit),
  };
}

export async function getGenerationRecordById(generationId, user) {
  if (user.userRole === 'CONSUMER') {
    throw new AppError(
      'Consumer accounts do not have solar generation records access',
      403,
      'FORBIDDEN'
    );
  }

  const [rows] = await pool.query(
    `SELECT g.GenerationID, g.MeterID, g.GenerationDate, g.UnitsGenerated,
            m.MeterNumber, m.MeterStatus,
            h.HouseID, h.OwnerName, h.Role AS HouseholdRole
     FROM ENERGY_GENERATION g
     LEFT JOIN MICROGRID_METER m ON g.MeterID = m.MeterID
     LEFT JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
     WHERE g.GenerationID = ?`,
    [generationId]
  );

  if (rows.length === 0) {
    throw new AppError(`Generation record ${generationId} not found`, 404, 'NOT_FOUND');
  }

  const record = rows[0];
  if (user.userRole !== 'ADMIN' && record.HouseID !== user.houseId) {
    throw new AppError('You do not have access to this generation record', 403, 'FORBIDDEN');
  }

  return {
    ...record,
    UnitsGenerated: round2(record.UnitsGenerated),
  };
}

export async function createGenerationRecord({ meterId, generationDate, unitsGenerated }, user) {
  if (user.userRole === 'CONSUMER') {
    throw new AppError(
      'Consumer accounts are not permitted to log solar generation records',
      403,
      'FORBIDDEN'
    );
  }

  return withTransaction(async (connection) => {
    let meterRow;

    if (user.userRole === 'ADMIN') {
      if (!meterId) {
        throw new AppError('MeterID is required', 400, 'VALIDATION_ERROR');
      }
      const [rows] = await connection.query(
        `SELECT m.MeterID, m.HouseID, m.MeterNumber, m.MeterStatus, h.OwnerName, h.Role AS HouseholdRole
         FROM MICROGRID_METER m
         LEFT JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
         WHERE m.MeterID = ?`,
        [meterId]
      );
      if (rows.length === 0) {
        throw new AppError(`Meter ${meterId} not found`, 404, 'NOT_FOUND');
      }
      meterRow = rows[0];
    } else {
      const [rows] = await connection.query(
        `SELECT m.MeterID, m.HouseID, m.MeterNumber, m.MeterStatus, h.OwnerName, h.Role AS HouseholdRole
         FROM MICROGRID_METER m
         JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
         WHERE m.HouseID = ?`,
        [user.houseId]
      );
      if (rows.length === 0) {
        throw new AppError('No smart meter is assigned to your household', 404, 'NOT_FOUND');
      }
      meterRow = rows[0];
      if (meterId && meterId !== meterRow.MeterID) {
        throw new AppError(
          'You can only record solar generation for your own household meter',
          403,
          'FORBIDDEN'
        );
      }
    }

    if (!meterRow.HouseID || !['PROSUMER', 'BOTH'].includes(meterRow.HouseholdRole)) {
      throw new AppError(
        'Solar generation can only be recorded for a PROSUMER or BOTH household',
        400,
        'BUSINESS_RULE_VIOLATION'
      );
    }

    const [insertResult] = await connection.query(
      `INSERT INTO ENERGY_GENERATION (MeterID, GenerationDate, UnitsGenerated)
       VALUES (?, ?, ?)`,
      [meterRow.MeterID, generationDate, unitsGenerated]
    );

    return {
      GenerationID: insertResult.insertId,
      MeterID: meterRow.MeterID,
      GenerationDate: generationDate,
      UnitsGenerated: round2(unitsGenerated),
      MeterNumber: meterRow.MeterNumber,
      MeterStatus: meterRow.MeterStatus,
      HouseID: meterRow.HouseID,
      OwnerName: meterRow.OwnerName,
      HouseholdRole: meterRow.HouseholdRole,
    };
  });
}

export async function listConsumptionRecords({
  user,
  page,
  limit,
  offset,
  startDate,
  endDate,
  houseId,
  meterId,
}) {
  const { whereClause, params } = buildEnergyFilters({
    user,
    startDate,
    endDate,
    houseId,
    meterId,
    dateColumn: 'c.ConsumptionDate',
  });

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM ENERGY_CONSUMPTION c
     JOIN MICROGRID_METER m ON c.MeterID = m.MeterID
     JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
     ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT c.ConsumptionID, c.MeterID, c.ConsumptionDate, c.UnitsConsumed,
            m.MeterNumber, m.MeterStatus,
            h.HouseID, h.OwnerName, h.Role AS HouseholdRole
     FROM ENERGY_CONSUMPTION c
     JOIN MICROGRID_METER m ON c.MeterID = m.MeterID
     JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
     ${whereClause}
     ORDER BY c.ConsumptionDate DESC, c.ConsumptionID DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    items: rows.map((r) => ({
      ...r,
      UnitsConsumed: round2(r.UnitsConsumed),
    })),
    pagination: buildPaginationMeta(Number(countRows[0].total), page, limit),
  };
}

export async function getConsumptionRecordById(consumptionId, user) {
  const [rows] = await pool.query(
    `SELECT c.ConsumptionID, c.MeterID, c.ConsumptionDate, c.UnitsConsumed,
            m.MeterNumber, m.MeterStatus,
            h.HouseID, h.OwnerName, h.Role AS HouseholdRole
     FROM ENERGY_CONSUMPTION c
     LEFT JOIN MICROGRID_METER m ON c.MeterID = m.MeterID
     LEFT JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
     WHERE c.ConsumptionID = ?`,
    [consumptionId]
  );

  if (rows.length === 0) {
    throw new AppError(`Consumption record ${consumptionId} not found`, 404, 'NOT_FOUND');
  }

  const record = rows[0];
  if (user.userRole !== 'ADMIN' && record.HouseID !== user.houseId) {
    throw new AppError('You do not have access to this consumption record', 403, 'FORBIDDEN');
  }

  return {
    ...record,
    UnitsConsumed: round2(record.UnitsConsumed),
  };
}

export async function createConsumptionRecord({ meterId, consumptionDate, unitsConsumed }, user) {
  return withTransaction(async (connection) => {
    let meterRow;

    if (user.userRole === 'ADMIN') {
      if (!meterId) {
        throw new AppError('MeterID is required', 400, 'VALIDATION_ERROR');
      }
      const [rows] = await connection.query(
        `SELECT m.MeterID, m.HouseID, m.MeterNumber, m.MeterStatus, h.OwnerName, h.Role AS HouseholdRole
         FROM MICROGRID_METER m
         LEFT JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
         WHERE m.MeterID = ?`,
        [meterId]
      );
      if (rows.length === 0) {
        throw new AppError(`Meter ${meterId} not found`, 404, 'NOT_FOUND');
      }
      meterRow = rows[0];
    } else {
      const [rows] = await connection.query(
        `SELECT m.MeterID, m.HouseID, m.MeterNumber, m.MeterStatus, h.OwnerName, h.Role AS HouseholdRole
         FROM MICROGRID_METER m
         JOIN HOUSEHOLD h ON m.HouseID = h.HouseID
         WHERE m.HouseID = ?`,
        [user.houseId]
      );
      if (rows.length === 0) {
        throw new AppError('No smart meter is assigned to your household', 404, 'NOT_FOUND');
      }
      meterRow = rows[0];
      if (meterId && meterId !== meterRow.MeterID) {
        throw new AppError(
          'You can only record consumption for your own household meter',
          403,
          'FORBIDDEN'
        );
      }
    }

    const [insertResult] = await connection.query(
      `INSERT INTO ENERGY_CONSUMPTION (MeterID, ConsumptionDate, UnitsConsumed)
       VALUES (?, ?, ?)`,
      [meterRow.MeterID, consumptionDate, unitsConsumed]
    );

    return {
      ConsumptionID: insertResult.insertId,
      MeterID: meterRow.MeterID,
      ConsumptionDate: consumptionDate,
      UnitsConsumed: round2(unitsConsumed),
      MeterNumber: meterRow.MeterNumber,
      MeterStatus: meterRow.MeterStatus,
      HouseID: meterRow.HouseID,
      OwnerName: meterRow.OwnerName,
      HouseholdRole: meterRow.HouseholdRole,
    };
  });
}

function resolvePeriodRange({ month, startDate, endDate }) {
  if (startDate || endDate) {
    const start = startDate ? parseDateString(startDate, 'startDate') : null;
    const end = endDate ? parseDateString(endDate, 'endDate') : null;
    if (start && end && start > end) {
      throw new AppError('startDate must be before or equal to endDate', 400, 'VALIDATION_ERROR');
    }
    return {
      mode: 'RANGE',
      month: null,
      startDate: start,
      endDate: end,
    };
  }

  if (month) {
    if (!/^\d{4}-\d{2}$/.test(month.trim())) {
      throw new AppError('month must be in YYYY-MM format', 400, 'VALIDATION_ERROR');
    }
    return {
      mode: 'MONTH',
      month: month.trim(),
      startDate: null,
      endDate: null,
    };
  }

  return {
    mode: 'LATEST_MONTH',
    month: null,
    startDate: null,
    endDate: null,
  };
}

/**
 * Resolves the active reporting period and computes household-level surplus/deficit
 * using matching generation and consumption records within that exact reporting period.
 */
export async function getPeriodEnergyBalance({
  connection = pool,
  user = null,
  houseId = null,
  month = null,
  startDate = null,
  endDate = null,
  ignoreUserScope = false,
} = {}) {
  const periodSpec = resolvePeriodRange({ month, startDate, endDate });

  let effectiveHouseId = null;
  if (!ignoreUserScope && user && user.userRole !== 'ADMIN') {
    effectiveHouseId = user.houseId;
  } else if (houseId) {
    effectiveHouseId = houseId;
  }

  let resolvedMonth = periodSpec.month;
  if (periodSpec.mode === 'LATEST_MONTH') {
    const [latestRows] = await connection.query(
      `SELECT DATE_FORMAT(MAX(activityDate), '%Y-%m') AS latestMonth
       FROM (
         SELECT MAX(GenerationDate) AS activityDate FROM ENERGY_GENERATION
         UNION ALL
         SELECT MAX(ConsumptionDate) AS activityDate FROM ENERGY_CONSUMPTION
       ) combined`
    );
    resolvedMonth = latestRows[0]?.latestMonth || null;
  }

  const genDateConditions = [];
  const genParams = [];
  const consDateConditions = [];
  const consParams = [];

  if (periodSpec.mode === 'RANGE') {
    if (periodSpec.startDate) {
      genDateConditions.push('g.GenerationDate >= ?');
      genParams.push(periodSpec.startDate);
      consDateConditions.push('c.ConsumptionDate >= ?');
      consParams.push(periodSpec.startDate);
    }
    if (periodSpec.endDate) {
      genDateConditions.push('g.GenerationDate <= ?');
      genParams.push(periodSpec.endDate);
      consDateConditions.push('c.ConsumptionDate <= ?');
      consParams.push(periodSpec.endDate);
    }
  } else if (resolvedMonth) {
    genDateConditions.push("DATE_FORMAT(g.GenerationDate, '%Y-%m') = ?");
    genParams.push(resolvedMonth);
    consDateConditions.push("DATE_FORMAT(c.ConsumptionDate, '%Y-%m') = ?");
    consParams.push(resolvedMonth);
  } else {
    // No energy records exist in database yet
    genDateConditions.push('1 = 0');
    consDateConditions.push('1 = 0');
  }

  const houseFilterClause = effectiveHouseId ? 'WHERE h.HouseID = ?' : '';
  const houseParams = effectiveHouseId ? [effectiveHouseId] : [];

  const [rows] = await connection.query(
    `SELECT
       h.HouseID,
       h.OwnerName,
       h.Address,
       h.Role AS HouseholdRole,
       m.MeterID,
       m.MeterNumber,
       m.MeterStatus,
       COALESCE(gen.totalGenerated, 0) AS generatedUnits,
       COALESCE(cons.totalConsumed, 0) AS consumedUnits
     FROM HOUSEHOLD h
     LEFT JOIN MICROGRID_METER m ON h.HouseID = m.HouseID
     LEFT JOIN (
       SELECT m2.HouseID, SUM(g.UnitsGenerated) AS totalGenerated
       FROM ENERGY_GENERATION g
       JOIN MICROGRID_METER m2 ON g.MeterID = m2.MeterID
       WHERE ${genDateConditions.join(' AND ')}
       GROUP BY m2.HouseID
     ) gen ON h.HouseID = gen.HouseID
     LEFT JOIN (
       SELECT m3.HouseID, SUM(c.UnitsConsumed) AS totalConsumed
       FROM ENERGY_CONSUMPTION c
       JOIN MICROGRID_METER m3 ON c.MeterID = m3.MeterID
       WHERE ${consDateConditions.join(' AND ')}
       GROUP BY m3.HouseID
     ) cons ON h.HouseID = cons.HouseID
     ${houseFilterClause}
     ORDER BY h.HouseID ASC`,
    [...genParams, ...consParams, ...houseParams]
  );

  let totalGeneratedInPeriod = 0;
  let totalConsumedInPeriod = 0;
  let totalSurplusInPeriod = 0;
  let totalDeficitInPeriod = 0;

  const households = rows.map((row) => {
    const generated = round2(row.generatedUnits);
    const consumed = round2(row.consumedUnits);
    const net = round2(generated - consumed);
    const surplus = net > 0 ? net : 0;
    const deficit = net < 0 ? round2(-net) : 0;

    totalGeneratedInPeriod = round2(totalGeneratedInPeriod + generated);
    totalConsumedInPeriod = round2(totalConsumedInPeriod + consumed);
    totalSurplusInPeriod = round2(totalSurplusInPeriod + surplus);
    totalDeficitInPeriod = round2(totalDeficitInPeriod + deficit);

    return {
      houseId: row.HouseID,
      ownerName: row.OwnerName,
      address: row.Address,
      householdRole: row.HouseholdRole,
      meterId: row.MeterID,
      meterNumber: row.MeterNumber,
      meterStatus: row.MeterStatus,
      generatedUnits: generated,
      consumedUnits: consumed,
      netBalance: net,
      surplusUnits: surplus,
      deficitUnits: deficit,
    };
  });

  const periodLabel =
    periodSpec.mode === 'RANGE'
      ? `${periodSpec.startDate || '...'} to ${periodSpec.endDate || '...'}`
      : resolvedMonth || 'No recorded period';

  return {
    reportingPeriod: {
      mode: periodSpec.mode,
      month: resolvedMonth,
      startDate: periodSpec.startDate,
      endDate: periodSpec.endDate,
      label: periodLabel,
    },
    totals: {
      generatedUnits: totalGeneratedInPeriod,
      consumedUnits: totalConsumedInPeriod,
      surplusUnits: totalSurplusInPeriod,
      deficitUnits: totalDeficitInPeriod,
    },
    households,
  };
}

export async function getMonthlyHouseholdBreakdown({ user, houseId = null, startDate = null, endDate = null }) {
  const effectiveHouseId = user.userRole !== 'ADMIN' ? user.houseId : houseId;

  const genConditions = [];
  const genParams = [];
  const consConditions = [];
  const consParams = [];

  if (effectiveHouseId) {
    genConditions.push('m.HouseID = ?');
    genParams.push(effectiveHouseId);
    consConditions.push('m.HouseID = ?');
    consParams.push(effectiveHouseId);
  }
  if (startDate) {
    genConditions.push('g.GenerationDate >= ?');
    genParams.push(startDate);
    consConditions.push('c.ConsumptionDate >= ?');
    consParams.push(startDate);
  }
  if (endDate) {
    genConditions.push('g.GenerationDate <= ?');
    genParams.push(endDate);
    consConditions.push('c.ConsumptionDate <= ?');
    consParams.push(endDate);
  }

  const genWhere = genConditions.length > 0 ? `WHERE ${genConditions.join(' AND ')}` : '';
  const consWhere = consConditions.length > 0 ? `WHERE ${consConditions.join(' AND ')}` : '';

  const [rows] = await connectionQueryHelper(
    `SELECT
       combined.HouseID,
       h.OwnerName,
       h.Role AS HouseholdRole,
       combined.PeriodMonth,
       ROUND(SUM(combined.GenUnits), 2) AS GeneratedUnits,
       ROUND(SUM(combined.ConsUnits), 2) AS ConsumedUnits
     FROM (
       SELECT m.HouseID,
              DATE_FORMAT(g.GenerationDate, '%Y-%m') AS PeriodMonth,
              g.UnitsGenerated AS GenUnits,
              0 AS ConsUnits
       FROM ENERGY_GENERATION g
       JOIN MICROGRID_METER m ON g.MeterID = m.MeterID
       ${genWhere}
       UNION ALL
       SELECT m.HouseID,
              DATE_FORMAT(c.ConsumptionDate, '%Y-%m') AS PeriodMonth,
              0 AS GenUnits,
              c.UnitsConsumed AS ConsUnits
       FROM ENERGY_CONSUMPTION c
       JOIN MICROGRID_METER m ON c.MeterID = m.MeterID
       ${consWhere}
     ) combined
     JOIN HOUSEHOLD h ON combined.HouseID = h.HouseID
     GROUP BY combined.HouseID, h.OwnerName, h.Role, combined.PeriodMonth
     ORDER BY combined.PeriodMonth DESC, combined.HouseID ASC`,
    [...genParams, ...consParams]
  );

  return rows.map((row) => {
    const generated = round2(row.GeneratedUnits);
    const consumed = round2(row.ConsumedUnits);
    const net = round2(generated - consumed);
    return {
      houseId: row.HouseID,
      ownerName: row.OwnerName,
      householdRole: row.HouseholdRole,
      periodMonth: row.PeriodMonth,
      generatedUnits: generated,
      consumedUnits: consumed,
      surplusUnits: net > 0 ? net : 0,
      deficitUnits: net < 0 ? round2(-net) : 0,
    };
  });
}

async function connectionQueryHelper(sql, params) {
  return pool.query(sql, params);
}
