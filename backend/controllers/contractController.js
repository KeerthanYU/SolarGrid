import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createContract,
  deleteContract,
  getContractById,
  listContracts,
  listEligibleSellers,
  listTradingParticipants,
  updateContract,
} from '../services/contractService.js';
import {
  CONTRACT_STATUSES,
  parseEnum,
  parseOptionalDateString,
  parsePagination,
  parsePositiveInt,
} from '../utils/validators.js';

export const getContracts = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const status = req.query.status
    ? parseEnum(req.query.status, CONTRACT_STATUSES, 'status')
    : null;
  const startDate = parseOptionalDateString(req.query.startDate, 'startDate');
  const endDate = parseOptionalDateString(req.query.endDate, 'endDate');
  const sellerHouseId = req.query.sellerHouseId
    ? parsePositiveInt(req.query.sellerHouseId, 'sellerHouseId')
    : null;
  const buyerHouseId = req.query.buyerHouseId
    ? parsePositiveInt(req.query.buyerHouseId, 'buyerHouseId')
    : null;

  const result = await listContracts({
    user: req.user,
    page,
    limit,
    offset,
    status,
    startDate,
    endDate,
    sellerHouseId,
    buyerHouseId,
  });

  res.status(200).json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
});

export const getContract = asyncHandler(async (req, res) => {
  const contract = await getContractById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    data: contract,
  });
});

export const getEligibleSellers = asyncHandler(async (req, res) => {
  const month = typeof req.query.month === 'string' && req.query.month.trim()
    ? req.query.month.trim()
    : null;
  const startDate = parseOptionalDateString(req.query.startDate, 'startDate');
  const endDate = parseOptionalDateString(req.query.endDate, 'endDate');

  const data = await listEligibleSellers({ month, startDate, endDate });
  res.status(200).json({
    success: true,
    data,
  });
});

export const getTradingParticipants = asyncHandler(async (req, res) => {
  const month = typeof req.query.month === 'string' && req.query.month.trim()
    ? req.query.month.trim()
    : null;
  const startDate = parseOptionalDateString(req.query.startDate, 'startDate');
  const endDate = parseOptionalDateString(req.query.endDate, 'endDate');

  const data = await listTradingParticipants({
    user: req.user,
    month,
    startDate,
    endDate,
  });
  res.status(200).json({
    success: true,
    data,
  });
});

export const postContract = asyncHandler(async (req, res) => {
  const created = await createContract(req.validatedBody, req.user);
  res.status(201).json({
    success: true,
    data: created,
  });
});

export const putContract = asyncHandler(async (req, res) => {
  const updated = await updateContract(req.params.id, req.validatedBody, req.user);
  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const removeContract = asyncHandler(async (req, res) => {
  const result = await deleteContract(req.params.id);
  res.status(200).json({
    success: true,
    data: result,
    message: `Contract ${req.params.id} deleted successfully`,
  });
});
