import { Router } from 'express';
import { getBootstrap } from '../controllers/dataController.js';
import { asyncRoute, withPool } from '../utils/http.js';
import authRoutes from './auth.js';
import deliveriesRoutes from './deliveries.js';
import messagesRoutes from './messages.js';
import notificationsRoutes from './notifications.js';
import portfoliosRoutes from './portfolios.js';
import ordersRoutes from './orders.js';
import paymentsRoutes from './payments.js';
import revisionsRoutes from './revisions.js';
import servicesRoutes from './services.js';
import studiosRoutes from './studios.js';
import usersRoutes from './users.js';

export default function apiRoutes(pool) {
  const router = Router();
  router.get('/health', asyncRoute(async (_request, response) => {
    await pool.query('SELECT 1');
    response.json({ status: 'ok', database: process.env.DB_NAME || 'jasa_joki_desain' });
  }));
  router.get('/bootstrap', withPool(pool, getBootstrap));
  router.use('/auth', authRoutes(pool));
  router.use('/users', usersRoutes(pool));
  router.use('/studios', studiosRoutes(pool));
  router.use('/services', servicesRoutes(pool));
  router.use('/orders', ordersRoutes(pool));
  router.use('/revisions', revisionsRoutes(pool));
  router.use('/payments', paymentsRoutes(pool));
  router.use('/deliveries', deliveriesRoutes(pool));
  router.use('/messages', messagesRoutes(pool));
  router.use('/notifications', notificationsRoutes(pool));
  router.use('/portfolios', portfoliosRoutes(pool));
  return router;
}
