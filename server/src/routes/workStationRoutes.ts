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

const router = Router();

router.post('/', createWorkstation);
router.get('/', getWorkstations);
router.get('/:id', getWorkstationById);
router.put('/:id', updateWorkstation);
router.delete('/:id', deleteWorkstation);

export default router;