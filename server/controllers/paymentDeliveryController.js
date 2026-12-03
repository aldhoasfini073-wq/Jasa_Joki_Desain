import { assertEnum, ENUMS } from '../utils/enums.js';
import { HttpError, parseDateTime, parseId } from '../utils/http.js';
import { decodeGeometry } from '../utils/geometry.js';

export async function updatePayment(pool, request, response) {
  const paymentId = parseId(request.params.paymentId, 'payment_id');
  const body = request.body || {};
  const connection = await pool.getConnection();
  const fields = [];
  const values = [];
  try {
    await connection.beginTransaction();
    const [payments] = await connection.execute(
      `SELECT payments.payment_id, payments.order_id, orders.status AS order_status,
        orders.cancel_status
       FROM payments JOIN orders ON orders.order_id = payments.order_id
       WHERE payments.payment_id = ? FOR UPDATE`,
      [paymentId],
    );
    if (!payments.length) throw new HttpError(404, 'Pembayaran tidak ditemukan.');
    if (payments[0].order_status === 'CANCEL_REQUESTED' || payments[0].order_status === 'CANCELLED'
    || payments[0].cancel_status === 'PENDING_APPROVAL') {
      throw new HttpError(409, 'Pembayaran tidak dapat diubah saat pembatalan sedang diproses atau sudah disetujui.');
    }

    if (Object.hasOwn(body, 'payment_status')) {
      const status = assertEnum(body.payment_status, ENUMS.paymentStatus, 'payment_status');
      fields.push('payment_status = ?');
      values.push(status);
      fields.push(`paid_at = IF(? = 'PAID', COALESCE(paid_at, CURRENT_TIMESTAMP), NULL)`);
      values.push(status);
    }
    if (Object.hasOwn(body, 'method')) {
      fields.push('method = ?');
      values.push(assertEnum(body.method, ENUMS.paymentMethod, 'method'));
    }
    if (!fields.length) throw new HttpError(400, 'Tidak ada field pembayaran untuk diperbarui.');
    await connection.execute(
      `UPDATE payments SET ${fields.join(', ')} WHERE payment_id = ?`,
      [...values, paymentId],
    );
    const [updatedPayments] = await connection.execute(
      `SELECT payment_id, order_id, amount, method, payment_status, paid_at
       FROM payments WHERE payment_id = ?`,
      [paymentId],
    );
    await connection.commit();
    response.json(updatedPayments[0]);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function confirmClientPayment(pool, request, response) {
  const paymentId = parseId(request.params.paymentId, 'payment_id');
  const clientId = parseId(request.body?.client_id, 'client_id');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT payments.payment_id, payments.order_id, payments.method,
        payments.payment_status, orders.client_id, orders.design_approved_at,
        orders.brief, orders.status AS order_status, orders.cancel_status
       FROM payments JOIN orders ON orders.order_id = payments.order_id
       WHERE payments.payment_id = ? FOR UPDATE`,
      [paymentId],
    );
    if (!rows.length) throw new HttpError(404, 'Pembayaran tidak ditemukan.');
    const payment = rows[0];
    if (Number(payment.client_id) !== clientId) throw new HttpError(403, 'Pembayaran ini bukan milik akun klien tersebut.');
    if (payment.payment_status !== 'PENDING') throw new HttpError(409, 'Pembayaran ini tidak lagi menunggu pembayaran.');
    if (payment.method === 'COD') throw new HttpError(409, 'Pembayaran COD diselesaikan saat barang cetak diterima.');
    if (['CANCEL_REQUESTED', 'CANCELLED'].includes(payment.order_status)
      || payment.cancel_status === 'PENDING_APPROVAL') {
      throw new HttpError(409, 'Pembayaran tidak dapat dilanjutkan saat pembatalan sedang diproses atau sudah disetujui.');
    }
    const printOnly = String(payment.brief || '').includes('[MODE: PRINT_ONLY / DESAIN_CLIENT]');
    if (!payment.design_approved_at && !printOnly) {
      throw new HttpError(409, 'Pembayaran dapat dilanjutkan setelah desain disetujui klien.');
    }
    await connection.execute(
      `UPDATE payments SET payment_status = 'PAID',
        paid_at = COALESCE(paid_at, CURRENT_TIMESTAMP)
       WHERE payment_id = ?`,
      [paymentId],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  const [updated] = await pool.execute(
    'SELECT payment_id, order_id, amount, method, payment_status, paid_at FROM payments WHERE payment_id = ?',
    [paymentId],
  );
  response.json(updated[0]);
}

export async function getDeliveries(pool, request, response) {
  const filters = [];
  const values = [];
  if (request.query.courier_id !== undefined) {
    filters.push('deliveries.courier_id = ?');
    values.push(parseId(request.query.courier_id, 'courier_id'));
  }
  if (request.query.status) {
    filters.push('deliveries.status = ?');
    values.push(assertEnum(request.query.status, ENUMS.deliveryStatus, 'status'));
  }
  if (request.query.delivery_type) {
    filters.push('deliveries.delivery_type = ?');
    values.push(assertEnum(request.query.delivery_type, ENUMS.deliveryType, 'delivery_type'));
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const [rows] = await pool.execute(
    `SELECT deliveries.delivery_id, deliveries.order_id, deliveries.courier_id,
      deliveries.delivery_type, ST_AsGeoJSON(deliveries.location) AS location_geojson,
      deliveries.fee, deliveries.status, deliveries.scheduled_at,
      orders.status AS order_status, orders.brief, orders.quantity, orders.deadline,
      orders.total_price, clients.full_name AS client_name
     FROM deliveries JOIN orders ON orders.order_id = deliveries.order_id
     JOIN users AS clients ON clients.user_id = orders.client_id
     ${where} ORDER BY deliveries.scheduled_at, deliveries.delivery_id`,
    values,
  );
  response.json(rows.map(({ location_geojson, ...delivery }) => ({
    ...delivery,
    location: decodeGeometry(location_geojson),
  })));
}

async function updateDeliveryFields(pool, deliveryId, body) {
  const connection = await pool.getConnection();
  const fields = [];
  const values = [];
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT deliveries.order_id, deliveries.courier_id, deliveries.delivery_type, deliveries.status AS delivery_status,
        orders.status AS order_status
       FROM deliveries JOIN orders ON orders.order_id = deliveries.order_id
       WHERE deliveries.delivery_id = ? FOR UPDATE`,
      [deliveryId],
    );
    if (!rows.length) throw new HttpError(404, 'Data pengiriman tidak ditemukan.');
    const delivery = rows[0];
    if (delivery.order_status === 'CANCEL_REQUESTED' || delivery.order_status === 'CANCELLED'
      || delivery.delivery_status === 'CANCELLED') {
      throw new HttpError(409, 'Pengiriman tidak dapat diubah karena pembatalan pesanan sedang diproses atau sudah disetujui.');
    }

    if (Object.hasOwn(body, 'courier_id')) {
      const courierId = body.courier_id === null ? null : parseId(body.courier_id, 'courier_id');
      if (courierId !== null) {
        const [couriers] = await connection.execute(
          'SELECT user_id FROM users WHERE user_id = ? AND role = ?',
          [courierId, 'COURIER'],
        );
        if (!couriers.length) throw new HttpError(400, 'Akun yang dipilih bukan kurir.');
      }
      if (delivery.delivery_status !== 'PENDING') {
        throw new HttpError(409, 'Kurir hanya dapat ditetapkan selama pengiriman masih PENDING.');
      }
      fields.push('courier_id = ?');
      values.push(courierId);
    }

    if (Object.hasOwn(body, 'status')) {
      const status = assertEnum(body.status, ENUMS.deliveryStatus, 'status');
      const next = { PENDING: 'ON_THE_WAY', ON_THE_WAY: 'DONE' };
      if (delivery.delivery_status !== status && next[delivery.delivery_status] !== status) {
        throw new HttpError(409, 'Status pengiriman harus diperbarui berurutan.');
      }
      if (delivery.delivery_type === 'ANTAR' && status === 'ON_THE_WAY' && delivery.order_status !== 'DONE') {
        throw new HttpError(409, 'Pesanan harus berstatus DONE sebelum hasil diantar.');
      }
      fields.push('status = ?');
      values.push(status);
      if (delivery.delivery_type === 'ANTAR' && status === 'DONE') {
        await connection.execute(
          `UPDATE payments SET payment_status = 'PAID',
            paid_at = COALESCE(paid_at, CURRENT_TIMESTAMP)
           WHERE order_id = ? AND method = 'COD' AND payment_status = 'PENDING'`,
          [delivery.order_id],
        );
      }
    }

    if (Object.hasOwn(body, 'scheduled_at')) {
      fields.push('scheduled_at = ?');
      values.push(parseDateTime(body.scheduled_at));
    }

    if (!fields.length) throw new HttpError(400, 'Tidak ada field pengiriman untuk diperbarui.');
    await connection.execute(
      `UPDATE deliveries SET ${fields.join(', ')} WHERE delivery_id = ?`,
      [...values, deliveryId],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateDelivery(pool, request, response) {
  const deliveryId = parseId(request.params.deliveryId, 'delivery_id');
  await updateDeliveryFields(pool, deliveryId, request.body || {});
  const [rows] = await pool.execute(
    `SELECT delivery_id, order_id, courier_id, delivery_type,
      ST_AsGeoJSON(location) AS location_geojson, fee, status, scheduled_at
     FROM deliveries WHERE delivery_id = ?`,
    [deliveryId],
  );
  const { location_geojson, ...delivery } = rows[0];
  response.json({ ...delivery, location: decodeGeometry(location_geojson) });
}

export async function assignDelivery(pool, request, response) {
  const deliveryId = parseId(request.params.deliveryId, 'deliveryId');
  if (!Object.hasOwn(request.body || {}, 'courier_id')) {
    throw new HttpError(400, 'courier_id wajib dikirim.');
  }
  await updateDeliveryFields(pool, deliveryId, { courier_id: request.body.courier_id });
  response.json({ updated: true, courier_id: request.body?.courier_id ?? null });
}
