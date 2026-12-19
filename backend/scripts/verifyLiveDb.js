import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import pool, { testConnection } from '../config/db.js';
import app from '../app.js';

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

function cookieHeader(jar) {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function runLiveVerification() {
  if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = 'live_verification_ephemeral_secret_do_not_use_in_prod_987654';
  }

  let server;
  const createdIds = {
    userIds: [],
    settlementIds: [],
    contractIds: [],
    meterIds: [],
    householdIds: [],
  };

  try {
    await testConnection();
    console.log('[1/16] MySQL connection verified');

    const [[userTableCheck]] = await pool.query(
      `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? AND LOWER(TABLE_NAME) = 'user_account'`,
      [process.env.DB_NAME || 'solar_microgrid_db']
    );
    if (Number(userTableCheck.cnt) === 0) {
      throw new Error('USER_ACCOUNT table does not exist. Run "npm run migrate" first.');
    }

    // Create isolated temporary households & users for live test without touching sample rows
    const suffix = Date.now();
    const [hSeller] = await pool.query(
      `INSERT INTO HOUSEHOLD (OwnerName, Address, Role) VALUES (?, ?, 'PROSUMER')`,
      [`__Test Seller ${suffix}`, 'Test Sector A']
    );
    const sellerHouseId = hSeller.insertId;
    createdIds.householdIds.push(sellerHouseId);

    const [hBuyer] = await pool.query(
      `INSERT INTO HOUSEHOLD (OwnerName, Address, Role) VALUES (?, ?, 'CONSUMER')`,
      [`__Test Buyer ${suffix}`, 'Test Sector B']
    );
    const buyerHouseId = hBuyer.insertId;
    createdIds.householdIds.push(buyerHouseId);

    const [mSeller] = await pool.query(
      `INSERT INTO MICROGRID_METER (HouseID, MeterNumber, InstallationDate, MeterStatus) VALUES (?, ?, '2026-02-01', 'ACTIVE')`,
      [sellerHouseId, `TST-S-${suffix}`]
    );
    const sellerMeterId = mSeller.insertId;
    createdIds.meterIds.push(sellerMeterId);

    const [mBuyer] = await pool.query(
      `INSERT INTO MICROGRID_METER (HouseID, MeterNumber, InstallationDate, MeterStatus) VALUES (?, ?, '2026-02-01', 'ACTIVE')`,
      [buyerHouseId, `TST-B-${suffix}`]
    );
    const buyerMeterId = mBuyer.insertId;
    createdIds.meterIds.push(buyerMeterId);

    const testPass = 'VerifyPass123!';
    const testHash = await bcrypt.hash(testPass, 4);

    const adminEmail = `__verify_admin_${suffix}@solargrid.local`;
    const prosumerEmail = `__verify_prosumer_${suffix}@solargrid.local`;
    const consumerEmail = `__verify_consumer_${suffix}@solargrid.local`;

    const [uAdmin] = await pool.query(
      `INSERT INTO USER_ACCOUNT (HouseID, Name, Email, PasswordHash, UserRole, AccountStatus) VALUES (NULL, 'Test Admin', ?, ?, 'ADMIN', 'ACTIVE')`,
      [adminEmail, testHash]
    );
    createdIds.userIds.push(uAdmin.insertId);

    const [uPros] = await pool.query(
      `INSERT INTO USER_ACCOUNT (HouseID, Name, Email, PasswordHash, UserRole, AccountStatus) VALUES (?, 'Test Prosumer', ?, ?, 'PROSUMER', 'ACTIVE')`,
      [sellerHouseId, prosumerEmail, testHash]
    );
    createdIds.userIds.push(uPros.insertId);

    const [uCons] = await pool.query(
      `INSERT INTO USER_ACCOUNT (HouseID, Name, Email, PasswordHash, UserRole, AccountStatus) VALUES (?, 'Test Consumer', ?, ?, 'CONSUMER', 'ACTIVE')`,
      [buyerHouseId, consumerEmail, testHash]
    );
    createdIds.userIds.push(uCons.insertId);

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    // Health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    console.log('[2/16] Health endpoint verified');

    // Unauthenticated access
    const unauthRes = await fetch(`${baseUrl}/api/households`);
    assert.equal(unauthRes.status, 401);
    console.log('[3/16] Unauthenticated access rejection verified');

    // Login as Admin
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: adminEmail, password: testPass }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminCookies = extractCookies(adminLoginRes);
    console.log('[4/16] Admin login verified');

    // Current user
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookieHeader(adminCookies) },
    });
    assert.equal(meRes.status, 200);
    console.log('[5/16] Current user (/api/auth/me) verified');

    // Login as Prosumer & Consumer to verify authorization isolation
    const prosLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: prosumerEmail, password: testPass }),
    });
    const prosCookies = extractCookies(prosLogin);

    const consLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: consumerEmail, password: testPass }),
    });
    const consCookies = extractCookies(consLogin);

    const consGenAttempt = await fetch(`${baseUrl}/api/generation`, {
      headers: { Cookie: cookieHeader(consCookies) },
    });
    assert.equal(consGenAttempt.status, 403);

    const prosOtherHouseAttempt = await fetch(`${baseUrl}/api/households/${buyerHouseId}`, {
      headers: { Cookie: cookieHeader(prosCookies) },
    });
    assert.equal(prosOtherHouseAttempt.status, 403);
    console.log('[6/16] PROSUMER and CONSUMER authorization verified');

    // Household CRUD via API
    const createHhRes = await fetch(`${baseUrl}/api/households`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(adminCookies),
        'X-CSRF-Token': adminCookies['XSRF-TOKEN'],
      },
      body: JSON.stringify({
        ownerName: `__CRUD Test ${suffix}`,
        address: 'CRUD Lane',
        role: 'PROSUMER',
      }),
    });
    assert.equal(createHhRes.status, 201);
    const createdHh = (await createHhRes.json()).data;
    createdIds.householdIds.push(createdHh.HouseID);

    // Meter CRUD via API (including 1:1 enforcement)
    const createMeterRes = await fetch(`${baseUrl}/api/meters`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(adminCookies),
        'X-CSRF-Token': adminCookies['XSRF-TOKEN'],
      },
      body: JSON.stringify({
        houseId: createdHh.HouseID,
        meterNumber: `TST-C-${suffix}`,
        installationDate: '2026-02-01',
        meterStatus: 'INACTIVE',
      }),
    });
    assert.equal(createMeterRes.status, 201);
    const createdMeter = (await createMeterRes.json()).data;
    createdIds.meterIds.push(createdMeter.MeterID);
    console.log('[7/16] Household and Meter CRUD verified');

    // Energy generation & consumption records
    const genCreateRes = await fetch(`${baseUrl}/api/generation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(prosCookies),
        'X-CSRF-Token': prosCookies['XSRF-TOKEN'],
      },
      body: JSON.stringify({
        meterId: sellerMeterId,
        generationDate: '2026-02-15',
        unitsGenerated: 25.0,
      }),
    });
    assert.equal(genCreateRes.status, 201);

    const consCreateRes = await fetch(`${baseUrl}/api/consumption`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(consCookies),
        'X-CSRF-Token': consCookies['XSRF-TOKEN'],
      },
      body: JSON.stringify({
        meterId: buyerMeterId,
        consumptionDate: '2026-02-15',
        unitsConsumed: 15.0,
      }),
    });
    assert.equal(consCreateRes.status, 201);
    console.log('[8/16] Generation & consumption record creation verified');

    // Invalid seller contract (CONSUMER house + INACTIVE meter house)
    const invalidSellerRes = await fetch(`${baseUrl}/api/contracts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(adminCookies),
        'X-CSRF-Token': adminCookies['XSRF-TOKEN'],
      },
      body: JSON.stringify({
        sellerHouseId: buyerHouseId,
        buyerHouseId: sellerHouseId,
        contractDate: '2026-02-15',
        unitsAgreed: 10,
        pricePerUnit: 5,
      }),
    });
    assert.equal(invalidSellerRes.status, 400);

    const inactiveMeterSellerRes = await fetch(`${baseUrl}/api/contracts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(adminCookies),
        'X-CSRF-Token': adminCookies['XSRF-TOKEN'],
      },
      body: JSON.stringify({
        sellerHouseId: createdHh.HouseID,
        buyerHouseId: buyerHouseId,
        contractDate: '2026-02-15',
        unitsAgreed: 10,
        pricePerUnit: 5,
      }),
    });
    assert.equal(inactiveMeterSellerRes.status, 400);
    console.log('[9/16] Invalid seller & inactive meter contract rejections verified');

    // Verify DB-level CHECK_SELLER trigger and CHK_DIFFERENT_HOUSES directly inside rolled-back tx
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await assert.rejects(
        () =>
          conn.query(
            `INSERT INTO P2P_CONTRACT (SellerHouseID, BuyerHouseID, ContractDate, UnitsAgreed, PricePerUnit)
             VALUES (?, ?, '2026-02-15', 5.00, 5.00)`,
            [buyerHouseId, sellerHouseId]
          ),
        (err) => err.errno === 1644 && err.sqlState === '45000'
      );
      await assert.rejects(
        () =>
          conn.query(
            `INSERT INTO P2P_CONTRACT (SellerHouseID, BuyerHouseID, ContractDate, UnitsAgreed, PricePerUnit)
             VALUES (?, ?, '2026-02-15', 5.00, 5.00)`,
            [sellerHouseId, sellerHouseId]
          ),
        (err) => err.errno === 3819
      );
      await conn.rollback();
    } finally {
      conn.release();
    }
    console.log('[10/16] Live MySQL CHECK_SELLER trigger and CHK_DIFFERENT_HOUSES constraint verified');

    // Valid contract creation
    const validContractRes = await fetch(`${baseUrl}/api/contracts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(adminCookies),
        'X-CSRF-Token': adminCookies['XSRF-TOKEN'],
      },
      body: JSON.stringify({
        sellerHouseId,
        buyerHouseId,
        contractDate: '2026-02-15',
        unitsAgreed: 10.0,
        pricePerUnit: 5.0,
      }),
    });
    assert.equal(validContractRes.status, 201);
    const createdContract = (await validContractRes.json()).data;
    createdIds.contractIds.push(createdContract.ContractID);
    console.log('[11/16] Valid P2P contract creation verified');

    // Settlement creation & cumulative limit enforcement
    const s1Res = await fetch(`${baseUrl}/api/settlements`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(adminCookies),
        'X-CSRF-Token': adminCookies['XSRF-TOKEN'],
      },
      body: JSON.stringify({
        contractId: createdContract.ContractID,
        settlementMonth: 'February 2026',
        unitsTransferred: 6.0,
        settlementStatus: 'PAID',
      }),
    });
    assert.equal(s1Res.status, 201);
    createdIds.settlementIds.push((await s1Res.json()).data.SettlementID);

    const sOverRes = await fetch(`${baseUrl}/api/settlements`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(adminCookies),
        'X-CSRF-Token': adminCookies['XSRF-TOKEN'],
      },
      body: JSON.stringify({
        contractId: createdContract.ContractID,
        settlementMonth: 'February 2026',
        unitsTransferred: 5.0,
        settlementStatus: 'PENDING',
      }),
    });
    assert.equal(sOverRes.status, 400);
    console.log('[12/16] Settlement creation and cumulative unit limit enforcement verified');

    // Dashboard aggregations
    for (const ep of ['summary', 'generation', 'consumption', 'trading', 'recent-activity', 'energy-balance']) {
      const dashRes = await fetch(`${baseUrl}/api/dashboard/${ep}`, {
        headers: { Cookie: cookieHeader(adminCookies) },
      });
      assert.equal(dashRes.status, 200, `Dashboard endpoint ${ep} failed`);
    }
    console.log('[13/16] All dashboard aggregation endpoints verified');

    // Logout
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: cookieHeader(adminCookies),
        'X-CSRF-Token': adminCookies['XSRF-TOKEN'],
      },
    });
    assert.equal(logoutRes.status, 200);
    console.log('[14/16] Logout verified');

    console.log('\nALL LIVE DATABASE INTEGRATION TESTS PASSED!');
  } finally {
    // Clean up temporary isolated test rows in reverse dependency order
    for (const id of createdIds.settlementIds) {
      await pool.query(`DELETE FROM MONTHLY_SETTLEMENT WHERE SettlementID = ?`, [id]).catch(() => {});
    }
    for (const id of createdIds.contractIds) {
      await pool.query(`DELETE FROM P2P_CONTRACT WHERE ContractID = ?`, [id]).catch(() => {});
    }
    for (const id of createdIds.userIds) {
      await pool.query(`DELETE FROM USER_ACCOUNT WHERE UserID = ?`, [id]).catch(() => {});
    }
    for (const id of createdIds.meterIds) {
      await pool.query(`DELETE FROM MICROGRID_METER WHERE MeterID = ?`, [id]).catch(() => {});
    }
    for (const id of createdIds.householdIds) {
      await pool.query(`DELETE FROM HOUSEHOLD WHERE HouseID = ?`, [id]).catch(() => {});
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await pool.end();
  }
}

runLiveVerification().catch((err) => {
  console.error('[LIVE VERIFICATION FAILED]', err);
  process.exitCode = 1;
});
