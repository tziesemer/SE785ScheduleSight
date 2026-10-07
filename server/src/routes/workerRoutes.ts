import { Router } from 'express';
import {
  createWorker,
  getWorkers,
  getWorkerById,
  updateWorker,
  deleteWorker
} from '../controllers/workerController';

const router = Router();

router.post('/', createWorker);
router.get('/', getWorkers);
router.get('/:id', getWorkerById);
router.put('/:id', updateWorker);
router.delete('/:id', deleteWorker);

export default router;