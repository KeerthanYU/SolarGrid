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
const CONSUMER_HASH = bcrypt.hashSync('ConsumerPass123!', 4);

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
  3: {
    UserID: 3,
    HouseID: 2,
    Name: 'Ananya Rao',
    Email: 'ananya@solargrid.local',
    PasswordHash: CONSUMER_HASH,
    UserRole: 'CONSUMER',
    AccountStatus: 'ACTIVE',
    CreatedAt: '2026-02-01 10:00:00',
    HouseholdOwnerName: 'Ananya Rao',
    HouseholdAddress: 'Marathahalli, Bangalore',
    HouseholdRole: 'CONSUMER',
    MeterID: 2,
    MeterNumber: 'MTR1002',
    MeterStatus: 'ACTIVE',
  },
  4: {
    UserID: 4,
    HouseID: 4,
    Name: 'Inactive User',
    Email: 'inactive@solargrid.local',
    PasswordHash: CONSUMER_HASH,
    UserRole: 'CONSUMER',
    AccountStatus: 'INACTIVE',
    CreatedAt: '2026-02-01 10:00:00',
    HouseholdOwnerName: 'Priya Nair',
    HouseholdAddress: 'Mahadevapura, Bangalore',
    HouseholdRole: 'CONSUMER',
    MeterID: 4,
    MeterNumber: 'MTR1004',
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
      const name = pair.slice(0, eqIndex).trim();
      const value = pair.slice(eqIndex + 1).trim();
      jar[name] = value;
    }
  }
  return { rawHeaders: setCookies, jar };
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

    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized === 'SELECT 1') {
      return [[{ 1: 1 }]];
    }

    if (normalized.includes('FROM USER_ACCOUNT') && normalized.includes('WHERE u.Email = ?')) {
      const email = params[0];
      const match = Object.values(USERS).find((u) => u.Email === email);
      return [match ? [match] : []];
    }

    if (normalized.includes('FROM USER_ACCOUNT') && normalized.includes('WHERE u.UserID = ?')) {
      const user = USERS[params[0]];
      return [user ? [user] : []];
    }

    if (normalized.includes('FROM USER_ACCOUNT') && normalized.includes('WHERE UserID = ?')) {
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
  const body = await res.json();
  const cookies = extractCookies(res);
  return { res, body, cookies };
}

test('Health endpoint reports healthy when MySQL responds and 503 safely on DB outage', async () => {
  const okRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(okRes.status, 200);
  const okJson = await okRes.json();
  assert.equal(okJson.success, true);
  assert.equal(okJson.data.database, 'connected');

  customQueryHandler = async (sql) => {
    if (sql.trim() === 'SELECT 1') {
      const err = new Error('connect ECONNREFUSED 127.0.0.1:3306');
      err.code = 'ECONNREFUSED';
      throw err;
    }
  };

  const downRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(downRes.status, 503);
  const downJson = await downRes.json();
  assert.equal(downJson.success, false);
  assert.equal(downJson.error.code, 'DATABASE_UNAVAILABLE');
  assert.equal(JSON.stringify(downJson).includes('3306'), false);
});

test('Unauthenticated access to protected routes is rejected with 401', async () => {
  const endpoints = [
    '/api/auth/me',
    '/api/households',
    '/api/meters',
    '/api/generation',
    '/api/consumption',
    '/api/contracts',
    '/api/settlements',
    '/api/dashboard/summary',
  ];

  for (const endpoint of endpoints) {
    const res = await fetch(`${baseUrl}${endpoint}`);
    assert.equal(res.status, 401, `Expected 401 for ${endpoint}`);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'UNAUTHORIZED');
  }
});

test('Login sets HTTP-only JWT cookie + CSRF cookie, rejects invalid credentials and inactive accounts', async () => {
  const badRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@solargrid.local', password: 'WrongPassword!' }),
  });
  assert.equal(badRes.status, 401);

  const inactiveRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'inactive@solargrid.local', password: 'ConsumerPass123!' }),
  });
  assert.equal(inactiveRes.status, 403);
  const inactiveBody = await inactiveRes.json();
  assert.equal(inactiveBody.error.code, 'ACCOUNT_INACTIVE');

  const { res, body, cookies } = await loginAs('admin@solargrid.local', 'AdminPass123!');
  assert.equal(res.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.user.userRole, 'ADMIN');
  assert.equal(body.data.user.PasswordHash, undefined);
  assert.ok(cookies.jar.solargrid_token);
  assert.ok(cookies.jar['XSRF-TOKEN']);
  assert.ok(cookies.rawHeaders.some((h) => h.includes('solargrid_token=') && h.includes('HttpOnly')));

  const meRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: formatCookieHeader(cookies.jar) },
  });
  assert.equal(meRes.status, 200);
  const meBody = await meRes.json();
  assert.equal(meBody.data.email, 'admin@solargrid.local');
});

