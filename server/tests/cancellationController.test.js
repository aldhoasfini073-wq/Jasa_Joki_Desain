import test from 'node:test';
import assert from 'node:assert/strict';
import { requestCancellation, reviewCancellation } from '../controllers/cancellationController.js';
import { updatePayment } from '../controllers/paymentDeliveryController.js';

function responseRecorder() {
  return {
    body: null,
    json(body) {
      this.body = body;
    },
  };
}

function createPool({ order, paidPayments = [] }) {
  const statements = [];
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async execute(sql, values = []) {
      statements.push({ sql, values });
      if (sql.includes('FROM orders WHERE order_id = ? FOR UPDATE')) return [[{ ...order }], []];
      if (sql.startsWith('SELECT user_id FROM users')) return [[{ user_id: values[0] }], []];
      if (sql.startsWith('SELECT payment_id FROM payments')) return [paidPayments, []];
      return [{ affectedRows: 1 }, []];
    },
  };
  return {
    statements,
    async getConnection() {
      return connection;
    },
  };
}

test('client cancellation requires an active owned order and stores the reason', async () => {
  const pool = createPool({
    order: { order_id: 23, client_id: 8, status: 'PROCESS', cancel_status: 'NONE' },
  });
  const response = responseRecorder();

  await requestCancellation(pool, {
    params: { orderId: '23' },
    body: { client_id: 8, cancel_reason: '  Salah ukuran banner  ' },
  }, response);

  assert.equal(response.body.status, 'CANCEL_REQUESTED');
  assert.equal(pool.statements.find(({ sql }) => sql.startsWith('UPDATE orders')).values[0], 'Salah ukuran banner');
  assert.match(pool.statements.find(({ sql }) => sql.startsWith('UPDATE orders')).sql, /cancel_status = 'PENDING_APPROVAL'/);
});

test('cancellation approval stops active deliveries and fails pending payments', async () => {
  const pool = createPool({
    order: {
      order_id: 23,
      client_id: 8,
      status: 'CANCEL_REQUESTED',
      cancel_status: 'PENDING_APPROVAL',
      cancel_previous_status: 'PROCESS',
    },
    paidPayments: [{ payment_id: 55 }],
  });
  const response = responseRecorder();

  await reviewCancellation(pool, {
    params: { orderId: '23' },
    body: { admin_id: 2, action: 'APPROVE', cancel_admin_note: 'Disetujui' },
  }, response);

  assert.equal(response.body.refund_required, true);
  assert.equal(response.body.status, 'CANCELLED');
  assert.ok(pool.statements.some(({ sql }) => sql.includes("status = 'CANCELLED'")));
  assert.ok(pool.statements.some(({ sql }) => sql.includes("payment_status = 'FAILED'")));
});

test('cancellation rejection restores the previous order status and stores the admin note', async () => {
  const pool = createPool({
    order: {
      order_id: 23,
      client_id: 8,
      status: 'CANCEL_REQUESTED',
      cancel_status: 'PENDING_APPROVAL',
      cancel_previous_status: 'REVISION',
    },
  });
  const response = responseRecorder();

  await reviewCancellation(pool, {
    params: { orderId: '23' },
    body: { admin_id: 2, action: 'REJECT', cancel_admin_note: 'Pesanan sudah mulai dicetak.' },
  }, response);

  const restore = pool.statements.find(({ sql }) => sql.includes("cancel_status = 'REJECTED'"));
  assert.equal(restore.values[0], 'REVISION');
  assert.equal(restore.values[1], 'Pesanan sudah mulai dicetak.');
  assert.equal(response.body.status, 'REJECTED');
});

test('cancellation cannot be requested without a reason', async () => {
  const pool = createPool({
    order: { order_id: 23, client_id: 8, status: 'PENDING', cancel_status: 'NONE' },
  });

  await assert.rejects(() => requestCancellation(pool, {
    params: { orderId: '23' },
    body: { client_id: 8, cancel_reason: '  ' },
  }, responseRecorder()), (error) => error.status === 400);
});

test('payment changes are blocked while cancellation is pending', async () => {
  const statements = [];
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async execute(sql) {
      statements.push(sql);
      if (sql.startsWith('SELECT payments.payment_id')) {
        return [[{ order_status: 'CANCEL_REQUESTED', cancel_status: 'PENDING_APPROVAL' }], []];
      }
      return [{ affectedRows: 1 }, []];
    },
  };
  const pool = { async getConnection() { return connection; } };

  await assert.rejects(() => updatePayment(pool, {
    params: { paymentId: '4' },
    body: { payment_status: 'PAID' },
  }, responseRecorder()), (error) => error.status === 409);

  assert.equal(statements.some((sql) => sql.startsWith('UPDATE payments')), false);
});
