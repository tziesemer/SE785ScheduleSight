/**
 * @fileoverview Routes for managing workstations, their priority, and category tags.
 * @module routes/workStationRoutes.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { Router } from 'express';
import {
    createWorkstation,
    getWorkstations,
    getWorkstationById,
    updateWorkstation,
    deleteWorkstation
} from '../controllers/workStationController';
import { protect } from '../middlewares/authMiddleware';

const router = Router();

router.post('/', protect, createWorkstation);
router.get('/', getWorkstations);
router.get('/:id', getWorkstationById);
router.put('/:id', protect, updateWorkstation);
router.delete('/:id', protect, deleteWorkstation);

export default router;