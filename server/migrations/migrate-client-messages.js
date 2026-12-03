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
  await pool.query(`CREATE TABLE IF NOT EXISTS client_messages (
    message_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    client_id INT UNSIGNED NULL,
    sender_id INT UNSIGNED NOT NULL,
    recipient_id INT UNSIGNED NOT NULL,
    order_id INT UNSIGNED NULL,
    message_text TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (message_id),
    INDEX idx_client_messages_client_created (client_id, created_at, message_id),
    INDEX idx_client_messages_order (order_id),
    INDEX idx_client_messages_sender_created (sender_id, created_at, message_id),
    INDEX idx_client_messages_recipient_created (recipient_id, created_at, message_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  await pool.query('ALTER TABLE client_messages MODIFY client_id INT UNSIGNED NULL');
  for (const [indexName, columns] of [
    ['idx_client_messages_sender_created', 'sender_id, created_at, message_id'],
    ['idx_client_messages_recipient_created', 'recipient_id, created_at, message_id'],
  ]) {
    const [indexes] = await pool.query(`SHOW INDEX FROM client_messages WHERE Key_name = '${indexName}'`);
    if (!indexes.length) {
      await pool.query(`CREATE INDEX ${indexName} ON client_messages (${columns})`);
    }
  }
  console.log('Tabel pesan lintas peran siap digunakan.');
} catch (error) {
  console.error('Migrasi pesan lintas peran gagal:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
