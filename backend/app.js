import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import pool from './config/db.js';
import { CSRF_HEADER_NAME, csrfProtection } from './middleware/authMiddleware.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';
import { AppError } from './utils/appError.js';

import authRoutes from './routes/authRoutes.js';
import householdRoutes from './routes/householdRoutes.js';
import meterRoutes from './routes/meterRoutes.js';
import generationRoutes from './routes/generationRoutes.js';
import consumptionRoutes from './routes/consumptionRoutes.js';
import contractRoutes from './routes/contractRoutes.js';
import settlementRoutes from './routes/settlementRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';

const app = express();

app.set('trust proxy', 1);

app.use(helmet());

const allowedOrigin = process.env.FRONTEND_URL || 'http://localhost:5173';
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || origin === allowedOrigin) {
        return callback(null, true);
      }
      return callback(new AppError('Origin not allowed by CORS policy', 403, 'CORS_FORBIDDEN'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', CSRF_HEADER_NAME],
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(csrfProtection);

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({
      success: true,
      data: {
        service: 'solargrid-backend',
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
      },
    });
  } catch {
    res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database service is currently unavailable',
      },
    });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/households', householdRoutes);
app.use('/api/meters', meterRoutes);
app.use('/api/generation', generationRoutes);
app.use('/api/consumption', consumptionRoutes);
app.use('/api/contracts', contractRoutes);
app.use('/api/settlements', settlementRoutes);
app.use('/api/dashboard', dashboardRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
