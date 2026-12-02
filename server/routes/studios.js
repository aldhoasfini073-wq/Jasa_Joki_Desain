import { Router } from 'express';
import { createStudio, getNearbyStudios, getStudios } from '../controllers/dataController.js';
import { withPool } from '../utils/http.js';

export default function studiosRoutes(pool) {
  const router = Router();
  router.get('/nearby', withPool(pool, getNearbyStudios));
  router.get('/', withPool(pool, getStudios));
  router.post('/', withPool(pool, createStudio));
  return router;
}
