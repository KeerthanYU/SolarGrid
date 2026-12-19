import { Router } from 'express';
import {
  createHousehold,
  deleteHousehold,
  getHouseholdById,
  listHouseholds,
  updateHousehold,
} from '../controllers/householdController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import {
  validateBody,
  validateHouseholdBody,
  validateIdParam,
} from '../middleware/validationMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/', listHouseholds);
router.get('/:id', validateIdParam('id'), getHouseholdById);
router.post('/', authorizeRoles('ADMIN'), validateBody(validateHouseholdBody), createHousehold);
router.put(
  '/:id',
  authorizeRoles('ADMIN'),
  validateIdParam('id'),
  validateBody(validateHouseholdBody),
  updateHousehold
);
router.delete('/:id', authorizeRoles('ADMIN'), validateIdParam('id'), deleteHousehold);

export default router;
