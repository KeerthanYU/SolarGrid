import { Router } from 'express';
import {
  createMeter,
  deleteMeter,
  getMeterById,
  listMeters,
  updateMeter,
} from '../controllers/meterController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import {
  validateBody,
  validateIdParam,
  validateMeterBody,
} from '../middleware/validationMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/', listMeters);
router.get('/:id', validateIdParam('id'), getMeterById);
router.post('/', authorizeRoles('ADMIN'), validateBody(validateMeterBody), createMeter);
router.put(
  '/:id',
  authorizeRoles('ADMIN'),
  validateIdParam('id'),
  validateBody(validateMeterBody),
  updateMeter
);
router.delete('/:id', authorizeRoles('ADMIN'), validateIdParam('id'), deleteMeter);

export default router;
