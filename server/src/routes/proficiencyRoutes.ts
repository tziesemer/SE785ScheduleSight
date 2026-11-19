/**
 * @fileoverview Routes for managing proficiency levels and skills.
 * @module routes/proficiencyRoutes.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { Router } from 'express';
import {
  createProficiency,
  getProficiencies,
  getProficiencyById,
  updateProficiency,
  deleteProficiency
} from '../controllers/proficiencyController';
import { protect } from '../middlewares/authMiddleware';

const router = Router();

router.post('/', protect, createProficiency);
router.get('/', getProficiencies);
router.get('/:id', getProficiencyById);
router.put('/:id', protect, updateProficiency);
router.delete('/:id', protect, deleteProficiency);

export default router;