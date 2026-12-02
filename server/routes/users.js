import { Router } from 'express';
import { getUsers, updateUserLocation } from '../controllers/dataController.js';
import { withPool } from '../utils/http.js';

export default function usersRoutes(pool) {
  const router = Router();
  router.get('/', withPool(pool, getUsers));
  router.patch('/:userId/location', withPool(pool, updateUserLocation));
  return router;
}
