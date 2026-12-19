import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import app from './app.js';
import pool, { testConnection } from './config/db.js';
import { getJwtSecret } from './middleware/authMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
  getJwtSecret();

  try {
    await testConnection();
    console.log(`[DB] Connected to MySQL database '${process.env.DB_NAME || 'solar_microgrid_db'}'`);
  } catch (err) {
    console.error('[DB WARNING] Initial MySQL connection failed:', err.code || err.message);
  }

  const server = app.listen(PORT, () => {
    console.log(`[SERVER] SOLARGRID API listening on port ${PORT}`);
  });

  const shutdown = async (signal) => {
    console.log(`\n[SERVER] Received ${signal}. Closing server and database pool...`);
    server.close(async () => {
      try {
        await pool.end();
      } finally {
        process.exit(0);
      }
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('[STARTUP ERROR]', err.message);
  process.exit(1);
});
