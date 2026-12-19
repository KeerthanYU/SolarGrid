import { Router } from 'express';
import {
  getContract,
  getContracts,
  getEligibleSellers,
  getTradingParticipants,
  postContract,
  putContract,
  removeContract,
} from '../controllers/contractController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import {
  validateBody,
  validateCreateContractBody,
  validateIdParam,
  validateUpdateContractBody,
} from '../middleware/validationMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/', getContracts);
router.get('/eligible-sellers', getEligibleSellers);
router.get('/participants', getTradingParticipants);
router.get('/:id', validateIdParam('id'), getContract);
router.post(
  '/',
  authorizeRoles('ADMIN', 'PROSUMER', 'CONSUMER'),
  validateBody(validateCreateContractBody),
  postContract
);
router.put(
  '/:id',
  authorizeRoles('ADMIN', 'PROSUMER', 'CONSUMER'),
  validateIdParam('id'),
  validateBody(validateUpdateContractBody),
  putContract
);
router.delete('/:id', authorizeRoles('ADMIN'), validateIdParam('id'), removeContract);

export default router;
