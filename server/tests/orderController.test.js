import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createOrder, getOrders, saveOrderDeliverable } from '../controllers/orderController.js';
import { calculateDeliveryQuote } from '../utils/geo.js';
import { clientDesignDirectory, removeClientDesign } from '../utils/clientDesignFiles.js';
import { finalDesignDirectory, removeFinalDesign } from '../utils/finalDesignFiles.js';

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('creates poster orders using server tariff and stores the print breakdown in brief', async () => {
  const inserts = [];
  const service = {
    service_id: 7,
    base_price: 100000,
    min_quantity: 1,
    is_active: 1,
    print_type: 'POSTER',
    print_pricing: JSON.stringify({
      poster_rates: {
        A4: { HVS: 100000, ART_PAPER: 120000 },
        A3: { HVS: 150000, ART_PAPER: 180000 },
      },
      print_only_poster_rates: {
        A4: { HVS: 3000, ART_PAPER: 6000 },
        A3: { HVS: 6000, ART_PAPER: 12000 },
      },
      design_fee: 25000,
    }),
    studio_location_geojson: null,
  };
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async execute(sql, values) {
      inserts.push({ sql, values });
      if (sql.startsWith('INSERT INTO orders')) return [{ insertId: 31 }, []];
      return [{}, []];
    },
  };
  const orderRow = {
    order_id: 31,
    client_id: 2,
    service_id: 7,
    brief: '[SPESIFIKASI CETAK]\nJenis cetak: Print Poster\nBahan: Kertas HVS',
    quantity: 2,
    total_price: 31000,
    status: 'PENDING',
    payment_payment_id: 9,
    payment_amount: 31000,
    payment_method: 'QRIS',
    payment_status: 'PENDING',
    delivery_delivery_id: null,
  };
  const pool = {
    async execute(sql) {
      if (sql.startsWith('SELECT user_id, phone_number FROM users')) return [[{ user_id: 2, phone_number: '08123456789' }], []];
      if (sql.includes('FROM services JOIN studios')) return [[service], []];
      if (sql.startsWith('SELECT orders.order_id')) return [[orderRow], []];
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
    async getConnection() {
      return connection;
    },
  };
  const response = responseRecorder();

  await createOrder(pool, {
    body: {
      client_id: 2,
      service_id: 7,
      brief: 'Cetak untuk acara kampus.',
      quantity: 2,
      deadline: '2027-01-15',
      method: 'QRIS',
      print_spec: { size: 'A4', paper: 'HVS' },
      print_mode: 'PRINT_ONLY',
      design_link: 'https://drive.google.com/file/d/example',
      total_price: 1,
    },
  }, response);

  const orderInsert = inserts.find((statement) => statement.sql.startsWith('INSERT INTO orders'));
  const paymentInsert = inserts.find((statement) => statement.sql.startsWith('INSERT INTO payments'));
  assert.equal(response.statusCode, 201);
  assert.equal(orderInsert.values[5], 6000);
  assert.match(orderInsert.values[2], /Ukuran: A4/);
  assert.match(orderInsert.values[2], /\[MODE: PRINT_ONLY \/ DESAIN_CLIENT\]/);
  assert.match(orderInsert.values[2], /\[LINK_DESAIN_CLIENT: https:\/\/drive.google.com\/file\/d\/example\]/);
  assert.match(orderInsert.values[2], /Catatan: Cetak untuk acara kampus\./);
  assert.equal(paymentInsert.values[1], 6000);
});

