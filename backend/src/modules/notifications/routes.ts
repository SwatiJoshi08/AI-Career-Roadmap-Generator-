import { Router } from 'express';
import { getNotifications, getUnreadCount, markAsRead, markAllAsRead } from './controller';
import { authMiddleware } from '../../auth/authMiddleware';

const router = Router();

router.use(authMiddleware);

router.get('/notifications/unread-count', getUnreadCount);
router.get('/notifications', getNotifications);
router.patch('/notifications/read-all', markAllAsRead);
router.patch('/notifications/:id/read', markAsRead);

export default router;
