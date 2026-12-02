import { Router } from 'express';
import {
  createService,
  deleteService,
  getServices,
  updateService,
  updateServiceStatus,
} from '../controllers/serviceController.js';
import { serviceImageUpload } from '../middleware/serviceUpload.js';
import { withPool } from '../utils/http.js';

export default function servicesRoutes(pool) {
  const router = Router();
  router.get('/', withPool(pool, getServices));
  router.post('/', serviceImageUpload.single('image'), withPool(pool, createService));
  router.put('/:id', serviceImageUpload.single('image'), withPool(pool, updateService));
  router.patch('/:id', serviceImageUpload.single('image'), withPool(pool, updateService));
  router.patch('/:id/status', withPool(pool, updateServiceStatus));
  router.delete('/:id', withPool(pool, deleteService));
  return router;
}
