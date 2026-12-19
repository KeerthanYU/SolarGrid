import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import app from '../app.js';

process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'test_solargrid_super_secret_key_for_unit_tests_only_12345';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';

let server;
let baseUrl;
let originalQuery;
let originalGetConnection;

const ADMIN_HASH = bcrypt.hashSync('AdminPass123!', 4);
const PROSUMER_HASH = bcrypt.hashSync('ProsumerPass123!', 4);

const USERS = {
  1: {
    UserID: 1,
    HouseID: null,
    Name: 'Grid Admin',
    Email: 'admin@solargrid.local',
    PasswordHash: ADMIN_HASH,
    UserRole: 'ADMIN',
    AccountStatus: 'ACTIVE',
    CreatedAt: '2026-02-01 10:00:00',
    HouseholdOwnerName: null,
    HouseholdAddress: null,
    HouseholdRole: null,
    MeterID: null,
    MeterNumber: null,
    MeterStatus: null,
  },
  2: {
    UserID: 2,
    HouseID: 1,
    Name: 'Rahul Sharma',
    Email: 'rahul@solargrid.local',
    PasswordHash: PROSUMER_HASH,
    UserRole: 'PROSUMER',
    AccountStatus: 'ACTIVE',
    CreatedAt: '2026-02-01 10:00:00',
    HouseholdOwnerName: 'Rahul Sharma',
    HouseholdAddress: 'Whitefield, Bangalore',
    HouseholdRole: 'PROSUMER',
    MeterID: 1,
    MeterNumber: 'MTR1001',
    MeterStatus: 'ACTIVE',
  },
};

function extractCookies(response) {
  const setCookies = response.headers.getSetCookie?.() || [];
  const jar = {};
  for (const header of setCookies) {
    const [pair] = header.split(';');
    const eqIndex = pair.indexOf('=');
    if (eqIndex > 0) {
      jar[pair.slice(0, eqIndex).trim()] = pair.slice(eqIndex + 1).trim();
    }
  }
  return jar;
}

function formatCookieHeader(jar) {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

let customQueryHandler = null;

before(async () => {
  originalQuery = pool.query.bind(pool);
  originalGetConnection = pool.getConnection.bind(pool);

  const mockQuery = async (sql, params = []) => {
    if (customQueryHandler) {
      const handled = await customQueryHandler(sql, params);
      if (handled !== undefined) {
        return handled;
      }
    }

    const norm = sql.replace(/\s+/g, ' ').trim();
    if (norm.includes('FROM USER_ACCOUNT') && norm.includes('WHERE u.Email = ?')) {
      const match = Object.values(USERS).find((u) => u.Email === params[0]);
      return [match ? [match] : []];
    }
    if (norm.includes('FROM USER_ACCOUNT') && norm.includes('WHERE UserID = ?')) {
      const user = USERS[params[0]];
      return [user ? [user] : []];
    }
    return [[]];
  };

  pool.query = mockQuery;
  pool.getConnection = async () => ({
    query: mockQuery,
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
  });

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const address = server.address();
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve();
    });
  });
});

beforeEach(() => {
  customQueryHandler = null;
});

