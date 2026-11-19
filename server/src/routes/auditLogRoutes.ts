import { Router } from 'express'
import { listAuditLogs } from '../controllers/auditLogController'
import { protect, managerOnly } from '../middlewares/authMiddleware'

const router = Router()

router.get('/', protect, managerOnly, listAuditLogs)

export default router
