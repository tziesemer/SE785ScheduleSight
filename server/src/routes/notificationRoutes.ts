/**
 * @fileoverview Express routing definitions for user notifications.
 * @module routes/notificationRoutes.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */

import { Router } from 'express';
import { NotificationController } from '../controllers/notificationController';
import { protect } from '../middlewares/authMiddleware';

const router = Router();

// All notification routes require standard user authentication
router.use(protect);

router.get('/', NotificationController.getNotifications);
router.patch('/:id/read', NotificationController.markAsRead);
router.patch('/read-all', NotificationController.markAllAsRead);

export default router;