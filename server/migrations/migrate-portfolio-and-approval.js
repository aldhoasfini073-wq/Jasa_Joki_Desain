import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'jasa_joki_desain',
  connectionLimit: 2,
});

try {
  const [approvalColumns] = await pool.execute(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    ['orders'],
  );
  const orderColumns = new Set(approvalColumns.map((column) => column.COLUMN_NAME));
  const additions = [
    !orderColumns.has('design_approved_at') ? 'ADD COLUMN design_approved_at TIMESTAMP NULL DEFAULT NULL' : null,
    !orderColumns.has('print_ready_at') ? 'ADD COLUMN print_ready_at TIMESTAMP NULL DEFAULT NULL' : null,
  ].filter(Boolean);
  if (additions.length) {
    await pool.query(`ALTER TABLE orders ${additions.join(', ')}`);
    console.log(`Kolom order workflow ditambahkan: ${additions.join(', ')}`);
  } else {
    console.log('Kolom approval dan produksi sudah tersedia.');
  }

  const [userIdColumns] = await pool.execute(
    `SELECT COLUMN_TYPE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    ['users', 'user_id'],
  );
  if (!userIdColumns.length) throw new Error('Kolom users.user_id tidak ditemukan.');
  const userIdType = String(userIdColumns[0].COLUMN_TYPE).toUpperCase();
  if (!/^(?:INT|INTEGER)(?:\(\d+\))?(?: UNSIGNED)?$/.test(userIdType)) {
    throw new Error(`Tipe users.user_id tidak didukung untuk foreign key portofolio: ${userIdType}`);
  }

  await pool.query(`CREATE TABLE IF NOT EXISTS portfolios (
    portfolio_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    designer_id ${userIdType} NOT NULL,
    title VARCHAR(120) NOT NULL,
    category VARCHAR(16) NOT NULL,
    description VARCHAR(1000) NULL,
    image_url VARCHAR(255) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (portfolio_id),
    INDEX idx_portfolios_designer_active (designer_id, is_active, created_at),
    CONSTRAINT fk_portfolios_designer FOREIGN KEY (designer_id) REFERENCES users (user_id)
      ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  console.log('Tabel portfolios siap digunakan.');

  const [paymentColumns] = await pool.execute(
    `SELECT COLUMN_NAME, COLUMN_TYPE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    ['payments', 'method'],
  );
  if (!paymentColumns.length) throw new Error('Kolom payments.method tidak ditemukan.');
  if (!paymentColumns[0].COLUMN_TYPE.toUpperCase().includes("'COD'")) {
    await pool.query("ALTER TABLE payments MODIFY COLUMN method ENUM('TRANSFER','EWALLET','QRIS','COD') NOT NULL");
    console.log('Metode COD ditambahkan ke payments.method.');
  } else {
    console.log('Metode COD sudah tersedia di payments.method.');
  }
} catch (error) {
  console.error('Migrasi portofolio, approval, dan COD gagal:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
