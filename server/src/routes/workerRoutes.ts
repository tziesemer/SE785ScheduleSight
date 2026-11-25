/**
 * @fileoverview Routes for managing workers, including CRUD operations.
 * @module routes/workerRoutes.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */

import { Router } from 'express';
import {
  createWorker,
  getWorkers,
  getWorkerById,
  updateWorker,
  updateWorkerProficiencies,
  reactivateWorker,
  deleteWorker,
  updateWorkerWorkedHours,
  getWorkerStats,
} from '../controllers/workerController';
import { managerOnly, protect } from '../middlewares/authMiddleware';

const router = Router();

router.post('/', protect, managerOnly, createWorker);
router.get('/', protect, getWorkers);
router.get('/stats', protect, managerOnly, getWorkerStats);
router.get('/:id', protect, getWorkerById);
router.put('/:id', protect, managerOnly, updateWorker);
router.put('/:id/proficiencies', protect, managerOnly, updateWorkerProficiencies);
router.patch('/:id/worked-hours', protect, managerOnly, updateWorkerWorkedHours);
router.patch('/:id/reactivate', protect, managerOnly, reactivateWorker);
router.delete('/:id', protect, managerOnly, deleteWorker);


export default router;