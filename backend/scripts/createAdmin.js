import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { parseEmail, parseRequiredString } from '../utils/validators.js';

function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i];
    if (item.startsWith('--') && i + 1 < argv.length) {
      const key = item.slice(2);
      args[key] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

async function promptForCredentials(existing) {
  const rl = readline.createInterface({ input, output });
  try {
    const name =
      existing.name ||
      (await rl.question('Admin full name: '));
    const email =
      existing.email ||
      (await rl.question('Admin email: '));
    const password =
      existing.password ||
      (await rl.question('Admin password (min 8 chars): '));

    return { name, email, password };
  } finally {
    rl.close();
  }
}

async function createInitialAdmin() {
  const cliArgs = parseCliArgs(process.argv.slice(2));
  let name = cliArgs.name || process.env.ADMIN_NAME || '';
  let email = cliArgs.email || process.env.ADMIN_EMAIL || '';
  let password = cliArgs.password || process.env.ADMIN_PASSWORD || '';

  if (!name || !email || !password) {
    if (!input.isTTY) {
      throw new Error(
        'Provide --name, --email, and --password arguments (or ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD env vars) when running non-interactively.'
      );
    }
    ({ name, email, password } = await promptForCredentials({ name, email, password }));
  }

  const validName = parseRequiredString(name, 'Name', 100);
  const validEmail = parseEmail(email);

  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('Password must be at least 8 characters long');
  }

  const [existingRows] = await pool.query(
    `SELECT UserID, Email, UserRole, AccountStatus FROM USER_ACCOUNT WHERE Email = ?`,
    [validEmail]
  );

  if (existingRows.length > 0) {
    throw new Error(
      `An account with email '${validEmail}' already exists (UserID=${existingRows[0].UserID}, Role=${existingRows[0].UserRole}).`
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const [result] = await pool.query(
    `INSERT INTO USER_ACCOUNT (HouseID, Name, Email, PasswordHash, UserRole, AccountStatus)
     VALUES (NULL, ?, ?, ?, 'ADMIN', 'ACTIVE')`,
    [validName, validEmail, passwordHash]
  );

  console.log(
    `[SUCCESS] Admin account created: UserID=${result.insertId}, Email=${validEmail}, UserRole=ADMIN`
  );
}

createInitialAdmin()
  .catch((err) => {
    console.error('[CREATE ADMIN FAILED]', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
