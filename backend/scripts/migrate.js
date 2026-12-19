import pool from '../config/db.js';

const EXPECTED_TABLES = [
  'HOUSEHOLD',
  'MICROGRID_METER',
  'ENERGY_GENERATION',
  'ENERGY_CONSUMPTION',
  'P2P_CONTRACT',
  'MONTHLY_SETTLEMENT',
];

const FOREIGN_KEYS = [
  {
    name: 'FK_METER_HOUSEHOLD',
    table: 'MICROGRID_METER',
    column: 'HouseID',
    refTable: 'HOUSEHOLD',
    refColumn: 'HouseID',
    onDelete: 'CASCADE',
  },
  {
    name: 'FK_GENERATION_METER',
    table: 'ENERGY_GENERATION',
    column: 'MeterID',
    refTable: 'MICROGRID_METER',
    refColumn: 'MeterID',
    onDelete: 'CASCADE',
  },
  {
    name: 'FK_CONSUMPTION_METER',
    table: 'ENERGY_CONSUMPTION',
    column: 'MeterID',
    refTable: 'MICROGRID_METER',
    refColumn: 'MeterID',
    onDelete: 'CASCADE',
  },
  {
    name: 'FK_CONTRACT_SELLER',
    table: 'P2P_CONTRACT',
    column: 'SellerHouseID',
    refTable: 'HOUSEHOLD',
    refColumn: 'HouseID',
    onDelete: 'RESTRICT',
  },
  {
    name: 'FK_CONTRACT_BUYER',
    table: 'P2P_CONTRACT',
    column: 'BuyerHouseID',
    refTable: 'HOUSEHOLD',
    refColumn: 'HouseID',
    onDelete: 'RESTRICT',
  },
  {
    name: 'FK_SETTLEMENT_CONTRACT',
    table: 'MONTHLY_SETTLEMENT',
    column: 'ContractID',
    refTable: 'P2P_CONTRACT',
    refColumn: 'ContractID',
    onDelete: 'CASCADE',
  },
];

async function inspectExistingTables(connection, dbName) {
  const [rows] = await connection.query(
    `SELECT TABLE_NAME
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = ?`,
    [dbName]
  );

  const tableMap = new Map();
  for (const row of rows) {
    tableMap.set(row.TABLE_NAME.toLowerCase(), row.TABLE_NAME);
  }

  const missing = EXPECTED_TABLES.filter((t) => !tableMap.has(t.toLowerCase()));
  if (missing.length > 0) {
    throw new Error(
      `Missing expected core table(s) in '${dbName}': ${missing.join(', ')}. ` +
        `This migration does not create or recreate core tables.`
    );
  }

  return tableMap;
}

