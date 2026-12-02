import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

dotenv.config();

const definitions = {
  description: 'TEXT NULL',
  image_url: 'VARCHAR(255) NULL',
  is_active: 'TINYINT(1) NOT NULL DEFAULT 1',
  min_quantity: 'INT NOT NULL DEFAULT 1',
  print_type: "VARCHAR(16) NOT NULL DEFAULT 'NONE'",
  print_pricing: 'TEXT NULL',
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
  const [existingColumns] = await pool.execute(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    ['services'],
  );
  const existing = new Set(existingColumns.map((column) => column.COLUMN_NAME));
  const additions = Object.entries(definitions)
    .filter(([column]) => !existing.has(column))
    .map(([column, definition]) => `ADD COLUMN ${column} ${definition}`);
  if (additions.length) {
    await pool.query(`ALTER TABLE services ${additions.join(', ')}`);
    console.log(`Kolom katalog ditambahkan: ${additions.map((item) => item.match(/ADD COLUMN (\w+)/)[1]).join(', ')}`);
  } else {
    console.log('Kolom katalog sudah tersedia; tidak ada perubahan skema.');
  }

  const [posterServices] = await pool.execute(
    `SELECT service_id, base_price FROM services
     WHERE category = ? AND print_type = ? AND LOWER(service_name) LIKE ?`,
    ['POSTER', 'NONE', '%poster%'],
  );
  const posterPricing = (basePrice) => JSON.stringify({
    poster_rates: {
      A4: { HVS: 3000, ART_PAPER: 6000 },
      A3: { HVS: 6000, ART_PAPER: 12000 },
    },
    design_fee: Number(basePrice),
  });
  for (const service of posterServices) {
    await pool.execute(
      'UPDATE services SET print_type = ?, print_pricing = ? WHERE service_id = ?',
      ['POSTER', posterPricing(service.base_price), service.service_id],
    );
    console.log(`Print Poster diaktifkan untuk layanan ${service.service_id}.`);
  }

  const [bannerServices] = await pool.execute(
    `SELECT service_id, print_type FROM services
     WHERE print_type = ? OR service_name = ? LIMIT 1`,
    ['BANNER', 'Cetak Banner Custom'],
  );
  if (bannerServices.length && bannerServices[0].print_type !== 'BANNER') {
    await pool.execute(
      'UPDATE services SET print_type = ?, print_pricing = ? WHERE service_id = ?',
      ['BANNER', JSON.stringify({ rate_per_m2: 50000, design_fee: 0 }), bannerServices[0].service_id],
    );
    console.log(`Layanan banner ${bannerServices[0].service_id} dikonfigurasi dengan tarif awal Rp50.000/m².`);
  }
  if (!bannerServices.length) {
    const [partners] = await pool.execute(
      `SELECT studios.studio_id, users.user_id AS designer_id
       FROM studios JOIN users ON users.role = ?
       ORDER BY studios.studio_id, users.user_id LIMIT 1`,
      ['DESIGNER'],
    );
    if (partners.length) {
      await pool.execute(
        `INSERT INTO services (
          studio_id, designer_id, service_name, category, base_price, estimated_days,
          description, is_active, min_quantity, print_type, print_pricing
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          partners[0].studio_id,
          partners[0].designer_id,
          'Cetak Banner Custom',
          'POSTER',
          50000,
          2,
          'Cetak banner ukuran custom. Masukkan lebar dan panjang dalam cm atau meter; tarif dihitung per m².',
          1,
          1,
          'BANNER',
          JSON.stringify({ rate_per_m2: 50000, design_fee: 0 }),
        ],
      );
      console.log('Layanan Cetak Banner Custom ditambahkan dengan tarif awal Rp50.000/m².');
    } else {
      console.log('Seed banner dilewati karena belum ada studio dan desainer.');
    }
  }
} catch (error) {
  console.error('Migrasi katalog gagal:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
