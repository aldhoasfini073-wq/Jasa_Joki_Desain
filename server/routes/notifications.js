import { Router } from 'express';
import { getClientNotifications } from '../controllers/notificationController.js';
import { withPool } from '../utils/http.js';

export default function notificationsRoutes(pool) {
  const router = Router();
  router.get('/', withPool(pool, getClientNotifications));
  return router;
}