async function validateExistingData(connection, tableMap) {
  const tHousehold = tableMap.get('household');
  const tMeter = tableMap.get('microgrid_meter');
  const tGen = tableMap.get('energy_generation');
  const tCons = tableMap.get('energy_consumption');
  const tContract = tableMap.get('p2p_contract');
  const tSettlement = tableMap.get('monthly_settlement');

  const conflicts = [];

  const [orphanMeters] = await connection.query(
    `SELECT m.MeterID, m.HouseID, m.MeterNumber
     FROM \`${tMeter}\` m
     LEFT JOIN \`${tHousehold}\` h ON m.HouseID = h.HouseID
     WHERE m.HouseID IS NOT NULL AND h.HouseID IS NULL`
  );
  if (orphanMeters.length > 0) {
    conflicts.push({
      check: 'Orphan MICROGRID_METER.HouseID',
      rows: orphanMeters,
    });
  }

  const [duplicateMeterHouse] = await connection.query(
    `SELECT HouseID, COUNT(*) AS meterCount, GROUP_CONCAT(MeterID ORDER BY MeterID) AS meterIds
     FROM \`${tMeter}\`
     WHERE HouseID IS NOT NULL
     GROUP BY HouseID
     HAVING COUNT(*) > 1`
  );
  if (duplicateMeterHouse.length > 0) {
    conflicts.push({
      check: 'Duplicate HouseID assignments in MICROGRID_METER',
      rows: duplicateMeterHouse,
    });
  }

  const [orphanGen] = await connection.query(
    `SELECT g.GenerationID, g.MeterID, g.GenerationDate
     FROM \`${tGen}\` g
     LEFT JOIN \`${tMeter}\` m ON g.MeterID = m.MeterID
     WHERE g.MeterID IS NOT NULL AND m.MeterID IS NULL`
  );
  if (orphanGen.length > 0) {
    conflicts.push({
      check: 'Orphan ENERGY_GENERATION.MeterID',
      rows: orphanGen,
    });
  }

  const [orphanCons] = await connection.query(
    `SELECT c.ConsumptionID, c.MeterID, c.ConsumptionDate
     FROM \`${tCons}\` c
     LEFT JOIN \`${tMeter}\` m ON c.MeterID = m.MeterID
     WHERE c.MeterID IS NOT NULL AND m.MeterID IS NULL`
  );
  if (orphanCons.length > 0) {
    conflicts.push({
      check: 'Orphan ENERGY_CONSUMPTION.MeterID',
      rows: orphanCons,
    });
  }

  const [orphanContractSellers] = await connection.query(
    `SELECT c.ContractID, c.SellerHouseID
     FROM \`${tContract}\` c
     LEFT JOIN \`${tHousehold}\` h ON c.SellerHouseID = h.HouseID
     WHERE c.SellerHouseID IS NOT NULL AND h.HouseID IS NULL`
  );
  if (orphanContractSellers.length > 0) {
    conflicts.push({
      check: 'Orphan P2P_CONTRACT.SellerHouseID',
      rows: orphanContractSellers,
    });
  }

  const [orphanContractBuyers] = await connection.query(
    `SELECT c.ContractID, c.BuyerHouseID
     FROM \`${tContract}\` c
     LEFT JOIN \`${tHousehold}\` h ON c.BuyerHouseID = h.HouseID
     WHERE c.BuyerHouseID IS NOT NULL AND h.HouseID IS NULL`
  );
  if (orphanContractBuyers.length > 0) {
    conflicts.push({
      check: 'Orphan P2P_CONTRACT.BuyerHouseID',
      rows: orphanContractBuyers,
    });
  }

  const [orphanSettlements] = await connection.query(
    `SELECT s.SettlementID, s.ContractID
     FROM \`${tSettlement}\` s
     LEFT JOIN \`${tContract}\` c ON s.ContractID = c.ContractID
     WHERE s.ContractID IS NOT NULL AND c.ContractID IS NULL`
  );
  if (orphanSettlements.length > 0) {
    conflicts.push({
      check: 'Orphan MONTHLY_SETTLEMENT.ContractID',
      rows: orphanSettlements,
    });
  }

  return conflicts;
}

async function checkExistingTrigger(connection, dbName) {
  const [triggers] = await connection.query(
    `SELECT TRIGGER_NAME, EVENT_MANIPULATION, EVENT_OBJECT_TABLE, ACTION_TIMING
     FROM INFORMATION_SCHEMA.TRIGGERS
     WHERE TRIGGER_SCHEMA = ? AND LOWER(TRIGGER_NAME) = 'check_seller'`,
    [dbName]
  );

  if (triggers.length === 0) {
    console.warn(
      '[WARN] Trigger CHECK_SELLER was not found in database. ' +
        'Ensure it has been applied from "Assertion and Trigger.sql".'
    );
  } else {
    const t = triggers[0];
    console.log(
      `[OK] Existing trigger preserved: ${t.TRIGGER_NAME} (${t.ACTION_TIMING} ${t.EVENT_MANIPULATION} ON ${t.EVENT_OBJECT_TABLE})`
    );
  }
}

