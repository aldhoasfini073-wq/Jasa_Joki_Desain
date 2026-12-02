import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrder } from '../controllers/orderController.js';
import { distanceInKm, estimateDeliveryFee } from '../utils/geo.js';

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
      if (sql.startsWith('SELECT user_id FROM users')) return [[{ user_id: 2 }], []];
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
      print_spec: { size: 'A4', paper: 'HVS', needs_design: false },
      total_price: 1,
    },
  }, response);

  const orderInsert = inserts.find((statement) => statement.sql.startsWith('INSERT INTO orders'));
  const paymentInsert = inserts.find((statement) => statement.sql.startsWith('INSERT INTO payments'));
  assert.equal(response.statusCode, 201);
  assert.equal(orderInsert.values[5], 6000);
  assert.match(orderInsert.values[2], /Ukuran: A4/);
  assert.match(orderInsert.values[2], /Catatan klien:\nCetak untuk acara kampus\./);
  assert.equal(paymentInsert.values[1], 6000);
});

test('adds the server-calculated delivery fee to a custom banner order', async () => {
  const inserts = [];
  const studioLocation = { lat: -2.1, lng: 106.1 };
  const deliveryLocation = { lat: -2.12, lng: 106.12 };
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
    delivery_fee: 0,
    delivery_status: 'PENDING',
    delivery_scheduled_at: '2027-01-15 10:00:00',
  };
  const pool = {
    async execute(sql) {
      if (sql.startsWith('SELECT user_id FROM users')) return [[{ user_id: 2 }], []];
      if (sql.includes('FROM services JOIN studios')) return [[service], []];
      if (sql.startsWith('SELECT orders.order_id')) return [[orderRow], []];
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
    async getConnection() {
      return connection;
    },
  };
  const response = responseRecorder();
  const deliveryFee = estimateDeliveryFee(distanceInKm(studioLocation, deliveryLocation), 'ANTAR');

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
});
