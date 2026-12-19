import { Router } from 'express';
import {
  getSettlement,
  getSettlements,
  postSettlement,
  putSettlement,
} from '../controllers/settlementController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import {
  validateBody,
  validateCreateSettlementBody,
  validateIdParam,
  validateUpdateSettlementBody,
} from '../middleware/validationMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/', getSettlements);
router.get('/:id', validateIdParam('id'), getSettlement);
router.post(
  '/',
  authorizeRoles('ADMIN'),
  validateBody(validateCreateSettlementBody),
  postSettlement
);
router.put(
  '/:id',
  authorizeRoles('ADMIN'),
  validateIdParam('id'),
  validateBody(validateUpdateSettlementBody),
  putSettlement
);

export default router;
