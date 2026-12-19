import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  createUser,
  getCsrfToken,
  listUsers,
  login,
  logout,
  me,
  patchUserStatus,
} from '../controllers/authController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import {
  validateBody,
  validateCreateUserBody,
  validateIdParam,
  validateLoginBody,
} from '../middleware/validationMiddleware.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.LOGIN_RATE_LIMIT_MAX || 20),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many login attempts. Please try again later.',
    },
  },
});

router.get('/csrf-token', getCsrfToken);
router.post('/login', loginLimiter, validateBody(validateLoginBody), login);
router.post('/logout', logout);
router.get('/me', authenticate, me);

router.get('/users', authenticate, authorizeRoles('ADMIN'), listUsers);
router.post(
  '/users',
  authenticate,
  authorizeRoles('ADMIN'),
  validateBody(validateCreateUserBody),
  createUser
);
router.patch(
  '/users/:id/status',
  authenticate,
  authorizeRoles('ADMIN'),
  validateIdParam('id'),
  patchUserStatus
);

export default router;
