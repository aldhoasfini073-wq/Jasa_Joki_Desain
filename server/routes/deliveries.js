import { Router } from 'express';
import {
  assignDelivery,
  getDeliveries,
  updateDelivery,
} from '../controllers/paymentDeliveryController.js';
import { withPool } from '../utils/http.js';

export default function deliveriesRoutes(pool) {
  const router = Router();
  router.get('/', withPool(pool, getDeliveries));
  router.patch('/:deliveryId', withPool(pool, updateDelivery));
  router.patch('/:deliveryId/status', withPool(pool, updateDelivery));
  router.patch('/:deliveryId/assignment', withPool(pool, assignDelivery));
  return router;
}
