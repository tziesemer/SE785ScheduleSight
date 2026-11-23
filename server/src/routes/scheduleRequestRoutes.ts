/**
 * @fileoverview Routes for managing schedule requests, including time-off and swap requests.
 * @module routes/scheduleRequestRoutes.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */



import { Router } from 'express';
import {
  getEligiblePeersForSwap,
  createTimeOffRequest,
  createSwapRequest,
  handlePeerAction,
  getScheduleRequests,
  reviewScheduleRequest,
} from '../controllers/scheduleRequestController';
import { protect, managerOnly } from '../middlewares/authMiddleware';

const router = Router();

// Peers & Submissions
router.get('/eligible-peers', protect, getEligiblePeersForSwap);
router.post('/time-off', protect, createTimeOffRequest);
router.post('/swap', protect, createSwapRequest);

// Peer Action (Accept/Decline)
router.patch('/:id/peer-action', protect, handlePeerAction);

// Listing & Manager Decisions
router.get('/', protect, getScheduleRequests);
router.patch('/:id/review', protect, managerOnly, reviewScheduleRequest);

export default router;