async function checkExistingConstraints(connection, dbName) {
  const [constraints] = await connection.query(
    `SELECT CONSTRAINT_NAME, CONSTRAINT_TYPE, TABLE_NAME
     FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
     WHERE CONSTRAINT_SCHEMA = ?
       AND LOWER(TABLE_NAME) = 'p2p_contract'
       AND LOWER(CONSTRAINT_NAME) = 'chk_different_houses'`,
    [dbName]
  );

  if (constraints.length === 0) {
    console.warn(
      '[WARN] Constraint CHK_DIFFERENT_HOUSES was not found on P2P_CONTRACT. ' +
        'Ensure it has been applied from "Assertion and Trigger.sql".'
    );
  } else {
    const c = constraints[0];
    console.log(
      `[OK] Existing constraint preserved: ${c.CONSTRAINT_NAME} (${c.CONSTRAINT_TYPE} ON ${c.TABLE_NAME})`
    );
  }
}

async function getTableConstraintNames(connection, dbName, tableName) {
  const [rows] = await connection.query(
    `SELECT CONSTRAINT_NAME, CONSTRAINT_TYPE, LOWER(TABLE_NAME) AS tableName
     FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
     WHERE CONSTRAINT_SCHEMA = ?
       AND LOWER(TABLE_NAME) = ?`,
    [dbName, tableName.toLowerCase()]
  );
  return rows;
}

async function ensureUniqueMeterHouseId(connection, dbName, tableMap, dryRun) {
  const tMeter = tableMap.get('microgrid_meter');
  const [uniqueCols] = await connection.query(
    `SELECT s.INDEX_NAME, COUNT(*) AS colCount, MAX(LOWER(s.COLUMN_NAME)) AS colName
     FROM INFORMATION_SCHEMA.STATISTICS s
     WHERE s.TABLE_SCHEMA = ?
       AND LOWER(s.TABLE_NAME) = 'microgrid_meter'
       AND s.NON_UNIQUE = 0
     GROUP BY s.INDEX_NAME
     HAVING colCount = 1 AND colName = 'houseid'`,
    [dbName]
  );

  if (uniqueCols.length > 0) {
    console.log(
      `[SKIP] Unique constraint on MICROGRID_METER.HouseID already exists (${uniqueCols[0].INDEX_NAME})`
    );
    return;
  }

  const meterConstraints = await getTableConstraintNames(connection, dbName, 'microgrid_meter');
  const nameConflict = meterConstraints.find(
    (c) => c.CONSTRAINT_NAME.toLowerCase() === 'uq_meter_household'
  );
  if (nameConflict) {
    throw new Error(
      `Constraint name conflict: 'UQ_METER_HOUSEHOLD' (${nameConflict.CONSTRAINT_TYPE}) already exists on MICROGRID_METER.`
    );
  }

  const sql = `ALTER TABLE \`${tMeter}\` ADD CONSTRAINT UQ_METER_HOUSEHOLD UNIQUE (HouseID)`;
  if (dryRun) {
    console.log(`[DRY-RUN] Would run: ${sql}`);
    return;
  }

  await connection.query(sql);
  console.log('[APPLIED] Added UNIQUE constraint UQ_METER_HOUSEHOLD on MICROGRID_METER(HouseID)');
}

async function getExistingForeignKeys(connection, dbName, tableName = null) {
  const tableFilter = tableName ? 'AND LOWER(kcu.TABLE_NAME) = ?' : '';
  const params = tableName ? [dbName, tableName.toLowerCase()] : [dbName];

  const [rows] = await connection.query(
    `SELECT
       kcu.CONSTRAINT_NAME,
       LOWER(kcu.TABLE_NAME) AS tableName,
       LOWER(kcu.COLUMN_NAME) AS columnName,
       LOWER(kcu.REFERENCED_TABLE_NAME) AS refTableName,
       LOWER(kcu.REFERENCED_COLUMN_NAME) AS refColumnName,
       rc.DELETE_RULE AS deleteRule
     FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu
     JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc
       ON kcu.CONSTRAINT_SCHEMA = rc.CONSTRAINT_SCHEMA
      AND kcu.CONSTRAINT_NAME = rc.CONSTRAINT_NAME
      AND kcu.TABLE_NAME = rc.TABLE_NAME
     WHERE kcu.TABLE_SCHEMA = ?
       AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
       ${tableFilter}`,
    params
  );

  return rows;
}

