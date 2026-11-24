/**
 * @fileoverview Routes for managing proficiency levels and skills.
 * @module routes/proficiencyRoutes.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */

import { Router } from 'express';
import {
  createProficiency,
  getProficiencies,
  getProficiencyById,
  updateProficiency,
  deleteProficiency,
} from '../controllers/proficiencyController';
import { managerOnly, protect } from '../middlewares/authMiddleware';

const router = Router();

router.post('/', protect, managerOnly, createProficiency);
router.get('/', protect, getProficiencies);
router.get('/:id', protect, getProficiencyById);
router.put('/:id', protect, managerOnly, updateProficiency);
router.delete('/:id', protect, managerOnly, deleteProficiency);

export default router;