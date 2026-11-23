/**
 * @fileoverview Routes for managing workers, including CRUD operations.
 * @module routes/workerRoutes.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { Router } from 'express';
import {
  createWorker,
  getWorkers,
  getWorkerById,
  updateWorker,
  updateWorkerProficiencies,
  deleteWorker,
  updateWorkerWorkedHours
} from '../controllers/workerController';
import { managerOnly, protect } from '../middlewares/authMiddleware';

const router = Router();

router.post('/', protect, createWorker);
router.get('/', getWorkers);
router.get('/:id', getWorkerById);
router.put('/:id', protect, updateWorker);
router.put('/:id/proficiencies', protect, updateWorkerProficiencies);
router.delete('/:id', protect, deleteWorker);
router.patch('/:id/worked-hours', protect, managerOnly, updateWorkerWorkedHours);

export default router;