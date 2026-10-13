import { Router } from 'express';
import {
  createProficiency,
  getProficiencies,
  getProficiencyById,
  updateProficiency,
  deleteProficiency
} from '../controllers/proficiencyController';

const router = Router();

router.post('/', createProficiency);
router.get('/', getProficiencies);
router.get('/:id', getProficiencyById);
router.put('/:id', updateProficiency);
router.delete('/:id', deleteProficiency);

export default router;