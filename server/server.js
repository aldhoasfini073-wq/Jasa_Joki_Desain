import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import mysql from 'mysql2/promise';
import apiRoutes from './routes/index.js';
import { clientDesignDirectory } from './utils/clientDesignFiles.js';
import { finalDesignDirectory } from './utils/finalDesignFiles.js';
import { designReferenceDirectory } from './utils/designReferenceFiles.js';
import { serviceImageDirectory } from './utils/serviceImages.js';
import { portfolioImageDirectory } from './utils/portfolioImages.js';
import { errorHandler } from './utils/http.js';

dotenv.config();

export function createApp(pool) {
  const app = express();
  const origins = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(cors({ origin: origins }));
  app.use(express.json({ limit: '1mb' }));
  app.use('/uploads/services', express.static(serviceImageDirectory, { dotfiles: 'deny', index: false }));
  app.use('/uploads/portfolios', express.static(portfolioImageDirectory, { dotfiles: 'deny', index: false }));
  app.use('/uploads/client-designs', express.static(clientDesignDirectory, { dotfiles: 'deny', index: false }));
  app.use('/uploads/final-designs', express.static(finalDesignDirectory, { dotfiles: 'deny', index: false }));
  app.use('/uploads/design-references', express.static(designReferenceDirectory, { dotfiles: 'deny', index: false }));
  app.use('/api', apiRoutes(pool));
  app.use((_request, response) => response.status(404).json({ error: 'Endpoint tidak ditemukan.' }));
  app.use(errorHandler);
  return app;
}

export function createDatabasePool() {
  return mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'jasa_joki_desain',
    waitForConnections: true,
    connectionLimit: 10,
    decimalNumbers: true,
    dateStrings: true,
  });
}

export async function startServer() {
  const pool = createDatabasePool();
  const port = Number(process.env.API_PORT || 3001);
  try {
    await pool.query('SELECT 1');
    const app = createApp(pool);
    const server = app.listen(port, '127.0.0.1', () => {
      console.log(`API siap di http://127.0.0.1:${port}`);
    });
    return { app, pool, server };
  } catch (error) {
    console.error('Gagal menghubungkan API ke MySQL:', error.message);
    await pool.end();
    process.exitCode = 1;
    return null;
  }
}

await startServer();
