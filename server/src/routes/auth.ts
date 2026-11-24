/**
 * @fileoverview Routes for handling authentication logic.
 * @module routes/auth.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */

import { Router } from 'express';
import { login, changePassword, logout } from '../controllers/authController.js';
import { protect } from '../middlewares/authMiddleware.js';

const router = Router();

router.post('/login', login);
router.post('/change-password', changePassword);
router.post('/logout', protect, logout);

export default router;