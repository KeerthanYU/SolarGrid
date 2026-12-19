import { AppError } from '../utils/appError.js';

const DB_CONNECTION_ERRORS = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'ETIMEDOUT',
  'ECONNRESET',
  'PROTOCOL_CONNECTION_LOST',
  'ER_ACCESS_DENIED_ERROR',
  'ER_BAD_DB_ERROR',
]);

function mapCheckConstraintMessage(sqlMessage = '') {
  const msg = String(sqlMessage);
  if (msg.includes('CHK_DIFFERENT_HOUSES')) {
    return 'Seller and buyer households must be different';
  }
  if (msg.toLowerCase().includes('role') && !msg.toLowerCase().includes('userrole')) {
    return 'Household Role must be PROSUMER, CONSUMER, or BOTH';
  }
  if (msg.toLowerCase().includes('meterstatus')) {
    return 'MeterStatus must be ACTIVE, INACTIVE, or MAINTENANCE';
  }
  if (msg.toLowerCase().includes('unitsgenerated')) {
    return 'UnitsGenerated must be greater than or equal to 0';
  }
  if (msg.toLowerCase().includes('unitsconsumed')) {
    return 'UnitsConsumed must be greater than or equal to 0';
  }
  if (msg.toLowerCase().includes('unitsagreed')) {
    return 'UnitsAgreed must be greater than 0';
  }
  if (msg.toLowerCase().includes('priceperunit')) {
    return 'PricePerUnit must be greater than 0';
  }
  if (msg.toLowerCase().includes('contractstatus')) {
    return 'ContractStatus must be ACTIVE, COMPLETED, or CANCELLED';
  }
  if (msg.toLowerCase().includes('unitstransferred')) {
    return 'UnitsTransferred must be greater than or equal to 0';
  }
  if (msg.toLowerCase().includes('settlementstatus')) {
    return 'SettlementStatus must be PENDING, PAID, or FAILED';
  }
  if (msg.toLowerCase().includes('userrole')) {
    return 'UserRole must be ADMIN, PROSUMER, or CONSUMER';
  }
  if (msg.toLowerCase().includes('accountstatus')) {
    return 'AccountStatus must be ACTIVE or INACTIVE';
  }
  return 'A database validation rule was violated';
}

function mapDuplicateEntryMessage(sqlMessage = '') {
  const msg = String(sqlMessage).toLowerCase();
  if (msg.includes('email')) {
    return 'An account with this email address already exists';
  }
  if (msg.includes('meternumber')) {
    return 'A meter with this meter number already exists';
  }
  if (msg.includes('houseid') || msg.includes('uq_meter_household')) {
    return 'This household already has an assigned smart meter';
  }
  return 'A duplicate record conflicts with an existing unique constraint';
}

function mapMySqlError(err) {
  if (!err || typeof err !== 'object') {
    return null;
  }

  if (DB_CONNECTION_ERRORS.has(err.code)) {
    return new AppError(
      'Database service is currently unavailable',
      503,
      'DATABASE_UNAVAILABLE'
    );
  }

  // Trigger SIGNAL SQLSTATE '45000' (e.g., CHECK_SELLER)
  if (err.errno === 1644 || err.sqlState === '45000') {
    const cleanMessage =
      typeof err.sqlMessage === 'string' && err.sqlMessage.trim()
        ? err.sqlMessage.trim()
        : 'Operation rejected by database business rule trigger';
    return new AppError(cleanMessage, 400, 'TRIGGER_VALIDATION_ERROR');
  }

  // CHECK constraint violation
  if (err.errno === 3819 || err.code === 'ER_CHECK_CONSTRAINT_VIOLATED') {
    return new AppError(
      mapCheckConstraintMessage(err.sqlMessage),
      400,
      'CHECK_CONSTRAINT_VIOLATION'
    );
  }

  // Duplicate entry
  if (err.errno === 1062 || err.code === 'ER_DUP_ENTRY') {
    return new AppError(
      mapDuplicateEntryMessage(err.sqlMessage),
      409,
      'DUPLICATE_ENTRY'
    );
  }

  // Referenced parent missing (INSERT / UPDATE)
  if (err.errno === 1452 || err.code === 'ER_NO_REFERENCED_ROW_2') {
    return new AppError(
      'Referenced parent record does not exist',
      400,
      'FOREIGN_KEY_VIOLATION'
    );
  }

  // Child rows prevent delete/update
  if (err.errno === 1451 || err.code === 'ER_ROW_IS_REFERENCED_2') {
    return new AppError(
      'Cannot delete or modify record because dependent records exist',
      409,
      'FOREIGN_KEY_CONFLICT'
    );
  }

  if (err.errno === 1406 || err.code === 'ER_DATA_TOO_LONG') {
    return new AppError('One or more input fields exceed maximum allowed length', 400, 'VALIDATION_ERROR');
  }

  if (err.errno === 1292 || err.code === 'ER_TRUNCATED_WRONG_VALUE') {
    return new AppError('Invalid date or numeric value provided', 400, 'VALIDATION_ERROR');
  }

  if (err.errno === 1048 || err.code === 'ER_BAD_NULL_ERROR') {
    return new AppError('Required field cannot be null', 400, 'VALIDATION_ERROR');
  }

  return null;
}

export function notFoundHandler(req, res, next) {
  next(new AppError(`Route ${req.method} ${req.originalUrl} not found`, 404, 'NOT_FOUND'));
}

export function errorHandler(err, req, res, _next) {
  let mapped = err;

  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    mapped = new AppError('Malformed JSON payload', 400, 'INVALID_JSON');
  } else if (!(err instanceof AppError)) {
    const dbMapped = mapMySqlError(err);
    if (dbMapped) {
      mapped = dbMapped;
    }
  }

  const statusCode = mapped instanceof AppError ? mapped.statusCode : 500;
  const code = mapped instanceof AppError ? mapped.code : 'INTERNAL_SERVER_ERROR';
  const message =
    mapped instanceof AppError
      ? mapped.message
      : 'An unexpected server error occurred';

  if (statusCode >= 500 && process.env.NODE_ENV !== 'test') {
    console.error(`[ERROR ${statusCode}] ${req.method} ${req.originalUrl}:`, err?.message || err);
  }

  const payload = {
    success: false,
    error: {
      code,
      message,
    },
  };

  if (mapped instanceof AppError && mapped.details) {
    payload.error.details = mapped.details;
  }

  res.status(statusCode).json(payload);
}
