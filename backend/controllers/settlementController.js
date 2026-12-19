import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createSettlement,
  getSettlementById,
  listSettlements,
  updateSettlement,
} from '../services/settlementService.js';
import {
  SETTLEMENT_STATUSES,
  parseEnum,
  parsePagination,
  parsePositiveInt,
} from '../utils/validators.js';

export const getSettlements = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const status = req.query.status
    ? parseEnum(req.query.status, SETTLEMENT_STATUSES, 'status')
    : null;
  const month = typeof req.query.month === 'string' && req.query.month.trim()
    ? req.query.month.trim()
    : null;
  const contractId = req.query.contractId
    ? parsePositiveInt(req.query.contractId, 'contractId')
    : null;

  const result = await listSettlements({
    user: req.user,
    page,
    limit,
    offset,
    month,
    status,
    contractId,
  });

  res.status(200).json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
});

export const getSettlement = asyncHandler(async (req, res) => {
  const settlement = await getSettlementById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    data: settlement,
  });
});

export const postSettlement = asyncHandler(async (req, res) => {
  const created = await createSettlement(req.validatedBody);
  res.status(201).json({
    success: true,
    data: created,
  });
});

export const putSettlement = asyncHandler(async (req, res) => {
  const updated = await updateSettlement(req.params.id, req.validatedBody);
  res.status(200).json({
    success: true,
    data: updated,
  });
});