async function ensureForeignKeys(connection, dbName, tableMap, dryRun) {
  const existingFks = await getExistingForeignKeys(connection, dbName);

  for (const fk of FOREIGN_KEYS) {
    const match = existingFks.find(
      (row) =>
        row.tableName === fk.table.toLowerCase() &&
        row.columnName === fk.column.toLowerCase() &&
        row.refTableName === fk.refTable.toLowerCase() &&
        row.refColumnName === fk.refColumn.toLowerCase()
    );

    if (match) {
      if (match.deleteRule.toUpperCase() !== fk.onDelete) {
        throw new Error(
          `Conflict on ${fk.table}.${fk.column}: existing FK '${match.CONSTRAINT_NAME}' has ON DELETE ${match.deleteRule}, expected ON DELETE ${fk.onDelete}. Resolve manually before migrating.`
        );
      }
      console.log(
        `[SKIP] Foreign key ${fk.table}.${fk.column} -> ${fk.refTable}.${fk.refColumn} already exists (${match.CONSTRAINT_NAME})`
      );
      continue;
    }

    const nameConflict = existingFks.find(
      (row) => row.CONSTRAINT_NAME.toLowerCase() === fk.name.toLowerCase()
    );
    if (nameConflict) {
      throw new Error(
        `Constraint name conflict: '${fk.name}' already exists on ${nameConflict.tableName}.${nameConflict.columnName}. Resolve manually before migrating.`
      );
    }

    const tableConstraints = await getTableConstraintNames(connection, dbName, fk.table);
    const tableNameConflict = tableConstraints.find(
      (c) => c.CONSTRAINT_NAME.toLowerCase() === fk.name.toLowerCase()
    );
    if (tableNameConflict) {
      throw new Error(
        `Constraint name conflict: '${fk.name}' (${tableNameConflict.CONSTRAINT_TYPE}) already exists on ${fk.table}. Resolve manually before migrating.`
      );
    }

    const actualTable = tableMap.get(fk.table.toLowerCase());
    const actualRefTable = tableMap.get(fk.refTable.toLowerCase());
    const sql =
      `ALTER TABLE \`${actualTable}\` ` +
      `ADD CONSTRAINT \`${fk.name}\` FOREIGN KEY (\`${fk.column}\`) ` +
      `REFERENCES \`${actualRefTable}\`(\`${fk.refColumn}\`) ON DELETE ${fk.onDelete}`;

    if (dryRun) {
      console.log(`[DRY-RUN] Would run: ${sql}`);
      continue;
    }

    await connection.query(sql);
    console.log(
      `[APPLIED] Added foreign key ${fk.name}: ${fk.table}.${fk.column} -> ${fk.refTable}.${fk.refColumn} (ON DELETE ${fk.onDelete})`
    );
  }
}

