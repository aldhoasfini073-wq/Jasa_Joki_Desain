import { Router } from 'express';
import { createPortfolio, getPortfolios } from '../controllers/portfolioController.js';
import { portfolioImageUpload } from '../middleware/portfolioUpload.js';
import { withPool } from '../utils/http.js';

export default function portfoliosRoutes(pool) {
  const router = Router();
  router.get('/', withPool(pool, getPortfolios));
  router.post('/', portfolioImageUpload.single('image'), withPool(pool, createPortfolio));
  return router;
}