test('requires a file or valid link for print-only orders', async () => {
  const service = {
    service_id: 7,
    base_price: 100000,
    min_quantity: 1,
    is_active: 1,
    print_type: 'POSTER',
    print_pricing: JSON.stringify({
      poster_rates: {
        A4: { HVS: 100000, ART_PAPER: 120000 },
        A3: { HVS: 150000, ART_PAPER: 180000 },
      },
      print_only_poster_rates: {
        A4: { HVS: 3000, ART_PAPER: 6000 },
        A3: { HVS: 6000, ART_PAPER: 12000 },
      },
    }),
  };
  const pool = {
    async execute(sql) {
      if (sql.startsWith('SELECT user_id, phone_number FROM users')) return [[{ user_id: 2, phone_number: '08123456789' }], []];
      if (sql.includes('FROM services JOIN studios')) return [[service], []];
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
  };
  await assert.rejects(
    () => createOrder(pool, {
      body: {
        client_id: 2,
        service_id: 7,
        brief: 'Poster acara.',
        quantity: 1,
        deadline: '2027-01-15',
        method: 'QRIS',
        print_mode: 'PRINT_ONLY',
        print_spec: { size: 'A4', paper: 'HVS' },
      },
    }, responseRecorder()),
    (error) => error.status === 400 && error.message.includes('Unggah file desain'),
  );
});

test('requires digital design deliverables to be sent online, not by courier', async () => {
  const pool = {
    async execute(sql) {
      if (sql.startsWith('SELECT user_id, phone_number FROM users')) {
        return [[{ user_id: 2, phone_number: '08123456789' }], []];
      }
      if (sql.includes('FROM services JOIN studios')) {
        return [[{
          service_id: 12,
          base_price: 25000,
          min_quantity: 1,
          is_active: 1,
          category: 'LOGO',
          print_type: 'NONE',
          print_pricing: null,
        }], []];
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
  };
  await assert.rejects(() => createOrder(pool, {
    body: {
      client_id: 2,
      service_id: 12,
      brief: 'Logo UMKM.',
      quantity: 1,
      deadline: '2027-01-15',
      method: 'QRIS',
      delivery: { delivery_type: 'ANTAR' },
    },
  }, responseRecorder()), /Layanan desain digital dikirim secara online/);
});

test('rejects new pickup delivery orders', async () => {
  const pool = {
    async execute(sql) {
      if (sql.startsWith('SELECT user_id, phone_number FROM users')) {
        return [[{ user_id: 2, phone_number: '08123456789' }], []];
      }
      if (sql.includes('FROM services JOIN studios')) {
        return [[{
          service_id: 13,
          base_price: 45000,
          min_quantity: 1,
          is_active: 1,
          category: 'SABLON',
          print_type: 'SABLON',
          print_pricing: { print_only_unit_price: 45000 },
        }], []];
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
  };
  await assert.rejects(() => createOrder(pool, {
    body: {
      client_id: 2,
      service_id: 13,
      brief: 'Sablon kaos.',
      quantity: 1,
      deadline: '2027-01-15',
      method: 'QRIS',
      delivery: { delivery_type: 'JEMPUT' },
    },
  }, responseRecorder()), /Kurir hanya tersedia untuk mengantar hasil cetakan/);
});

test('lets the assigned designer submit digital output as a Google Drive link', async () => {
  const statements = [];
  const pool = {
    async execute(sql, values) {
      statements.push({ sql, values });
      if (sql.startsWith('SELECT orders.order_id')) {
        return [[{
          order_id: 18,
          brief: 'Brief desain.',
          designer_id: 3,
          category: 'LOGO',
          print_type: 'NONE',
        }], []];
      }
      if (sql.startsWith('SELECT user_id, role')) return [[{ user_id: 3, role: 'DESIGNER' }], []];
      return [{ affectedRows: 1 }, []];
    },
  };
  const response = responseRecorder();
  await saveOrderDeliverable(pool, {
    params: { id: '18' },
    body: { actor_id: '3', link: 'https://drive.google.com/file/d/example' },
  }, response);

  const update = statements.find((statement) => statement.sql.startsWith('UPDATE orders'));
  assert.equal(response.body.updated, true);
  assert.match(update.values[0], /\[LINK_HASIL_DESAIN: https%3A%2F%2Fdrive\.google\.com%2Ffile%2Fd%2Fexample\]/);
});

test('stores an uploaded final design for the client to download', async () => {
  const statements = [];
  const pool = {
    async execute(sql, values) {
      statements.push({ sql, values });
      if (sql.startsWith('SELECT orders.order_id')) {
        return [[{
          order_id: 19,
          brief: 'Brief desain.',
          designer_id: 3,
          category: 'LOGO',
          print_type: 'NONE',
        }], []];
      }
      if (sql.startsWith('SELECT user_id, role')) return [[{ user_id: 3, role: 'DESIGNER' }], []];
      return [{ affectedRows: 1 }, []];
    },
  };
  const response = responseRecorder();
  await saveOrderDeliverable(pool, {
    params: { id: '19' },
    body: { actor_id: '3', link: '' },
    file: {
      originalname: 'logo-final.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('%PDF final design'),
    },
  }, response);

  const update = statements.find((statement) => statement.sql.startsWith('UPDATE orders'));
  const fileUrl = update.values[0].match(/\[FILE_HASIL_DESAIN: ([^\]]+)\]/)?.[1];
  try {
    assert.equal(response.body.updated, true);
    assert.match(fileUrl, /^\/uploads\/final-designs\/[0-9a-f-]+\.pdf$/i);
    assert.deepEqual(await readFile(path.join(finalDesignDirectory, path.basename(fileUrl))), Buffer.from('%PDF final design'));
  } finally {
    if (fileUrl) await removeFinalDesign(fileUrl);
  }
});

test('prevents an unassigned designer from sending digital order files', async () => {
  const pool = {
    async execute(sql) {
      if (sql.startsWith('SELECT orders.order_id')) {
        return [[{
          order_id: 18,
          brief: 'Brief desain.',
          designer_id: 3,
          category: 'LOGO',
          print_type: 'NONE',
        }], []];
      }
      if (sql.startsWith('SELECT user_id, role')) return [[{ user_id: 4, role: 'DESIGNER' }], []];
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
  };
  await assert.rejects(() => saveOrderDeliverable(pool, {
    params: { id: '18' },
    body: { actor_id: '4', link: 'https://drive.google.com/file/d/example' },
  }, responseRecorder()), (error) => error.status === 403);
});

test('designer order filtering excludes print-only client design jobs', async () => {
  let query = '';
  let values = [];
  const pool = {
    async execute(sql, params) {
      query = sql;
      values = params;
      return [[], []];
    },
  };
  await getOrders(pool, { query: { designer_id: '3' } }, responseRecorder());
  assert.match(query, /orders\.brief NOT LIKE \?/);
  assert.deepEqual(values, [3, '%[MODE: PRINT_ONLY / DESAIN_CLIENT]%']);
});

test('stores uploaded client design with the print-only order brief', async () => {
  const inserts = [];
  const service = {
    service_id: 7,
    base_price: 100000,
    min_quantity: 1,
    is_active: 1,
    print_type: 'POSTER',
    print_pricing: {
      poster_rates: {
        A4: { HVS: 100000, ART_PAPER: 120000 },
        A3: { HVS: 150000, ART_PAPER: 180000 },
      },
      print_only_poster_rates: {
        A4: { HVS: 3000, ART_PAPER: 6000 },
        A3: { HVS: 6000, ART_PAPER: 12000 },
      },
    },
  };
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async execute(sql, values) {
      inserts.push({ sql, values });
      if (sql.startsWith('INSERT INTO orders')) return [{ insertId: 35 }, []];
      return [{}, []];
    },
  };
  const pool = {
    async execute(sql) {
      if (sql.startsWith('SELECT user_id, phone_number FROM users')) return [[{ user_id: 2, phone_number: '08123456789' }], []];
      if (sql.includes('FROM services JOIN studios')) return [[service], []];
      if (sql.startsWith('SELECT orders.order_id')) return [[{
        order_id: 35,
        client_id: 2,
        service_id: 7,
        brief: inserts.find((statement) => statement.sql.startsWith('INSERT INTO orders')).values[2],
        quantity: 1,
        total_price: 3000,
        status: 'PENDING',
        studio_id: 1,
        designer_id: 3,
        service_name: 'Poster A4',
        category: 'POSTER',
        base_price: 100000,
        estimated_days: 2,
        studio_name: 'Studio',
        client_name: 'Klien',
        print_type: 'POSTER',
        print_pricing: service.print_pricing,
        payment_payment_id: null,
        delivery_delivery_id: null,
      }], []];
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
    async getConnection() {
      return connection;
    },
  };
  const response = responseRecorder();

  await createOrder(pool, {
    body: {
      client_id: 2,
      service_id: 7,
      brief: 'Poster acara.',
      quantity: 1,
      deadline: '2027-01-15',
      method: 'QRIS',
      print_mode: 'PRINT_ONLY',
      print_spec: { size: 'A4', paper: 'HVS' },
    },
    file: {
      originalname: 'poster-final.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('%PDF-1.7 test file'),
    },
  }, response);

  const insertedBrief = inserts.find((statement) => statement.sql.startsWith('INSERT INTO orders')).values[2];
  const fileUrl = insertedBrief.match(/\[FILE_DESAIN_CLIENT: ([^\]]+)\]/)?.[1];
  try {
    assert.equal(response.statusCode, 201);
    assert.match(insertedBrief, /\[MODE: PRINT_ONLY \/ DESAIN_CLIENT\]/);
    assert.match(fileUrl, /^\/uploads\/client-designs\/[0-9a-f-]+\.pdf$/i);
    assert.deepEqual(await readFile(path.join(clientDesignDirectory, path.basename(fileUrl))), Buffer.from('%PDF-1.7 test file'));
  } finally {
    if (fileUrl) await removeClientDesign(fileUrl);
  }
});

test('adds the server-calculated delivery fee to a custom banner order', async () => {
  const inserts = [];
  const studioLocation = { lat: -2.1, lng: 106.1 };
  const deliveryLocation = { lat: -2.12, lng: 106.12 };
  const deliveryFee = calculateDeliveryQuote(studioLocation, deliveryLocation, null).fee;
  const service = {
    service_id: 8,
    base_price: 50000,
    min_quantity: 1,
    is_active: 1,
    print_type: 'BANNER',
    print_pricing: { rate_per_m2: 50000, design_fee: 0 },
    studio_location_geojson: JSON.stringify({
      type: 'Point',
      coordinates: [studioLocation.lng, studioLocation.lat],
    }),
  };
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async execute(sql, values) {
      inserts.push({ sql, values });
      if (sql.startsWith('INSERT INTO orders')) return [{ insertId: 32 }, []];
      return [{}, []];
    },
  };
  const orderRow = {
    order_id: 32,
    client_id: 2,
    service_id: 8,
    brief: '[SPESIFIKASI CETAK]\nJenis cetak: Cetak Banner Custom\nLuas: 0,96 m²',
    quantity: 2,
    total_price: 0,
    status: 'PENDING',
    studio_location_geojson: JSON.stringify({
      type: 'Point',
      coordinates: [studioLocation.lng, studioLocation.lat],
    }),
    studio_service_area_geojson: null,
    payment_payment_id: 10,
    payment_amount: 0,
    payment_method: 'QRIS',
    payment_status: 'PENDING',
    delivery_delivery_id: 12,
    delivery_courier_id: null,
    delivery_type: 'ANTAR',
    delivery_location_geojson: JSON.stringify({
      type: 'Point',
      coordinates: [deliveryLocation.lng, deliveryLocation.lat],
    }),
    delivery_fee: deliveryFee,
    delivery_status: 'PENDING',
    delivery_scheduled_at: '2027-01-15 10:00:00',
  };
  const pool = {
    async execute(sql) {
      if (sql.startsWith('SELECT user_id, phone_number FROM users')) return [[{ user_id: 2, phone_number: '08123456789' }], []];
      if (sql.includes('FROM services JOIN studios')) return [[service], []];
      if (sql.startsWith('SELECT orders.order_id')) return [[orderRow], []];
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
    async getConnection() {
      return connection;
    },
  };
  const response = responseRecorder();
  await createOrder(pool, {
    body: {
      client_id: 2,
      service_id: 8,
      brief: 'Banner untuk acara kampus.',
      quantity: 2,
      deadline: '2027-01-15',
      method: 'QRIS',
      print_spec: { width: 120, height: 80, unit: 'cm', needs_design: false },
      delivery: {
        delivery_type: 'ANTAR',
        location: deliveryLocation,
        scheduled_at: '2027-01-15T10:00',
      },
    },
  }, response);

  const orderInsert = inserts.find((statement) => statement.sql.startsWith('INSERT INTO orders'));
  const paymentInsert = inserts.find((statement) => statement.sql.startsWith('INSERT INTO payments'));
  const deliveryInsert = inserts.find((statement) => statement.sql.startsWith('INSERT INTO deliveries'));
  assert.equal(orderInsert.values[5], 96000 + deliveryFee);
  assert.equal(paymentInsert.values[1], 96000 + deliveryFee);
  assert.equal(deliveryInsert.values[3], deliveryFee);
  assert.equal(response.body.delivery.zone, 'BANGKA_BELITUNG');
  assert.equal(response.body.delivery.fee, deliveryFee);
  assert.ok(response.body.delivery.distance_km > 0);
});

test('stores delivery address and confirmed client phone with the selected spatial point', async () => {
  const statements = [];
  const studioLocation = { lat: -2.1, lng: 106.1 };
  const deliveryLocation = { lat: -2.12, lng: 106.12 };
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async execute(sql, values) {
      statements.push({ sql, values });
      if (sql.startsWith('INSERT INTO orders')) return [{ insertId: 44 }, []];
      return [{}, []];
    },
  };
  const pool = {
    async execute(sql) {
      if (sql.startsWith('SELECT user_id, phone_number FROM users')) {
        return [[{ user_id: 2, phone_number: '0811111111' }], []];
      }
      if (sql.includes('FROM services JOIN studios')) {
        return [[{
          service_id: 9,
          base_price: 20000,
          min_quantity: 1,
          is_active: 1,
          category: 'SABLON',
          print_type: 'SABLON',
          print_pricing: { print_only_unit_price: 45000 },
          studio_location_geojson: JSON.stringify({
            type: 'Point',
            coordinates: [studioLocation.lng, studioLocation.lat],
          }),
        }], []];
      }
      if (sql.startsWith('SELECT orders.order_id')) {
        return [[{
          order_id: 44,
          client_id: 2,
          service_id: 9,
          brief: 'Logo UMKM\n[Alamat Antar: Gang Melati 4, Kec. Taman Sari, Kota Pangkal Pinang, Kepulauan Bangka Belitung 33121 | HP: +628123456789]',
          quantity: 1,
          total_price: 0,
          status: 'PENDING',
          payment_payment_id: null,
          delivery_delivery_id: null,
        }], []];
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
    async getConnection() {
      return connection;
    },
  };
  const response = responseRecorder();

  await createOrder(pool, {
    body: {
      client_id: 2,
      service_id: 9,
      brief: 'Logo UMKM',
      quantity: 1,
      deadline: '2027-01-15',
      method: 'QRIS',
      delivery: {
        delivery_type: 'ANTAR',
        location: deliveryLocation,
        scheduled_at: '2027-01-15T10:00',
        phone_number: '+628123456789',
        address: {
          detail: 'Gang Melati 4',
          district: 'Taman Sari',
          city: 'Kota Pangkal Pinang',
          province: 'Kepulauan Bangka Belitung',
          postal_code: '33121',
        },
      },
    },
  }, response);

  const orderInsert = statements.find((statement) => statement.sql.startsWith('INSERT INTO orders'));
  const deliveryInsert = statements.find((statement) => statement.sql.startsWith('INSERT INTO deliveries'));
  const userUpdate = statements.find((statement) => statement.sql.startsWith('UPDATE users SET phone_number'));
  assert.match(orderInsert.values[2], /\[Alamat Antar: Gang Melati 4, Kec\. Taman Sari, Kota Pangkal Pinang, Kepulauan Bangka Belitung 33121 \| HP: \+628123456789\]/);
  assert.equal(deliveryInsert.values[2], 'POINT(106.12 -2.12)');
  assert.equal(userUpdate.values[0], '+628123456789');
  assert.equal(userUpdate.values[1], 'POINT(106.12 -2.12)');
});

test('rejects invalid client phone numbers on delivery orders', async () => {
  const pool = {
    async execute(sql) {
      if (sql.startsWith('SELECT user_id, phone_number FROM users')) {
        return [[{ user_id: 2, phone_number: '08123456789' }], []];
      }
      if (sql.includes('FROM services JOIN studios')) {
        return [[{
          service_id: 9,
          base_price: 20000,
          min_quantity: 1,
          is_active: 1,
          category: 'SABLON',
          print_type: 'SABLON',
          print_pricing: { print_only_unit_price: 45000 },
          studio_location_geojson: JSON.stringify({ type: 'Point', coordinates: [106.1, -2.1] }),
        }], []];
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
    async getConnection() {
      throw new Error('Invalid delivery phone must be rejected before starting a transaction.');
    },
  };
  await assert.rejects(createOrder(pool, {
    body: {
      client_id: 2,
      service_id: 9,
      brief: 'Logo UMKM',
      quantity: 1,
      deadline: '2027-01-15',
      method: 'QRIS',
      delivery: {
        delivery_type: 'ANTAR',
        location: { lat: -2.12, lng: 106.12 },
        scheduled_at: '2027-01-15T10:00',
        phone_number: '08123',
        address: {
          detail: 'Gang Melati 4',
          district: 'Taman Sari',
          city: 'Kota Pangkal Pinang',
          province: 'Kepulauan Bangka Belitung',
          postal_code: '33121',
        },
      },
    },
  }, responseRecorder()), /Nomor HP harus berformat Indonesia/);
});
