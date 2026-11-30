/**
 * @fileoverview Routes for manager/admin dashboard summary metrics and alerts.
 * @module routes/dashboardRoutes.ts
 * @author Thomas Z McMahon 
 * @version 0.1
 */

import { Router } from 'express';
import { getDashboardSummary } from '../controllers/dashboardController';
import { protect, managerOnly } from '../middlewares/authMiddleware';

const router = Router();

router.get('/summary', protect, managerOnly, getDashboardSummary);

export default router;