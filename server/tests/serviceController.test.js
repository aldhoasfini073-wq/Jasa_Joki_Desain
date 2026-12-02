import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createService,
  deleteService,
  getServices,
  updateService,
  updateServiceStatus,
} from '../controllers/serviceController.js';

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

test('service listing hides inactive rows unless explicitly requested', async () => {
  const statements = [];
  const pool = {
    async execute(sql, values) {
      statements.push({ sql, values });
      return [[], []];
    },
  };
  const response = responseRecorder();
  await getServices(pool, { query: {} }, response);
  assert.match(statements[0].sql, /services\.is_active = 1/);

  await getServices(pool, { query: { include_inactive: 'true' } }, response);
  assert.doesNotMatch(statements[1].sql, /services\.is_active = 1/);
});

test('service creation validates partners and persists the expanded catalog fields', async () => {
  const inserted = [];
  const service = {
    service_id: 12,
    studio_id: 2,
    designer_id: 3,
    service_name: 'Poster acara kampus',
    category: 'POSTER',
    base_price: 125000,
    estimated_days: 3,
    description: 'File akhir PDF',
    image_url: 'https://example.test/poster.webp',
    is_active: 1,
    min_quantity: 2,
  };
  const pool = {
    async execute(sql, values) {
      if (sql.includes('FROM studios')) return [[{ studio_id: 2 }], []];
      if (sql.includes('FROM users')) return [[{ user_id: 3 }], []];
      if (sql.startsWith('INSERT INTO services')) {
        inserted.push({ sql, values });
        return [{ insertId: 12 }, []];
      }
      if (sql.includes('WHERE services.service_id = ?')) return [[service], []];
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
  };
  const response = responseRecorder();
  await createService(pool, {
    body: {
      studio_id: '2',
      designer_id: '3',
      service_name: service.service_name,
      category: service.category,
      base_price: '125000',
      estimated_days: '3',
      min_quantity: '2',
      description: service.description,
      image_url: service.image_url,
    },
  }, response);
  assert.equal(response.statusCode, 201);
  assert.equal(response.body.service_id, 12);
  assert.match(inserted[0].sql, /description, image_url, is_active, min_quantity, print_type, print_pricing/);
  assert.deepEqual(inserted[0].values.slice(-6), [service.description, service.image_url, 1, 2, 'NONE', null]);
});

test('service status rejects values outside the active/inactive enum', async () => {
  await assert.rejects(
    () => updateServiceStatus({}, { params: { id: '1' }, body: { is_active: 2 } }, responseRecorder()),
    (error) => error.status === 400,
  );
});

test('service creation validates and persists print pricing configuration', async () => {
  const insert = { values: null };
  const service = {
    service_id: 18,
    studio_id: 2,
    designer_id: 3,
    service_name: 'Poster A4',
    category: 'POSTER',
    base_price: 0,
    estimated_days: 1,
    print_type: 'POSTER',
    print_pricing: {
      poster_rates: {
        A4: { HVS: 3000, ART_PAPER: 6000 },
        A3: { HVS: 6000, ART_PAPER: 12000 },
      },
      design_fee: 0,
    },
  };
  const pool = {
    async execute(sql, values) {
      if (sql.includes('FROM studios')) return [[{ studio_id: 2 }], []];
      if (sql.includes('FROM users')) return [[{ user_id: 3 }], []];
      if (sql.startsWith('INSERT INTO services')) {
        insert.values = values;
        return [{ insertId: 18 }, []];
      }
      if (sql.includes('WHERE services.service_id = ?')) return [[service], []];
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
  };
  const response = responseRecorder();
  await createService(pool, {
    body: {
      studio_id: '2',
      designer_id: '3',
      service_name: service.service_name,
      category: service.category,
      base_price: '0',
      estimated_days: '1',
      min_quantity: '1',
      print_type: service.print_type,
      print_pricing: JSON.stringify(service.print_pricing),
    },
  }, response);
  assert.equal(response.statusCode, 201);
  assert.equal(response.body.print_type, 'POSTER');
  assert.deepEqual(JSON.parse(insert.values.at(-1)), {
    ...service.print_pricing,
    print_only_poster_rates: service.print_pricing.poster_rates,
  });
  assert.deepEqual(response.body.print_pricing.print_only_poster_rates, service.print_pricing.poster_rates);
});

test('service editing updates the poster tariff configuration', async () => {
  const oldPricing = {
    poster_rates: {
      A4: { HVS: 3000, ART_PAPER: 6000 },
      A3: { HVS: 6000, ART_PAPER: 12000 },
    },
    print_only_poster_rates: {
      A4: { HVS: 3000, ART_PAPER: 6000 },
      A3: { HVS: 6000, ART_PAPER: 12000 },
    },
    design_fee: 0,
  };
  const nextPricing = {
    poster_rates: {
      A4: { HVS: 4500, ART_PAPER: 7500 },
      A3: { HVS: 8000, ART_PAPER: 14000 },
    },
    print_only_poster_rates: {
      A4: { HVS: 5000, ART_PAPER: 8500 },
      A3: { HVS: 9000, ART_PAPER: 15000 },
    },
    design_fee: 25000,
  };
  const update = { sql: '', values: [] };
  const updatedService = {
    service_id: 18,
    studio_id: 2,
    designer_id: 3,
    service_name: 'Poster A4',
    category: 'POSTER',
    base_price: 0,
    estimated_days: 1,
    description: null,
    image_url: null,
    is_active: 1,
    min_quantity: 1,
    print_type: 'POSTER',
    print_pricing: nextPricing,
  };
  const pool = {
    async execute(sql, values) {
      if (sql.includes('FROM services WHERE service_id = ?')) return [[{
        studio_id: 2,
        designer_id: 3,
        service_name: 'Poster A4',
        category: 'POSTER',
        base_price: 0,
        estimated_days: 1,
        description: null,
        image_url: null,
        is_active: 1,
        min_quantity: 1,
        print_type: 'POSTER',
        print_pricing: oldPricing,
      }], []];
      if (sql.includes('FROM studios')) return [[{ studio_id: 2 }], []];
      if (sql.includes('FROM users')) return [[{ user_id: 3 }], []];
      if (sql.startsWith('UPDATE services SET')) {
        update.sql = sql;
        update.values = values;
        return [{ affectedRows: 1 }, []];
      }
      if (sql.includes('WHERE services.service_id = ?')) return [[updatedService], []];
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
  };
  const response = responseRecorder();
  await updateService(pool, {
    method: 'PUT',
    params: { id: '18' },
    body: {
      studio_id: '2',
      designer_id: '3',
      service_name: 'Poster A4',
      category: 'POSTER',
      base_price: '0',
      estimated_days: '1',
      min_quantity: '1',
      description: '',
      image_url: '',
      is_active: '1',
      print_type: 'POSTER',
      print_pricing: JSON.stringify(nextPricing),
    },
  }, response);
  assert.equal(response.body.print_pricing.poster_rates.A4.HVS, 4500);
  assert.equal(response.body.print_pricing.print_only_poster_rates.A4.HVS, 5000);
  assert.match(update.sql, /print_type = \?, print_pricing = \?/);
  assert.deepEqual(JSON.parse(update.values.at(-2)), nextPricing);
});

test('service with order history is preserved and returns an archive recommendation', async () => {
  let deleted = false;
  const connection = {
    async beginTransaction() {},
    async rollback() {},
    async commit() {},
    release() {},
    async execute(sql) {
      if (sql.includes('SELECT image_url')) return [[{ image_url: null }], []];
      if (sql.includes('SELECT order_id FROM orders')) return [[{ order_id: 8 }], []];
      if (sql.startsWith('DELETE FROM services')) deleted = true;
      return [[], []];
    },
  };
  const pool = { async getConnection() { return connection; } };
  await assert.rejects(
    () => deleteService(pool, { params: { id: '4' } }, responseRecorder()),
    (error) => error.status === 409 && error.message.includes('is_active = 0'),
  );
  assert.equal(deleted, false);
});
