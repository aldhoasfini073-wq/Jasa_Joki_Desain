import { Router } from 'express';
import { createOrder, getOrders, updateOrderStatus } from '../controllers/orderController.js';
import { createRevision, getOrderRevisions } from '../controllers/revisionController.js';
import { withPool } from '../utils/http.js';

export default function ordersRoutes(pool) {
  const router = Router();
  router.get('/', withPool(pool, getOrders));
  router.post('/', withPool(pool, createOrder));
  router.patch('/:id/status', withPool(pool, updateOrderStatus));
  router.get('/:orderId/revisions', withPool(pool, getOrderRevisions));
  router.post('/:orderId/revisions', withPool(pool, createRevision));
  return router;
}