async function ensureUserAccountTable(connection, dbName, tableMap, dryRun) {
  const [tables] = await connection.query(
    `SELECT TABLE_NAME
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = ? AND LOWER(TABLE_NAME) = 'user_account'`,
    [dbName]
  );

  const actualHousehold = tableMap.get('household');

  if (tables.length > 0) {
    const existingUserTable = tables[0].TABLE_NAME;
    console.log(`[SKIP] Table ${existingUserTable} already exists`);

    const existingUserFks = await getExistingForeignKeys(connection, dbName, 'user_account');
    const userFks = existingUserFks.filter(
      (row) =>
        row.columnName === 'houseid' &&
        row.refTableName === 'household' &&
        row.refColumnName === 'houseid'
    );

    if (userFks.length > 0) {
      const fk = userFks[0];
      if (fk.deleteRule.toUpperCase() !== 'RESTRICT') {
        throw new Error(
          `Conflict on USER_ACCOUNT.HouseID: existing FK '${fk.CONSTRAINT_NAME}' has ON DELETE ${fk.deleteRule}, expected ON DELETE RESTRICT. Resolve manually before migrating.`
        );
      }
      console.log(
        `[SKIP] Foreign key USER_ACCOUNT.HouseID -> HOUSEHOLD.HouseID already exists with ON DELETE RESTRICT (${fk.CONSTRAINT_NAME})`
      );
    } else {
      const [orphanUsers] = await connection.query(
        `SELECT u.UserID, u.HouseID, u.Email
         FROM \`${existingUserTable}\` u
         LEFT JOIN \`${actualHousehold}\` h ON u.HouseID = h.HouseID
         WHERE u.HouseID IS NOT NULL AND h.HouseID IS NULL`
      );
      if (orphanUsers.length > 0) {
        throw new Error(
          `Orphan USER_ACCOUNT.HouseID rows detected: ${JSON.stringify(orphanUsers)}. Resolve manually before adding FK_USER_HOUSEHOLD.`
        );
      }

      const allSchemaFks = await getExistingForeignKeys(connection, dbName);
      const fkNameConflict = allSchemaFks.find(
        (row) => row.CONSTRAINT_NAME.toLowerCase() === 'fk_user_household'
      );
      if (fkNameConflict) {
        throw new Error(
          `Constraint name conflict: 'FK_USER_HOUSEHOLD' already exists on ${fkNameConflict.tableName}.${fkNameConflict.columnName}. Resolve manually before migrating.`
        );
      }

      const addFkSql = `ALTER TABLE \`${existingUserTable}\` ADD CONSTRAINT FK_USER_HOUSEHOLD FOREIGN KEY (HouseID) REFERENCES \`${actualHousehold}\`(HouseID) ON DELETE RESTRICT`;
      if (dryRun) {
        console.log(`[DRY-RUN] Would run: ${addFkSql}`);
      } else {
        await connection.query(addFkSql);
        console.log('[APPLIED] Added FK_USER_HOUSEHOLD (ON DELETE RESTRICT) to existing USER_ACCOUNT table');
      }
    }
  } else {
    const createSql = `
      CREATE TABLE USER_ACCOUNT (
        UserID INT AUTO_INCREMENT PRIMARY KEY,
        HouseID INT NULL,
        Name VARCHAR(100) NOT NULL,
        Email VARCHAR(150) NOT NULL UNIQUE,
        PasswordHash VARCHAR(255) NOT NULL,
        UserRole VARCHAR(20) NOT NULL,
        AccountStatus VARCHAR(20) DEFAULT 'ACTIVE',
        CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT CHK_USER_ROLE CHECK (UserRole IN ('ADMIN', 'PROSUMER', 'CONSUMER')),
        CONSTRAINT CHK_ACCOUNT_STATUS CHECK (AccountStatus IN ('ACTIVE', 'INACTIVE')),
        CONSTRAINT FK_USER_HOUSEHOLD FOREIGN KEY (HouseID)
          REFERENCES \`${actualHousehold}\`(HouseID) ON DELETE RESTRICT
      )
    `;

    if (dryRun) {
      console.log('[DRY-RUN] Would create USER_ACCOUNT table');
    } else {
      await connection.query(createSql);
      console.log('[APPLIED] Created USER_ACCOUNT table (FK_USER_HOUSEHOLD ON DELETE RESTRICT)');
    }
  }

  // Enforce ADMIN(HouseID IS NULL) and PROSUMER/CONSUMER(HouseID IS NOT NULL)
  // via BEFORE INSERT / BEFORE UPDATE triggers cleanly alongside FK_USER_HOUSEHOLD ON DELETE RESTRICT.
  const [existingTriggers] = await connection.query(
    `SELECT LOWER(TRIGGER_NAME) AS triggerName
     FROM INFORMATION_SCHEMA.TRIGGERS
     WHERE TRIGGER_SCHEMA = ? AND LOWER(EVENT_OBJECT_TABLE) = 'user_account'`,
    [dbName]
  );
  const triggerNames = new Set(existingTriggers.map((t) => t.triggerName));

  const targetUserTable = tables.length > 0 ? tables[0].TABLE_NAME : 'USER_ACCOUNT';
  const userAccountTriggers = [
    { name: 'TRG_USER_ACCOUNT_BI', event: 'INSERT' },
    { name: 'TRG_USER_ACCOUNT_BU', event: 'UPDATE' },
  ];

  for (const trigger of userAccountTriggers) {
    if (triggerNames.has(trigger.name.toLowerCase())) {
      console.log(`[SKIP] Trigger ${trigger.name} already exists`);
      continue;
    }

    const triggerSql = `
      CREATE TRIGGER ${trigger.name}
      BEFORE ${trigger.event} ON \`${targetUserTable}\`
      FOR EACH ROW
      BEGIN
        IF UPPER(NEW.UserRole) = 'ADMIN' AND NEW.HouseID IS NOT NULL THEN
          SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'ADMIN accounts must have HouseID set to NULL';
        END IF;
        IF UPPER(NEW.UserRole) IN ('PROSUMER', 'CONSUMER') AND NEW.HouseID IS NULL THEN
          SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'PROSUMER and CONSUMER accounts must have a valid HouseID';
        END IF;
      END
    `;

    if (dryRun) {
      console.log(`[DRY-RUN] Would create trigger ${trigger.name}`);
    } else {
      await connection.query(triggerSql);
      console.log(`[APPLIED] Created trigger ${trigger.name}`);
    }
  }
}

