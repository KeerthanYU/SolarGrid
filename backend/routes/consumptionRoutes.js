import { Router } from 'express';
import {
  createConsumption,
  getConsumptionById,
  listConsumption,
} from '../controllers/energyController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import {
  validateBody,
  validateConsumptionBody,
  validateIdParam,
} from '../middleware/validationMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/', listConsumption);
router.get('/:id', validateIdParam('id'), getConsumptionById);
router.post(
  '/',
  authorizeRoles('ADMIN', 'PROSUMER', 'CONSUMER'),
  validateBody(validateConsumptionBody),
  createConsumption
);

export default router;
