import { AppError } from './appError.js';

export const HOUSEHOLD_ROLES = ['PROSUMER', 'CONSUMER', 'BOTH'];
export const METER_STATUSES = ['ACTIVE', 'INACTIVE', 'MAINTENANCE'];
export const CONTRACT_STATUSES = ['ACTIVE', 'COMPLETED', 'CANCELLED'];
export const SETTLEMENT_STATUSES = ['PENDING', 'PAID', 'FAILED'];
export const USER_ROLES = ['ADMIN', 'PROSUMER', 'CONSUMER'];
export const ACCOUNT_STATUSES = ['ACTIVE', 'INACTIVE'];

export function parsePositiveInt(value, fieldName = 'id') {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(`${fieldName} must be a positive integer`, 400, 'VALIDATION_ERROR');
  }
  return num;
}

export function parsePositiveDecimal(value, fieldName, { allowZero = false } = {}) {
  if (value === undefined || value === null || value === '') {
    throw new AppError(`${fieldName} is required`, 400, 'VALIDATION_ERROR');
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new AppError(`${fieldName} must be a valid number`, 400, 'VALIDATION_ERROR');
  }
  if (allowZero ? num < 0 : num <= 0) {
    const comparator = allowZero ? 'greater than or equal to 0' : 'greater than 0';
    throw new AppError(`${fieldName} must be ${comparator}`, 400, 'VALIDATION_ERROR');
  }
  return Math.round(num * 100) / 100;
}

export function parseDateString(value, fieldName = 'date') {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    throw new AppError(`${fieldName} must be in YYYY-MM-DD format`, 400, 'VALIDATION_ERROR');
  }
  const trimmed = value.trim();
  const [year, month, day] = trimmed.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    throw new AppError(`${fieldName} is not a valid calendar date`, 400, 'VALIDATION_ERROR');
  }
  return trimmed;
}

export function parseOptionalDateString(value, fieldName) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  return parseDateString(value, fieldName);
}

export function parseEnum(value, allowedValues, fieldName) {
  if (typeof value !== 'string') {
    throw new AppError(
      `${fieldName} must be one of: ${allowedValues.join(', ')}`,
      400,
      'VALIDATION_ERROR'
    );
  }
  const normalized = value.trim().toUpperCase();
  if (!allowedValues.includes(normalized)) {
    throw new AppError(
      `${fieldName} must be one of: ${allowedValues.join(', ')}`,
      400,
      'VALIDATION_ERROR'
    );
  }
  return normalized;
}

export function parseRequiredString(value, fieldName, maxLength = 255) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(`${fieldName} is required`, 400, 'VALIDATION_ERROR');
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new AppError(
      `${fieldName} must not exceed ${maxLength} characters`,
      400,
      'VALIDATION_ERROR'
    );
  }
  return trimmed;
}

export function parseEmail(value) {
  const email = parseRequiredString(value, 'Email', 150).toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    throw new AppError('Email must be a valid email address', 400, 'VALIDATION_ERROR');
  }
  return email;
}

export function parsePagination(query) {
  const pageRaw = query.page !== undefined ? Number(query.page) : 1;
  const limitRaw = query.limit !== undefined ? Number(query.limit) : 20;
  const page = Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const limit = Number.isInteger(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 100) : 20;
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

export function buildPaginationMeta(total, page, limit) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    total,
    page,
    limit,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}
