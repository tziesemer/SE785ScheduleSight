/**
 * @fileoverview Express routing definitions for Manager profile operations.
 * @module routes/managerRoutes.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */

import { Router } from 'express';
import {
  createManager,
  getManagers,
  getManagerById,
  updateManager,
  deleteManager
} from '../controllers/managerController';
import { protect, managerOnly } from '../middlewares/authMiddleware';

const router = Router();

// Require active login session across all manager endpoints
router.use(protect);

// Manager management actions restricted to Manager/Admin accounts
router.post('/', managerOnly, createManager);
router.get('/', managerOnly, getManagers);
router.get('/:id', managerOnly, getManagerById);
router.patch('/:id', managerOnly, updateManager);
router.delete('/:id', managerOnly, deleteManager);

export default router;