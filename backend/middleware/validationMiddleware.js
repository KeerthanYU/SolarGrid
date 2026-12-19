import { AppError } from '../utils/appError.js';
import {
  ACCOUNT_STATUSES,
  CONTRACT_STATUSES,
  HOUSEHOLD_ROLES,
  METER_STATUSES,
  SETTLEMENT_STATUSES,
  parseDateString,
  parseEmail,
  parseEnum,
  parsePositiveDecimal,
  parsePositiveInt,
  parseRequiredString,
} from '../utils/validators.js';

export function validateIdParam(paramName = 'id') {
  return (req, res, next) => {
    try {
      req.params[paramName] = parsePositiveInt(req.params[paramName], paramName);
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function validateBody(validator) {
  return (req, res, next) => {
    try {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        throw new AppError('Request body must be a JSON object', 400, 'VALIDATION_ERROR');
      }
      req.validatedBody = validator(req.body, req);
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function validateLoginBody(body) {
  const email = parseEmail(body.email);
  if (typeof body.password !== 'string' || !body.password) {
    throw new AppError('Password is required', 400, 'VALIDATION_ERROR');
  }
  return { email, password: body.password };
}

export function validateCreateUserBody(body) {
  const name = parseRequiredString(body.name, 'Name', 100);
  const email = parseEmail(body.email);

  if (typeof body.password !== 'string' || body.password.length < 8) {
    throw new AppError('Password must be at least 8 characters long', 400, 'VALIDATION_ERROR');
  }

  // Never allow public or API creation of ADMIN via standard user endpoint
  const userRole = parseEnum(body.userRole, ['PROSUMER', 'CONSUMER'], 'UserRole');
  const houseId = parsePositiveInt(body.houseId, 'HouseID');
  const accountStatus =
    body.accountStatus !== undefined
      ? parseEnum(body.accountStatus, ACCOUNT_STATUSES, 'AccountStatus')
      : 'ACTIVE';

  return { name, email, password: body.password, userRole, houseId, accountStatus };
}

export function validateHouseholdBody(body) {
  const ownerName = parseRequiredString(body.ownerName, 'OwnerName', 100);
  const address = parseRequiredString(body.address, 'Address', 200);
  const role = parseEnum(body.role, HOUSEHOLD_ROLES, 'Role');
  return { ownerName, address, role };
}

export function validateMeterBody(body, req) {
  const isUpdate = req.method === 'PUT';
  const result = {};

  if (!isUpdate || body.houseId !== undefined) {
    result.houseId =
      body.houseId === null ? null : parsePositiveInt(body.houseId, 'HouseID');
  }
  if (!isUpdate || body.meterNumber !== undefined) {
    result.meterNumber = parseRequiredString(body.meterNumber, 'MeterNumber', 30);
  }
  if (!isUpdate || body.installationDate !== undefined) {
    result.installationDate = parseDateString(body.installationDate, 'InstallationDate');
  }
  if (!isUpdate || body.meterStatus !== undefined) {
    result.meterStatus =
      body.meterStatus !== undefined
        ? parseEnum(body.meterStatus, METER_STATUSES, 'MeterStatus')
        : 'ACTIVE';
  }

  if (isUpdate && Object.keys(result).length === 0) {
    throw new AppError('At least one field must be provided to update meter', 400, 'VALIDATION_ERROR');
  }
  return result;
}

export function validateGenerationBody(body) {
  const meterId = body.meterId !== undefined && body.meterId !== null
    ? parsePositiveInt(body.meterId, 'MeterID')
    : null;
  const generationDate = parseDateString(body.generationDate, 'GenerationDate');
  const unitsGenerated = parsePositiveDecimal(body.unitsGenerated, 'UnitsGenerated', {
    allowZero: true,
  });
  return { meterId, generationDate, unitsGenerated };
}

export function validateConsumptionBody(body) {
  const meterId = body.meterId !== undefined && body.meterId !== null
    ? parsePositiveInt(body.meterId, 'MeterID')
    : null;
  const consumptionDate = parseDateString(body.consumptionDate, 'ConsumptionDate');
  const unitsConsumed = parsePositiveDecimal(body.unitsConsumed, 'UnitsConsumed', {
    allowZero: true,
  });
  return { meterId, consumptionDate, unitsConsumed };
}

export function validateCreateContractBody(body) {
  const sellerHouseId = parsePositiveInt(body.sellerHouseId, 'SellerHouseID');
  const buyerHouseId = parsePositiveInt(body.buyerHouseId, 'BuyerHouseID');
  if (sellerHouseId === buyerHouseId) {
    throw new AppError(
      'Seller and buyer households must be different',
      400,
      'VALIDATION_ERROR'
    );
  }
  const contractDate = parseDateString(body.contractDate, 'ContractDate');
  const unitsAgreed = parsePositiveDecimal(body.unitsAgreed, 'UnitsAgreed', {
    allowZero: false,
  });
  const pricePerUnit = parsePositiveDecimal(body.pricePerUnit, 'PricePerUnit', {
    allowZero: false,
  });
  const contractStatus =
    body.contractStatus !== undefined
      ? parseEnum(body.contractStatus, CONTRACT_STATUSES, 'ContractStatus')
      : 'ACTIVE';

  return {
    sellerHouseId,
    buyerHouseId,
    contractDate,
    unitsAgreed,
    pricePerUnit,
    contractStatus,
  };
}

export function validateUpdateContractBody(body) {
  const result = {};
  if (body.sellerHouseId !== undefined) {
    result.sellerHouseId = parsePositiveInt(body.sellerHouseId, 'SellerHouseID');
  }
  if (body.buyerHouseId !== undefined) {
    result.buyerHouseId = parsePositiveInt(body.buyerHouseId, 'BuyerHouseID');
  }
  if (body.contractDate !== undefined) {
    result.contractDate = parseDateString(body.contractDate, 'ContractDate');
  }
  if (body.unitsAgreed !== undefined) {
    result.unitsAgreed = parsePositiveDecimal(body.unitsAgreed, 'UnitsAgreed', {
      allowZero: false,
    });
  }
  if (body.pricePerUnit !== undefined) {
    result.pricePerUnit = parsePositiveDecimal(body.pricePerUnit, 'PricePerUnit', {
      allowZero: false,
    });
  }
  if (body.contractStatus !== undefined) {
    result.contractStatus = parseEnum(
      body.contractStatus,
      CONTRACT_STATUSES,
      'ContractStatus'
    );
  }

  if (Object.keys(result).length === 0) {
    throw new AppError(
      'At least one field must be provided to update contract',
      400,
      'VALIDATION_ERROR'
    );
  }
  return result;
}

export function validateCreateSettlementBody(body) {
  const contractId = parsePositiveInt(body.contractId, 'ContractID');
  const settlementMonth = parseRequiredString(body.settlementMonth, 'SettlementMonth', 20);
  const unitsTransferred = parsePositiveDecimal(
    body.unitsTransferred,
    'UnitsTransferred',
    { allowZero: true }
  );
  const settlementStatus =
    body.settlementStatus !== undefined
      ? parseEnum(body.settlementStatus, SETTLEMENT_STATUSES, 'SettlementStatus')
      : 'PENDING';

  return {
    contractId,
    settlementMonth,
    unitsTransferred,
    settlementStatus,
  };
}

export function validateUpdateSettlementBody(body) {
  const result = {};
  if (body.settlementMonth !== undefined) {
    result.settlementMonth = parseRequiredString(
      body.settlementMonth,
      'SettlementMonth',
      20
    );
  }
  if (body.unitsTransferred !== undefined) {
    result.unitsTransferred = parsePositiveDecimal(
      body.unitsTransferred,
      'UnitsTransferred',
      { allowZero: true }
    );
  }
  if (body.settlementStatus !== undefined) {
    result.settlementStatus = parseEnum(
      body.settlementStatus,
      SETTLEMENT_STATUSES,
      'SettlementStatus'
    );
  }

  if (Object.keys(result).length === 0) {
    throw new AppError(
      'At least one field must be provided to update settlement',
      400,
      'VALIDATION_ERROR'
    );
  }
  return result;
}
