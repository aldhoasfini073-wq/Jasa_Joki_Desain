import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

dotenv.config();

const orderColumns = {
  cancel_reason: 'TEXT NULL',
  cancel_status: "ENUM('NONE','PENDING_APPROVAL','APPROVED','REJECTED') NOT NULL DEFAULT 'NONE'",
  cancel_admin_note: 'TEXT NULL',
  cancel_requested_at: 'TIMESTAMP NULL DEFAULT NULL',
  cancel_reviewed_at: 'TIMESTAMP NULL DEFAULT NULL',
  cancel_previous_status: "ENUM('PENDING','PROCESS','REVISION') NULL DEFAULT NULL",
};

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'jasa_joki_desain',
  connectionLimit: 2,
});

try {
  const [ordersColumns] = await pool.execute(
    `SELECT COLUMN_NAME, COLUMN_TYPE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders'`,
  );
  if (!ordersColumns.length) throw new Error('Tabel orders tidak ditemukan pada database aktif.');
  const existingOrderColumns = new Set(ordersColumns.map((column) => column.COLUMN_NAME));
  const additions = Object.entries(orderColumns)
    .filter(([column]) => !existingOrderColumns.has(column))
    .map(([column, definition]) => `ADD COLUMN ${column} ${definition}`);
  if (additions.length) {
    await pool.query(`ALTER TABLE orders ${additions.join(', ')}`);
    console.log(`Kolom pembatalan ditambahkan: ${additions.map((item) => item.match(/ADD COLUMN (\w+)/)[1]).join(', ')}`);
  }

  const orderStatus = ordersColumns.find((column) => column.COLUMN_NAME === 'status')?.COLUMN_TYPE || '';
  if (!orderStatus.includes('CANCEL_REQUESTED') || !orderStatus.includes('CANCELLED')) {
    await pool.query(
      `ALTER TABLE orders MODIFY COLUMN status
       ENUM('PENDING','PROCESS','REVISION','DONE','CANCEL_REQUESTED','CANCELLED')
       NOT NULL DEFAULT 'PENDING'`,
    );
    console.log('ENUM orders.status diperbarui.');
  }

  const [deliveryColumns] = await pool.execute(
    `SELECT COLUMN_TYPE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'deliveries' AND COLUMN_NAME = 'status'`,
  );
  if (!deliveryColumns.length) throw new Error('Kolom deliveries.status tidak ditemukan.');
  if (!deliveryColumns[0].COLUMN_TYPE.includes('CANCELLED')) {
    await pool.query(
      `ALTER TABLE deliveries MODIFY COLUMN status
       ENUM('PENDING','ON_THE_WAY','DONE','CANCELLED') NOT NULL DEFAULT 'PENDING'`,
    );
    console.log('ENUM deliveries.status diperbarui.');
  }
  console.log('Migrasi pembatalan pesanan selesai.');
} catch (error) {
  console.error('Migrasi pembatalan pesanan gagal:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