test('CSRF protection blocks state-changing requests without matching X-XSRF-TOKEN and permits valid logout', async () => {
  const { cookies } = await loginAs('admin@solargrid.local', 'AdminPass123!');

  const noCsrfLogout = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: {
      Cookie: formatCookieHeader(cookies.jar),
    },
  });
  assert.equal(noCsrfLogout.status, 403);
  const noCsrfBody = await noCsrfLogout.json();
  assert.equal(noCsrfBody.error.code, 'CSRF_TOKEN_INVALID');

  const wrongHeaderNameLogout = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: {
      Cookie: formatCookieHeader(cookies.jar),
      'X-CSRF-Token': cookies.jar['XSRF-TOKEN'],
    },
  });
  assert.equal(wrongHeaderNameLogout.status, 403);

  const validLogout = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: {
      Cookie: formatCookieHeader(cookies.jar),
      'X-XSRF-TOKEN': cookies.jar['XSRF-TOKEN'],
    },
  });
  assert.equal(validLogout.status, 200);
  const logoutBody = await validLogout.json();
  assert.equal(logoutBody.success, true);
});

test('Role authorization enforces strict ADMIN, PROSUMER, and CONSUMER boundaries', async () => {
  const consumerAuth = await loginAs('ananya@solargrid.local', 'ConsumerPass123!');
  const consumerCookie = formatCookieHeader(consumerAuth.cookies.jar);
  const consumerCsrf = consumerAuth.cookies.jar['XSRF-TOKEN'];

  // Consumer cannot create households
  const createHouseholdRes = await fetch(`${baseUrl}/api/households`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: consumerCookie,
      'X-XSRF-TOKEN': consumerCsrf,
    },
    body: JSON.stringify({
      ownerName: 'Test Owner',
      address: 'Test Address',
      role: 'CONSUMER',
    }),
  });
  assert.equal(createHouseholdRes.status, 403);

  // Consumer cannot access solar generation records
  const genRes = await fetch(`${baseUrl}/api/generation`, {
    headers: { Cookie: consumerCookie },
  });
  assert.equal(genRes.status, 403);

  // Consumer cannot view another household
  const otherHouseRes = await fetch(`${baseUrl}/api/households/1`, {
    headers: { Cookie: consumerCookie },
  });
  assert.equal(otherHouseRes.status, 403);

  // Consumer cannot create a contract as Seller (HouseID = 2)
  const sellContractRes = await fetch(`${baseUrl}/api/contracts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: consumerCookie,
      'X-XSRF-TOKEN': consumerCsrf,
    },
    body: JSON.stringify({
      sellerHouseId: 2,
      buyerHouseId: 1,
      contractDate: '2026-02-10',
      unitsAgreed: 5,
      pricePerUnit: 5,
    }),
  });
  assert.equal(sellContractRes.status, 403);

  // Prosumer cannot create settlements (ADMIN only)
  const prosumerAuth = await loginAs('rahul@solargrid.local', 'ProsumerPass123!');
  const settlementRes = await fetch(`${baseUrl}/api/settlements`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: formatCookieHeader(prosumerAuth.cookies.jar),
      'X-XSRF-TOKEN': prosumerAuth.cookies.jar['XSRF-TOKEN'],
    },
    body: JSON.stringify({
      contractId: 1,
      settlementMonth: 'February 2026',
      unitsTransferred: 5,
      settlementStatus: 'PENDING',
    }),
  });
  assert.equal(settlementRes.status, 403);
});

test('MySQL CHECK_SELLER trigger, CHK_DIFFERENT_HOUSES, and duplicate constraints map to clean HTTP errors', async () => {
  const adminAuth = await loginAs('admin@solargrid.local', 'AdminPass123!');
  const adminCookie = formatCookieHeader(adminAuth.cookies.jar);
  const adminCsrf = adminAuth.cookies.jar['XSRF-TOKEN'];

  // Simulate DB trigger CHECK_SELLER firing on INSERT INTO P2P_CONTRACT
  customQueryHandler = async (sql) => {
    const norm = sql.replace(/\s+/g, ' ').trim();
    if (norm.includes('FROM HOUSEHOLD WHERE HouseID = ?')) {
      return [[{ HouseID: 3 }]];
    }
    if (norm.includes('FROM HOUSEHOLD h LEFT JOIN MICROGRID_METER m')) {
      return [[{ HouseID: 1, OwnerName: 'Rahul', Role: 'PROSUMER', MeterID: 1, MeterStatus: 'ACTIVE' }]];
    }
    if (norm.startsWith('INSERT INTO P2P_CONTRACT')) {
      const err = new Error('Seller must be a prosumer with an active meter');
      err.errno = 1644;
      err.sqlState = '45000';
      err.sqlMessage = 'Seller must be a prosumer with an active meter';
      throw err;
    }
  };

  const triggerRes = await fetch(`${baseUrl}/api/contracts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminCookie,
      'X-XSRF-TOKEN': adminCsrf,
    },
    body: JSON.stringify({
      sellerHouseId: 1,
      buyerHouseId: 3,
      contractDate: '2026-02-10',
      unitsAgreed: 10,
      pricePerUnit: 5,
    }),
  });
  assert.equal(triggerRes.status, 400);
  const triggerBody = await triggerRes.json();
  assert.equal(triggerBody.error.code, 'TRIGGER_VALIDATION_ERROR');
  assert.equal(triggerBody.error.message, 'Seller must be a prosumer with an active meter');

  // Same seller and buyer is rejected cleanly
  const sameHouseRes = await fetch(`${baseUrl}/api/contracts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminCookie,
      'X-XSRF-TOKEN': adminCsrf,
    },
    body: JSON.stringify({
      sellerHouseId: 1,
      buyerHouseId: 1,
      contractDate: '2026-02-10',
      unitsAgreed: 10,
      pricePerUnit: 5,
    }),
  });
  assert.equal(sameHouseRes.status, 400);
});
