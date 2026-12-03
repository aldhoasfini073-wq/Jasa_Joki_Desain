import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createOrder } from '../controllers/orderController.js';
import { getDesignReferenceInfo } from '../../src/utils/orderBrief.js';
import { removeDesignReference, designReferenceDirectory } from '../utils/designReferenceFiles.js';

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

function createDesignOrderPool(briefs) {
  const service = {
    service_id: 17,
    base_price: 80000,
    min_quantity: 1,
    is_active: 1,
    category: 'LOGO',
    print_type: 'NONE',
    print_pricing: null,
    studio_location_geojson: null,
  };
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async execute(sql, values) {
      if (sql.startsWith('INSERT INTO orders')) {
        briefs.push(values[2]);
        return [{ insertId: 48 }, []];
      }
      return [{}, []];
    },
  };
  return {
    async execute(sql) {
      if (sql.startsWith('SELECT user_id, phone_number FROM users')) {
        return [[{ user_id: 3, phone_number: '08123456789' }], []];
      }
      if (sql.includes('FROM services JOIN studios')) return [[service], []];
      if (sql.startsWith('SELECT orders.order_id')) {
        return [[{
          order_id: 48,
          client_id: 3,
          service_id: 17,
          brief: briefs[0],
          quantity: 1,
          total_price: 80000,
          status: 'PENDING',
          cancel_reason: null,
          cancel_status: 'NONE',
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
}

test('stores multiple client design references and links on a designer order', async () => {
  const briefs = [];
  const pool = createDesignOrderPool(briefs);
  const response = responseRecorder();
  const uploaded = [
    { originalname: 'palet.webp', mimetype: 'image/webp', buffer: Buffer.from('webp sample') },
    { originalname: 'sketsa.pdf', mimetype: 'application/pdf', buffer: Buffer.from('%PDF sample') },
  ];

  await createOrder(pool, {
    body: {
      client_id: 3,
      service_id: 17,
      brief: 'Logo kedai kopi baru.',
      quantity: 1,
      deadline: '2027-01-15',
      method: 'QRIS',
      reference_link: 'https://www.figma.com/file/example',
      reference_context: 'Gunakan warna dari palet.',
    },
    files: { reference_files: uploaded },
  }, response);

  const references = getDesignReferenceInfo(briefs[0]);
  try {
    assert.equal(response.statusCode, 201);
    assert.equal(references.files.length, 2);
    assert.equal(references.files[0].name, 'palet.webp');
    assert.equal(references.files[0].isImage, true);
    assert.equal(references.files[1].name, 'sketsa.pdf');
    assert.equal(references.link, 'https://www.figma.com/file/example');
    assert.equal(references.context, 'Gunakan warna dari palet.');
    assert.deepEqual(await readFile(path.join(designReferenceDirectory, path.basename(references.files[0].url))), uploaded[0].buffer);
    assert.deepEqual(await readFile(path.join(designReferenceDirectory, path.basename(references.files[1].url))), uploaded[1].buffer);
  } finally {
    await Promise.all(references.files.map((file) => removeDesignReference(file.url)));
  }
});

test('rejects design references on print-only orders', async () => {
  const file = { originalname: 'referensi.png', mimetype: 'image/png', buffer: Buffer.from('reference') };
  const pool = {
    async execute(sql) {
      if (sql.startsWith('SELECT user_id, phone_number FROM users')) {
        return [[{ user_id: 3, phone_number: '08123456789' }], []];
      }
      if (sql.includes('FROM services JOIN studios')) {
        return [[{
          service_id: 22,
          base_price: 100000,
          min_quantity: 1,
          is_active: 1,
          category: 'POSTER',
          print_type: 'POSTER',
          print_pricing: {
            poster_rates: { A4: { HVS: 100000 } },
            print_only_poster_rates: { A4: { HVS: 3000 } },
          },
        }], []];
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
  };

  await assert.rejects(() => createOrder(pool, {
    body: {
      client_id: 3,
      service_id: 22,
      brief: 'Poster siap cetak.',
      quantity: 1,
      deadline: '2027-01-15',
      method: 'QRIS',
      print_mode: 'PRINT_ONLY',
      print_spec: { size: 'A4', paper: 'HVS' },
      design_link: 'https://drive.google.com/file/example',
    },
    files: { reference_files: [file] },
  }, responseRecorder()), (error) => error.status === 400 && error.message.includes('jasa desain'));
});
