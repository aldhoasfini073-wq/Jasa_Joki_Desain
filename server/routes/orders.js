import { Router } from 'express';
import { createOrder, getOrders, saveOrderDeliverable, updateOrderStatus } from '../controllers/orderController.js';
import { requestCancellation, reviewCancellation } from '../controllers/cancellationController.js';
import { createRevision, getOrderRevisions } from '../controllers/revisionController.js';
import { approveDesign, markPrintReady } from '../controllers/designApprovalController.js';
import { clientDesignUpload } from '../middleware/clientDesignUpload.js';
import { finalDesignUpload } from '../middleware/finalDesignUpload.js';
import { withPool } from '../utils/http.js';

export default function ordersRoutes(pool) {
  const router = Router();
  router.get('/', withPool(pool, getOrders));
  router.post('/', clientDesignUpload.fields([
    { name: 'design_file', maxCount: 1 },
    { name: 'reference_files', maxCount: 5 },
  ]), withPool(pool, createOrder));
  router.patch('/:id/status', withPool(pool, updateOrderStatus));
  router.patch('/:id/deliverable', finalDesignUpload.single('file'), withPool(pool, saveOrderDeliverable));
  router.post('/:orderId/approve-design', withPool(pool, approveDesign));
  router.patch('/:orderId/print-ready', withPool(pool, markPrintReady));
  router.post('/:orderId/request-cancel', withPool(pool, requestCancellation));
  router.patch('/:orderId/review-cancel', withPool(pool, reviewCancellation));
  router.get('/:orderId/revisions', withPool(pool, getOrderRevisions));
  router.post('/:orderId/revisions', withPool(pool, createRevision));
  return router;
}
