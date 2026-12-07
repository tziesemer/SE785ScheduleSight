/**
 * @fileoverview Routes for managing shift schedules, workstation assignments, and worker assignments.
 * @module routes/shiftRoutes.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */


import { Router } from 'express';
import {
  getShiftById,
  listShifts,
  createShift,
  updateShift,
  addWorkstationRequirement,
  updateWorkstationRequirement,
  deleteWorkstationRequirement,
  addWorkerAssignment,
  updateWorkerAssignment,
  deleteWorkerAssignment,
  publishShift,
  completeShift,
  getWorkerSchedule,
} from '../controllers/shiftController';
import { protect, managerOnly } from '../middlewares/authMiddleware';


const router = Router();

// Shift calendar and creation
router.get('/', protect, listShifts);
router.post('/', protect, managerOnly, createShift);

// Worker schedule view
router.get('/worker/:workerId', protect, getWorkerSchedule);

// Individual shift actions
router.get('/:shiftId', protect, getShiftById);
router.patch('/:shiftId', protect, managerOnly, updateShift);
router.post('/:shiftId/publish', protect, managerOnly, publishShift);
router.post('/:shiftId/complete', protect, managerOnly, completeShift);

// Workstation requirement actions
router.post('/:shiftId/workstations', protect, managerOnly, addWorkstationRequirement);
router.patch('/:shiftId/workstations/:workstationAssignmentId', protect, managerOnly, updateWorkstationRequirement);
router.delete('/:shiftId/workstations/:workstationAssignmentId', protect, managerOnly, deleteWorkstationRequirement);

// Worker assignment actions
router.post(
  '/:shiftId/workstations/:workstationAssignmentId/assignments',
  protect,
  managerOnly,
  addWorkerAssignment
);
router.patch(
  '/:shiftId/workstations/:workstationAssignmentId/assignments/:assignmentId',
  protect,
  managerOnly,
  updateWorkerAssignment
);
router.delete(
  '/:shiftId/workstations/:workstationAssignmentId/assignments/:assignmentId',
  protect,
  managerOnly,
  deleteWorkerAssignment
);



export default router;