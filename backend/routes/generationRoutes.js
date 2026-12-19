import { Router } from 'express';
import {
  createGeneration,
  getEnergyBalance,
  getGenerationById,
  listGeneration,
} from '../controllers/energyController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import {
  validateBody,
  validateGenerationBody,
  validateIdParam,
} from '../middleware/validationMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/', listGeneration);
router.get('/balance', getEnergyBalance);
router.get('/:id', validateIdParam('id'), getGenerationById);
router.post(
  '/',
  authorizeRoles('ADMIN', 'PROSUMER'),
  validateBody(validateGenerationBody),
  createGeneration
);

export default router;
