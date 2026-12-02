import { Router } from 'express';
import { updateRevision } from '../controllers/revisionController.js';
import { withPool } from '../utils/http.js';

export default function revisionsRoutes(pool) {
  const router = Router();
  router.patch('/:revisionId', withPool(pool, updateRevision));
  router.patch('/:revisionId/status', withPool(pool, updateRevision));
  return router;
}
