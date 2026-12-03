import test from 'node:test';
import assert from 'node:assert/strict';
import { approveDesign } from '../controllers/designApprovalController.js';
import { confirmClientPayment, updateDelivery } from '../controllers/paymentDeliveryController.js';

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

function transactionConnection(execute) {
  return {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    execute,
  };
}

test('client approval finishes a digital order and rejects approval without a deliverable', async () => {
  const statements = [];
  const pool = {
    async getConnection() {
      return transactionConnection(async (sql, values) => {
        statements.push({ sql, values });
        if (sql.includes('FROM orders JOIN services')) {
          return [[{
            order_id: 41,
            client_id: 8,
            brief: '[FILE_HASIL_DESAIN: /uploads/final.png]',
            status: 'PROCESS',
            cancel_status: 'NONE',
            design_approved_at: null,
            category: 'LOGO',
            print_type: 'NONE',
          }], []];
        }
        return [{ affectedRows: 1 }, []];
      });
    },
  };
  const response = responseRecorder();

  await approveDesign(pool, { params: { orderId: '41' }, body: { client_id: 8 } }, response);
  assert.equal(response.body.status, 'DONE');
  assert.ok(statements.some(({ sql }) => sql.includes("SET design_approved_at = CURRENT_TIMESTAMP, status = ?")));

  const noOutputPool = {
    async getConnection() {
      return transactionConnection(async (sql) => {
        if (sql.includes('FROM orders JOIN services')) {
          return [[{
            order_id: 41,
            client_id: 8,
            brief: 'Logo brief',
            status: 'PROCESS',
            cancel_status: 'NONE',
            design_approved_at: null,
            category: 'LOGO',
            print_type: 'NONE',
          }], []];
        }
        throw new Error(`Unexpected SQL in test: ${sql}`);
      });
    },
  };
  await assert.rejects(
    () => approveDesign(noOutputPool, { params: { orderId: '41' }, body: { client_id: 8 } }, responseRecorder()),
    (error) => error.status === 409 && error.message.includes('belum mengirimkan'),
  );
});

test('client cannot confirm COD online; courier completion marks pending COD paid', async () => {
  const paymentConnection = transactionConnection(async (sql) => {
    if (sql.includes('FROM payments JOIN orders')) {
      return [[{
        payment_id: 9,
        method: 'COD',
        payment_status: 'PENDING',
        client_id: 8,
        order_status: 'DONE',
        cancel_status: 'NONE',
        brief: '[MODE: PRINT_ONLY / DESAIN_CLIENT]',
        design_approved_at: null,
      }], []];
    }
    throw new Error(`Unexpected SQL in test: ${sql}`);
  });
  await assert.rejects(
    () => confirmClientPayment(
      { async getConnection() { return paymentConnection; } },
      { params: { paymentId: '9' }, body: { client_id: 8 } },
      responseRecorder(),
    ),
    (error) => error.status === 409 && error.message.includes('COD'),
  );

  const statements = [];
  const deliveryConnection = transactionConnection(async (sql, values) => {
    statements.push({ sql, values });
    if (sql.includes('FROM deliveries JOIN orders')) {
      return [[{
        order_id: 42,
        courier_id: 11,
        delivery_type: 'ANTAR',
        delivery_status: 'ON_THE_WAY',
        order_status: 'DONE',
      }], []];
    }
    return [{ affectedRows: 1 }, []];
  });
  const deliveryPool = {
    async getConnection() { return deliveryConnection; },
    async execute() {
      return [[{
        delivery_id: 6,
        order_id: 42,
        courier_id: 11,
        delivery_type: 'ANTAR',
        location_geojson: null,
        fee: 0,
        status: 'DONE',
      }], []];
    },
  };
  const response = responseRecorder();

  await updateDelivery(
    deliveryPool,
    { params: { deliveryId: '6' }, body: { status: 'DONE' } },
    response,
  );
  assert.ok(statements.some(({ sql, values }) => sql.includes("method = 'COD'") && values[0] === 42));
  assert.equal(response.body.status, 'DONE');
});
