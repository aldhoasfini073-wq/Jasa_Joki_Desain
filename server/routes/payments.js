import { Router } from 'express';
import { confirmClientPayment, updatePayment } from '../controllers/paymentDeliveryController.js';
import { withPool } from '../utils/http.js';

export default function paymentsRoutes(pool) {
  const router = Router();
  router.patch('/:paymentId', withPool(pool, updatePayment));
  router.patch('/:paymentId/status', withPool(pool, updatePayment));
  router.post('/:paymentId/confirm', withPool(pool, confirmClientPayment));
  return router;
}
