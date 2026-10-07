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