after(async () => {
  pool.query = originalQuery;
  pool.getConnection = originalGetConnection;
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

async function loginAs(email, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const jar = extractCookies(res);
  return { cookie: formatCookieHeader(jar), csrf: jar['XSRF-TOKEN'] };
}

test('Dashboard summary separates stored totals from period-matched surplus/deficit calculations', async () => {
  const { cookie } = await loginAs('admin@solargrid.local', 'AdminPass123!');

  customQueryHandler = async (sql) => {
    const norm = sql.replace(/\s+/g, ' ').trim();
    if (norm.includes('AS generatedUnits') && norm.includes('AS consumedUnits')) {
      return [[
        { HouseID: 1, OwnerName: 'Rahul Sharma', Address: 'Whitefield', HouseholdRole: 'PROSUMER', MeterID: 1, MeterNumber: 'MTR1001', MeterStatus: 'ACTIVE', generatedUnits: 33.5, consumedUnits: 8.0 },
        { HouseID: 2, OwnerName: 'Ananya Rao', Address: 'Marathahalli', HouseholdRole: 'CONSUMER', MeterID: 2, MeterNumber: 'MTR1002', MeterStatus: 'ACTIVE', generatedUnits: 0.0, consumedUnits: 14.0 },
        { HouseID: 3, OwnerName: 'Kiran Kumar', Address: 'KR Puram', HouseholdRole: 'PROSUMER', MeterID: 3, MeterNumber: 'MTR1003', MeterStatus: 'ACTIVE', generatedUnits: 37.5, consumedUnits: 9.0 },
        { HouseID: 4, OwnerName: 'Priya Nair', Address: 'Mahadevapura', HouseholdRole: 'CONSUMER', MeterID: 4, MeterNumber: 'MTR1004', MeterStatus: 'ACTIVE', generatedUnits: 0.0, consumedUnits: 16.0 },
        { HouseID: 5, OwnerName: 'Arjun Reddy', Address: 'Brookefield', HouseholdRole: 'BOTH', MeterID: 5, MeterNumber: 'MTR1005', MeterStatus: 'ACTIVE', generatedUnits: 12.0, consumedUnits: 10.0 },
      ]];
    }
    if (norm.includes('FROM HOUSEHOLD h') && norm.includes('totalHouseholds')) {
      return [[{ totalHouseholds: 5, prosumerCount: 2, consumerCount: 2, bothCount: 1 }]];
    }
    if (norm.includes('FROM MICROGRID_METER m') && norm.includes('totalMeters')) {
      return [[{ totalMeters: 5, activeMeters: 5, inactiveMeters: 0, maintenanceMeters: 0 }]];
    }
    if (norm.includes('COALESCE(SUM(g.UnitsGenerated), 0)')) {
      return [[{ totalGeneration: 83.0 }]];
    }
    if (norm.includes('COALESCE(SUM(c.UnitsConsumed), 0)')) {
      return [[{ totalConsumption: 57.0 }]];
    }
    if (norm.includes('FROM P2P_CONTRACT c') && norm.includes('totalContracts')) {
      return [[{
        totalContracts: 3,
        activeContracts: 2,
        completedContracts: 1,
        cancelledContracts: 0,
        totalUnitsAgreed: 27.0,
        totalAgreedValue: 138.5,
      }]];
    }
    if (norm.includes('FROM MONTHLY_SETTLEMENT s') && norm.includes('GROUP BY s.SettlementStatus')) {
      return [[
        { SettlementStatus: 'PENDING', count: 2, totalUnits: 13.0 },
        { SettlementStatus: 'PAID', count: 1, totalUnits: 12.0 },
      ]];
    }
    if (norm.includes('AS latestMonth')) {
      return [[{ latestMonth: '2026-02' }]];
    }
  };

  const res = await fetch(`${baseUrl}/api/dashboard/summary`, {
    headers: { Cookie: cookie },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.scope, 'MICROGRID');
  assert.equal(body.data.totalHouseholds, 5);
  assert.equal(body.data.activeMeters, 5);
  assert.equal(body.data.totalGeneration, 83);
  assert.equal(body.data.totalConsumption, 57);
  assert.equal(body.data.activeContracts, 2);
  // Household-level surplus sum: (33.5-8) + (37.5-9) + (12-10) = 25.5 + 28.5 + 2 = 56
  assert.equal(body.data.calculatedPeriodBalance.surplusInPeriod, 56);
  // Household-level deficit sum: 14 + 16 = 30
  assert.equal(body.data.calculatedPeriodBalance.deficitInPeriod, 30);
});

test('Dashboard summary scopes queries to own HouseID for non-admin users', async () => {
  const { cookie } = await loginAs('rahul@solargrid.local', 'ProsumerPass123!');
  const seenParams = [];

  customQueryHandler = async (sql, params) => {
    seenParams.push(params);
    const norm = sql.replace(/\s+/g, ' ').trim();
    if (norm.includes('totalHouseholds')) return [[{ totalHouseholds: 1, prosumerCount: 1, consumerCount: 0, bothCount: 0 }]];
    if (norm.includes('totalMeters')) return [[{ totalMeters: 1, activeMeters: 1, inactiveMeters: 0, maintenanceMeters: 0 }]];
    if (norm.includes('totalGeneration')) return [[{ totalGeneration: 33.5 }]];
    if (norm.includes('totalConsumption')) return [[{ totalConsumption: 8.0 }]];
    if (norm.includes('totalContracts')) return [[{ totalContracts: 1, activeContracts: 1, completedContracts: 0, cancelledContracts: 0, totalUnitsAgreed: 10, totalAgreedValue: 50 }]];
    if (norm.includes('GROUP BY s.SettlementStatus')) return [[{ SettlementStatus: 'PENDING', count: 1, totalUnits: 8.0 }]];
    if (norm.includes('AS latestMonth')) return [[{ latestMonth: '2026-02' }]];
    if (norm.includes('AS generatedUnits')) {
      return [[{ HouseID: 1, OwnerName: 'Rahul Sharma', Address: 'Whitefield', HouseholdRole: 'PROSUMER', MeterID: 1, MeterNumber: 'MTR1001', MeterStatus: 'ACTIVE', generatedUnits: 33.5, consumedUnits: 8.0 }]];
    }
  };

  const res = await fetch(`${baseUrl}/api/dashboard/summary`, {
    headers: { Cookie: cookie },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.scope, 'HOUSEHOLD');
  assert.equal(body.data.houseId, 1);
  assert.equal(body.data.calculatedPeriodBalance.surplusInPeriod, 25.5);
  assert.ok(seenParams.some((p) => p.includes(1)));
});

test('Settlement creation blocks over-allocation beyond contract UnitsAgreed', async () => {
  const { cookie, csrf } = await loginAs('admin@solargrid.local', 'AdminPass123!');

  customQueryHandler = async (sql) => {
    const norm = sql.replace(/\s+/g, ' ').trim();
    if (norm.includes('FROM P2P_CONTRACT') && norm.includes('FOR UPDATE')) {
      return [[{ ContractID: 1, UnitsAgreed: 10.0, ContractStatus: 'ACTIVE' }]];
    }
    if (norm.includes('SUM(UnitsTransferred)')) {
      return [[{ cumulativeUnits: 8.0 }]];
    }
  };

  const res = await fetch(`${baseUrl}/api/settlements`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrf,
    },
    body: JSON.stringify({
      contractId: 1,
      settlementMonth: 'February 2026',
      unitsTransferred: 3.0,
      settlementStatus: 'PENDING',
    }),
  });

  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error.code, 'SETTLEMENT_LIMIT_EXCEEDED');
  assert.equal(body.error.details.remainingUnits, 2);
});

test('Dashboard chart endpoints return clean series and reject invalid query filters', async () => {
  const { cookie } = await loginAs('admin@solargrid.local', 'AdminPass123!');

  customQueryHandler = async (sql) => {
    const norm = sql.replace(/\s+/g, ' ').trim();
    if (norm.includes('g.GenerationDate AS date')) {
      return [[{ date: '2026-02-01', totalUnits: 47.5, recordCount: 3 }]];
    }
    if (norm.includes("DATE_FORMAT(g.GenerationDate, '%Y-%m') AS month")) {
      return [[{ month: '2026-02', totalUnits: 83.0, recordCount: 5 }]];
    }
    if (norm.includes('h.OwnerName AS ownerName') && norm.includes('FROM ENERGY_GENERATION g')) {
      return [[{ houseId: 3, ownerName: 'Kiran Kumar', householdRole: 'PROSUMER', totalUnits: 37.5, recordCount: 2 }]];
    }
    if (norm.includes('GROUP BY c.ContractStatus')) {
      return [[{ status: 'ACTIVE', contractCount: 2, totalUnitsAgreed: 15.0, totalValue: 72.5 }]];
    }
    if (norm.includes('GROUP BY c.ContractDate')) {
      return [[{ date: '2026-02-01', contractCount: 2, totalUnitsAgreed: 22.0, totalValue: 116.0 }]];
    }
    if (norm.includes('GROUP BY s.SettlementMonth, s.SettlementStatus')) {
      return [[{ settlementMonth: 'February 2026', settlementStatus: 'PAID', settlementCount: 1, totalUnitsTransferred: 12.0 }]];
    }
    if (norm.includes('FROM P2P_CONTRACT c') && norm.includes('LIMIT ?')) {
      return [[{ ContractID: 1, SellerHouseID: 1, BuyerHouseID: 2, ContractDate: '2026-02-01', UnitsAgreed: 10.0, PricePerUnit: 5.0, ContractStatus: 'ACTIVE', SellerOwnerName: 'Rahul Sharma', BuyerOwnerName: 'Ananya Rao' }]];
    }
    if (norm.includes('FROM MONTHLY_SETTLEMENT s') && norm.includes('LIMIT ?')) {
      return [[{ SettlementID: 1, ContractID: 1, SettlementMonth: 'February 2026', UnitsTransferred: 8.0, SettlementStatus: 'PENDING', SellerHouseID: 1, BuyerHouseID: 2, SellerOwnerName: 'Rahul Sharma', BuyerOwnerName: 'Ananya Rao' }]];
    }
  };

  const genChartRes = await fetch(`${baseUrl}/api/dashboard/generation`, {
    headers: { Cookie: cookie },
  });
  assert.equal(genChartRes.status, 200);
  const genChartBody = await genChartRes.json();
  assert.equal(genChartBody.data.daily[0].totalUnits, 47.5);
  assert.equal(genChartBody.data.monthly[0].month, '2026-02');

  const tradingRes = await fetch(`${baseUrl}/api/dashboard/trading`, {
    headers: { Cookie: cookie },
  });
  assert.equal(tradingRes.status, 200);
  const tradingBody = await tradingRes.json();
  assert.equal(tradingBody.data.contractsByStatus[0].status, 'ACTIVE');

  const recentRes = await fetch(`${baseUrl}/api/dashboard/recent-activity?limit=5`, {
    headers: { Cookie: cookie },
  });
  assert.equal(recentRes.status, 200);
  const recentBody = await recentRes.json();
  assert.equal(recentBody.data.recentContracts.length, 1);
  assert.equal(recentBody.data.recentSettlements.length, 1);

  const badDateRes = await fetch(`${baseUrl}/api/dashboard/generation?startDate=not-a-date`, {
    headers: { Cookie: cookie },
  });
  assert.equal(badDateRes.status, 400);

  const badIdRes = await fetch(`${baseUrl}/api/households/abc`, {
    headers: { Cookie: cookie },
  });
  assert.equal(badIdRes.status, 400);
});
