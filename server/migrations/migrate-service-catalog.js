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

  const defaultPosterRates = {
    A4: { HVS: 3000, ART_PAPER: 6000 },
    A3: { HVS: 6000, ART_PAPER: 12000 },
  };
  const readPricing = (value) => {
    if (!value) return {};
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  };

  const [posterServices] = await pool.execute(
    `SELECT service_id, base_price, print_type, print_pricing FROM services
     WHERE category = ? AND print_type IN (?, ?)
       AND LOWER(service_name) LIKE ?`,
    ['POSTER', 'NONE', 'POSTER', '%poster%'],
  );
  for (const service of posterServices) {
    const current = readPricing(service.print_pricing);
    const posterRates = current.poster_rates || defaultPosterRates;
    const printOnlyRates = current.print_only_poster_rates || posterRates;
    await pool.execute(
      'UPDATE services SET print_type = ?, print_pricing = ? WHERE service_id = ?',
      ['POSTER', JSON.stringify({
        ...current,
        poster_rates: posterRates,
        print_only_poster_rates: printOnlyRates,
        design_fee: Number(current.design_fee ?? 0),
      }), service.service_id],
    );
    console.log(`Tarif print-only poster disiapkan untuk layanan ${service.service_id}.`);
  }

  const [bannerServices] = await pool.execute(
    `SELECT service_id, base_price, print_type, print_pricing FROM services
     WHERE print_type = ? OR service_name = ?`,
    ['BANNER', 'Cetak Banner Custom'],
  );
  for (const service of bannerServices) {
    const current = readPricing(service.print_pricing);
    await pool.execute(
      'UPDATE services SET print_type = ?, print_pricing = ? WHERE service_id = ?',
      ['BANNER', JSON.stringify({
        ...current,
        rate_per_m2: Number(current.rate_per_m2) || Number(service.base_price) || 50000,
        print_only_rate_per_m2: Number(current.print_only_rate_per_m2) || 25000,
        design_fee: Number(current.design_fee ?? 0),
      }), service.service_id],
    );
    console.log(`Tarif print-only banner disiapkan untuk layanan ${service.service_id}.`);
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
          JSON.stringify({ rate_per_m2: 50000, print_only_rate_per_m2: 25000, design_fee: 0 }),
        ],
      );
      console.log('Layanan Cetak Banner Custom ditambahkan dengan tarif awal Rp50.000/m².');
    } else {
      console.log('Seed banner dilewati karena belum ada studio dan desainer.');
    }
  }

  const [sablonServices] = await pool.execute(
    `SELECT service_id, print_pricing FROM services WHERE category = ?`,
    ['SABLON'],
  );
  for (const service of sablonServices) {
    const current = readPricing(service.print_pricing);
    await pool.execute(
      'UPDATE services SET print_type = ?, print_pricing = ? WHERE service_id = ?',
      ['SABLON', JSON.stringify({
        ...current,
        print_only_unit_price: Number(current.print_only_unit_price) || 45000,
        design_fee: Number(current.design_fee ?? 0),
      }), service.service_id],
    );
    console.log(`Tarif print-only sablon disiapkan untuk layanan ${service.service_id}.`);
  }
} catch (error) {
  console.error('Migrasi katalog gagal:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
