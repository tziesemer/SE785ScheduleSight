/**
 * @fileoverview Routes for managing workstations, their priority, and category tags.
 * @module routes/workStationRoutes.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */

import { Router } from 'express';
import {
  createWorkstation,
  getWorkstations,
  getWorkstationById,
  updateWorkstation,
  reorderWorkstations,
  deleteWorkstation,
} from '../controllers/workStationController';
import { managerOnly, protect } from '../middlewares/authMiddleware';

const router = Router();

router.post('/', protect, managerOnly, createWorkstation);
router.get('/', protect, getWorkstations);
router.put('/reorder', protect, managerOnly, reorderWorkstations); // must stay above '/:id'
router.get('/:id', protect, getWorkstationById);
router.put('/:id', protect, managerOnly, updateWorkstation);
router.delete('/:id', protect, managerOnly, deleteWorkstation);

export default router;