async function runMigration() {
  const dryRun = process.argv.includes('--dry-run');
  const dbName = process.env.DB_NAME || 'solar_microgrid_db';

  console.log('=== SOLARGRID Database Migration ===');
  console.log(`Target database: ${dbName} (${dryRun ? 'DRY RUN' : 'APPLY MODE'})`);
  console.log(
    `Recommended backup command before applying schema changes:\n` +
      `  mysqldump -u ${process.env.DB_USER || 'root'} -p --routines --triggers ${dbName} > solar_microgrid_backup.sql\n`
  );

  const connection = await pool.getConnection();
  try {
    const tableMap = await inspectExistingTables(connection, dbName);
    console.log('[OK] Verified all 6 existing core tables are present');

    await checkExistingTrigger(connection, dbName);
    await checkExistingConstraints(connection, dbName);

    const conflicts = await validateExistingData(connection, tableMap);
    if (conflicts.length > 0) {
      console.error('\n[ABORTED] Data integrity conflicts detected. No schema changes were made:');
      for (const conflict of conflicts) {
        console.error(`\n- ${conflict.check}:`);
        console.error(JSON.stringify(conflict.rows, null, 2));
      }
      process.exitCode = 1;
      return;
    }
    console.log('[OK] Pre-migration data validation passed (no orphan FKs or duplicate meter assignments)');

    await ensureUniqueMeterHouseId(connection, dbName, tableMap, dryRun);
    await ensureForeignKeys(connection, dbName, tableMap, dryRun);
    await ensureUserAccountTable(connection, dbName, tableMap, dryRun);

    console.log('\nMigration completed cleanly.');
  } finally {
    connection.release();
    await pool.end();
  }
}

runMigration().catch((err) => {
  console.error('\n[MIGRATION FAILED]', err.message);
  process.exitCode = 1;
  pool.end().catch(() => {});
});
