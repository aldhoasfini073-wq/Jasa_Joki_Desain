import { Router } from 'express';
import { login } from '../controllers/dataController.js';
import { withPool } from '../utils/http.js';

export default function authRoutes(pool) {
  const router = Router();
  router.post('/login', withPool(pool, login));
  return router;
}
