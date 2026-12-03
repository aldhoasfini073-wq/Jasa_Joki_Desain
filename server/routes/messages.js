import { Router } from 'express';
import { createClientMessage, getClientMessages } from '../controllers/messageController.js';
import { withPool } from '../utils/http.js';

export default function messagesRoutes(pool) {
  const router = Router();
  router.get('/', withPool(pool, getClientMessages));
  router.post('/', withPool(pool, createClientMessage));
  return router;
}
