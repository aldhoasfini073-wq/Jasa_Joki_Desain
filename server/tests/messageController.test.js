import test from 'node:test';
import assert from 'node:assert/strict';
import { createClientMessage, getUserMessages } from '../controllers/messageController.js';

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

function messagePool({ users = [], orders = [], deliveries = [] } = {}) {
  const statements = [];
  return {
    statements,
    async execute(sql, values = []) {
      statements.push({ sql, values });
      if (sql.includes('FROM users WHERE user_id IN')) {
        return [users.filter((user) => values.includes(Number(user.user_id))), []];
      }
      if (sql.includes('FROM orders JOIN services')) return [orders, []];
      if (sql.includes('FROM deliveries')) {
        return [deliveries.filter((delivery) => (
          Number(delivery.order_id) === Number(values[0])
          && Number(delivery.courier_id) === Number(values[1])
        )), []];
      }
      if (sql.startsWith('INSERT INTO client_messages')) return [{ insertId: 31 }, []];
      if (sql.includes('WHERE messages.sender_id = ? OR messages.recipient_id = ?')) return [[], []];
      if (sql.startsWith('SELECT messages.message_id')) {
        return [[{
          message_id: 31,
          client_id: values[0] === 3 || values[1] === 3 ? 3 : null,
          sender_id: values[1] || 1,
          recipient_id: values[2] || 3,
          message_text: 'Mohon cek brief saya.',
          sender_name: 'Pak Adi',
          sender_role: 'CLIENT',
          recipient_name: 'Admin Joki',
          recipient_role: 'ADMIN',
        }], []];
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
  };
}

test('messages are read by participant instead of only by client id', async () => {
  const pool = messagePool({ users: [{ user_id: 1, role: 'DESIGNER' }] });
  const response = responseRecorder();
  await getUserMessages(pool, { query: { user_id: '1' } }, response);
  assert.deepEqual(response.body, []);
  assert.deepEqual(pool.statements[1].values, [1, 1]);
  assert.match(pool.statements[1].sql, /messages\.sender_id = \? OR messages\.recipient_id = \?/);
  await assert.rejects(
    () => getUserMessages(messagePool(), { query: { user_id: '99' } }, responseRecorder()),
    (error) => error.status === 404,
  );
});

test('client can send a short message to an Admin and receives the saved message', async () => {
  const pool = messagePool({ users: [
    { user_id: 3, role: 'CLIENT' },
    { user_id: 6, role: 'ADMIN' },
  ] });
  const response = responseRecorder();
  await createClientMessage(pool, {
    body: {
      client_id: '3',
      sender_id: '3',
      recipient_id: '6',
      message_text: '  Mohon cek brief saya.  ',
    },
  }, response);
  assert.equal(response.statusCode, 201);
  assert.equal(response.body.message_text, 'Mohon cek brief saya.');
  assert.deepEqual(pool.statements.find(({ sql }) => sql.startsWith('INSERT INTO client_messages')).values, [
    3, 3, 6, null, 'Mohon cek brief saya.',
  ]);
});

test('designer and assigned courier can message clients in their order context', async () => {
  const users = [
    { user_id: 1, role: 'DESIGNER' },
    { user_id: 3, role: 'CLIENT' },
    { user_id: 7, role: 'COURIER' },
  ];
  const order = [{ order_id: 16, client_id: 3, designer_id: 1 }];
  const delivery = [{ delivery_id: 9, order_id: 16, courier_id: 7 }];
  const designerPool = messagePool({ users, orders: order });
  const designerResponse = responseRecorder();
  await createClientMessage(designerPool, {
    body: { sender_id: 1, recipient_id: 3, order_id: 16, message_text: 'Preview siap.' },
  }, designerResponse);
  assert.equal(designerResponse.statusCode, 201);
  assert.deepEqual(designerPool.statements.find(({ sql }) => sql.startsWith('INSERT INTO client_messages')).values, [
    3, 1, 3, 16, 'Preview siap.',
  ]);

  const courierPool = messagePool({ users, orders: order, deliveries: delivery });
  const courierResponse = responseRecorder();
  await createClientMessage(courierPool, {
    body: { sender_id: 7, recipient_id: 3, order_id: 16, message_text: 'Saya menuju lokasi.' },
  }, courierResponse);
  assert.equal(courierResponse.statusCode, 201);
  assert.deepEqual(courierPool.statements.find(({ sql }) => sql.includes('FROM deliveries')).values, [16, 7]);
});

test('messages reject unrelated roles and unassigned couriers', async () => {
  const users = [
    { user_id: 3, role: 'CLIENT' },
    { user_id: 7, role: 'COURIER' },
    { user_id: 8, role: 'COURIER' },
  ];
  await assert.rejects(
    () => createClientMessage(messagePool({ users }), {
      body: { sender_id: 3, recipient_id: 7, message_text: 'Halo' },
    }, responseRecorder()),
    (error) => error.status === 400,
  );
  await assert.rejects(
    () => createClientMessage(messagePool({
      users,
      orders: [{ order_id: 16, client_id: 3, designer_id: 1 }],
      deliveries: [{ delivery_id: 9, order_id: 16, courier_id: 7 }],
    }), {
      body: { sender_id: 8, recipient_id: 3, order_id: 16, message_text: 'Halo' },
    }, responseRecorder()),
    (error) => error.status === 403,
  );
  await assert.rejects(
    () => createClientMessage(messagePool({ users }), {
      body: { sender_id: 3, recipient_id: 8, message_text: ' ' },
    }, responseRecorder()),
    (error) => error.status === 400,
  );
});

test('Admin can start an unscoped conversation with a courier', async () => {
  const pool = messagePool({ users: [
    { user_id: 6, role: 'ADMIN' },
    { user_id: 7, role: 'COURIER' },
  ] });
  const response = responseRecorder();
  await createClientMessage(pool, {
    body: { sender_id: 6, recipient_id: 7, message_text: 'Tolong cek tugas baru.' },
  }, response);
  assert.equal(response.statusCode, 201);
  assert.equal(pool.statements.find(({ sql }) => sql.startsWith('INSERT INTO client_messages')).values[0], null);
});
