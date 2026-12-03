import test from 'node:test';
import assert from 'node:assert/strict';
import { getClientNotifications } from '../controllers/notificationController.js';

function responseRecorder() {
  return {
    body: null,
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function notificationPool(user) {
  const statements = [];
  return {
    statements,
    async execute(sql, values) {
      statements.push({ sql, values });
      if (sql === 'SELECT user_id, role FROM users WHERE user_id = ?') {
        return [user ? [user] : [], []];
      }
      return [[{ notification_id: 'sample-1', kind: 'ORDER', status: 'PROCESS' }], []];
    },
  };
}

test('client notifications include order, cancellation, payment, and delivery status sources', async () => {
  const pool = notificationPool({ user_id: 3, role: 'CLIENT' });
  const response = responseRecorder();
  await getClientNotifications(pool, { query: { client_id: '3' } }, response);
  assert.equal(response.body[0].status, 'PROCESS');
  assert.deepEqual(pool.statements[0].values, [3]);
  assert.deepEqual(pool.statements[1].values, [3, 3, 3, 3]);
  assert.match(pool.statements[1].sql, /orders\.cancel_status/);
  assert.match(pool.statements[1].sql, /payments\.payment_status = 'PAID'/);
  assert.match(pool.statements[1].sql, /deliveries\.status IN \('ON_THE_WAY', 'DONE'\)/);
});

test('designer and courier notifications use their assigned work and message inbox', async () => {
  const designerPool = notificationPool({ user_id: 1, role: 'DESIGNER' });
  await getClientNotifications(designerPool, { query: { user_id: '1' } }, responseRecorder());
  assert.deepEqual(designerPool.statements[1].values, [1, 1, 1, 1]);
  assert.match(designerPool.statements[1].sql, /services\.designer_id = \?/);
  assert.match(designerPool.statements[1].sql, /revisions\.requested_at/);
  assert.match(designerPool.statements[1].sql, /orders\.design_approved_at IS NOT NULL/);

  const courierPool = notificationPool({ user_id: 7, role: 'COURIER' });
  await getClientNotifications(courierPool, { query: { user_id: '7' } }, responseRecorder());
  assert.deepEqual(courierPool.statements[1].values, [7, 7]);
  assert.match(courierPool.statements[1].sql, /deliveries\.courier_id = \?/);
  assert.match(courierPool.statements[1].sql, /messages\.recipient_id = \?/);
});

test('Admin notifications include payment, cancellation, delivery, and inbox updates', async () => {
  const pool = notificationPool({ user_id: 6, role: 'ADMIN' });
  await getClientNotifications(pool, { query: { user_id: '6' } }, responseRecorder());
  assert.deepEqual(pool.statements[1].values, [6]);
  assert.match(pool.statements[1].sql, /payments\.payment_status = 'PENDING'/);
  assert.match(pool.statements[1].sql, /orders\.cancel_status = 'PENDING_APPROVAL'/);
  assert.match(pool.statements[1].sql, /messages\.recipient_id = \?/);
});

test('notifications require an existing supported user role', async () => {
  await assert.rejects(
    () => getClientNotifications(notificationPool(null), { query: { user_id: '7' } }, responseRecorder()),
    (error) => error.status === 404,
  );
  await assert.rejects(
    () => getClientNotifications(notificationPool({ user_id: 8, role: 'GUEST' }), { query: { user_id: '8' } }, responseRecorder()),
    (error) => error.status === 400,
  );
});
