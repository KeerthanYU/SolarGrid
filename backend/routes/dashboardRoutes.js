import { Router } from 'express';
import {
  getDashboardConsumption,
  getDashboardEnergyBalance,
  getDashboardGeneration,
  getDashboardRecentActivity,
  getDashboardSummary,
  getDashboardTrading,
} from '../controllers/dashboardController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/summary', getDashboardSummary);
router.get('/generation', getDashboardGeneration);
router.get('/consumption', getDashboardConsumption);
router.get('/trading', getDashboardTrading);
router.get('/recent-activity', getDashboardRecentActivity);
router.get('/energy-balance', getDashboardEnergyBalance);

export default router;
