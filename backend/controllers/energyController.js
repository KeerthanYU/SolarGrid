import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createConsumptionRecord,
  createGenerationRecord,
  getConsumptionRecordById,
  getGenerationRecordById,
  getMonthlyHouseholdBreakdown,
  getPeriodEnergyBalance,
  listConsumptionRecords,
  listGenerationRecords,
} from '../services/energyService.js';
import {
  parseOptionalDateString,
  parsePagination,
  parsePositiveInt,
} from '../utils/validators.js';

export const listGeneration = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const startDate = parseOptionalDateString(req.query.startDate, 'startDate');
  const endDate = parseOptionalDateString(req.query.endDate, 'endDate');
  const houseId = req.query.houseId
    ? parsePositiveInt(req.query.houseId, 'houseId')
    : null;
  const meterId = req.query.meterId
    ? parsePositiveInt(req.query.meterId, 'meterId')
    : null;

  const result = await listGenerationRecords({
    user: req.user,
    page,
    limit,
    offset,
    startDate,
    endDate,
    houseId,
    meterId,
  });

  res.status(200).json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
});

export const getGenerationById = asyncHandler(async (req, res) => {
  const record = await getGenerationRecordById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    data: record,
  });
});

export const createGeneration = asyncHandler(async (req, res) => {
  const record = await createGenerationRecord(req.validatedBody, req.user);
  res.status(201).json({
    success: true,
    data: record,
  });
});

export const listConsumption = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const startDate = parseOptionalDateString(req.query.startDate, 'startDate');
  const endDate = parseOptionalDateString(req.query.endDate, 'endDate');
  const houseId = req.query.houseId
    ? parsePositiveInt(req.query.houseId, 'houseId')
    : null;
  const meterId = req.query.meterId
    ? parsePositiveInt(req.query.meterId, 'meterId')
    : null;

  const result = await listConsumptionRecords({
    user: req.user,
    page,
    limit,
    offset,
    startDate,
    endDate,
    houseId,
    meterId,
  });

  res.status(200).json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
});

export const getConsumptionById = asyncHandler(async (req, res) => {
  const record = await getConsumptionRecordById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    data: record,
  });
});

export const createConsumption = asyncHandler(async (req, res) => {
  const record = await createConsumptionRecord(req.validatedBody, req.user);
  res.status(201).json({
    success: true,
    data: record,
  });
});

export const getEnergyBalance = asyncHandler(async (req, res) => {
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
