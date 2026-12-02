import { assertEnum, ENUMS } from '../utils/enums.js';
import { distanceInKm, estimateDeliveryFee } from '../utils/geo.js';
import {
  HttpError,
  parseDate,
  parseDateTime,
  parseId,
} from '../utils/http.js';
import { decodeGeometry, pointToWkt } from '../utils/geometry.js';
import { calculatePrintOrder, createPrintBrief, parsePrintPricing } from '../utils/printPricing.js';

const orderSelect = `SELECT orders.order_id, orders.client_id, orders.service_id, orders.brief,
  orders.quantity, orders.deadline, orders.total_price, orders.status, orders.created_at,
  services.studio_id, services.designer_id, services.service_name, services.category,
  services.base_price, services.estimated_days, services.print_type, services.print_pricing,
  studios.studio_name,
  clients.full_name AS client_name,
  pay.payment_id AS payment_payment_id, pay.amount AS payment_amount,
  pay.method AS payment_method, pay.payment_status AS payment_status, pay.paid_at AS payment_paid_at,
  delivery.delivery_id AS delivery_delivery_id, delivery.courier_id AS delivery_courier_id,
  delivery.delivery_type AS delivery_type, ST_AsGeoJSON(delivery.location) AS delivery_location_geojson,
  delivery.fee AS delivery_fee, delivery.status AS delivery_status,
  delivery.scheduled_at AS delivery_scheduled_at
 FROM orders
 JOIN services ON services.service_id = orders.service_id
 JOIN studios ON studios.studio_id = services.studio_id
 JOIN users AS clients ON clients.user_id = orders.client_id
 LEFT JOIN payments AS pay ON pay.payment_id = (
   SELECT MAX(payment_id) FROM payments WHERE payments.order_id = orders.order_id
 )
 LEFT JOIN deliveries AS delivery ON delivery.delivery_id = (
   SELECT MAX(delivery_id) FROM deliveries WHERE deliveries.order_id = orders.order_id
 )`;

function mapOrder(row) {
  const {
    studio_id, designer_id, service_name, category, base_price, estimated_days, studio_name, client_name,
    print_type, print_pricing,
    payment_payment_id, payment_amount, payment_method, payment_status, payment_paid_at,
    delivery_delivery_id, delivery_courier_id, delivery_type, delivery_location_geojson,
    delivery_fee, delivery_status, delivery_scheduled_at,
    ...order
  } = row;
  return {
    ...order,
    client: { user_id: order.client_id, full_name: client_name },
    service: {
      service_id: order.service_id, studio_id, designer_id, service_name, category,
      base_price, estimated_days, studio_name, print_type: print_type || 'NONE',
      print_pricing: parsePrintPricing(print_pricing, print_type || 'NONE'),
    },
    payment: payment_payment_id === null ? null : {
      payment_id: payment_payment_id,
      order_id: order.order_id,
      amount: payment_amount,
      method: payment_method,
      payment_status,
      paid_at: payment_paid_at,
    },
    delivery: delivery_delivery_id === null ? null : {
      delivery_id: delivery_delivery_id,
      order_id: order.order_id,
      courier_id: delivery_courier_id,
      delivery_type,
      location: decodeGeometry(delivery_location_geojson),
      fee: delivery_fee,
      status: delivery_status,
      scheduled_at: delivery_scheduled_at,
    },
  };
}

async function findOrder(db, orderId) {
  const [rows] = await db.execute(`${orderSelect} WHERE orders.order_id = ?`, [orderId]);
  return rows.length ? mapOrder(rows[0]) : null;
}

export async function getOrders(pool, request, response) {
  const filters = [];
  const values = [];
  if (request.query.client_id !== undefined) {
    filters.push('orders.client_id = ?');
    values.push(parseId(request.query.client_id, 'client_id'));
  }
  if (request.query.designer_id !== undefined) {
    filters.push(`EXISTS (
      SELECT 1 FROM services AS assigned_service
      WHERE assigned_service.service_id = orders.service_id AND assigned_service.designer_id = ?
    )`);
    values.push(parseId(request.query.designer_id, 'designer_id'));
  }
  if (request.query.courier_id !== undefined) {
    filters.push(`EXISTS (
      SELECT 1 FROM deliveries AS assigned_delivery
      WHERE assigned_delivery.order_id = orders.order_id AND assigned_delivery.courier_id = ?
    )`);
    values.push(parseId(request.query.courier_id, 'courier_id'));
  }
  if (request.query.status) {
    filters.push('orders.status = ?');
    values.push(assertEnum(request.query.status, ENUMS.orderStatus, 'status'));
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const [rows] = await pool.execute(`${orderSelect} ${where} ORDER BY orders.created_at DESC, orders.order_id DESC`, values);
  response.json(rows.map(mapOrder));
}

export async function createOrder(pool, request, response) {
  const { client_id, service_id, brief, quantity, deadline, method, delivery, print_spec } = request.body || {};
  const clientId = parseId(client_id, 'client_id');
  const serviceId = parseId(service_id, 'service_id');
  if (typeof brief !== 'string' || !brief.trim()) throw new HttpError(400, 'Brief pesanan wajib diisi.');
  const orderQuantity = Number(quantity);
  if (!Number.isSafeInteger(orderQuantity) || orderQuantity < 1 || orderQuantity > 500) {
    throw new HttpError(400, 'Jumlah harus antara 1 dan 500.');
  }
  const orderDeadline = parseDate(deadline);
  const paymentMethod = assertEnum(method, ENUMS.paymentMethod, 'method');
  const [clients] = await pool.execute('SELECT user_id FROM users WHERE user_id = ? AND role = ?', [clientId, 'CLIENT']);
  if (!clients.length) throw new HttpError(403, 'Akun ini tidak terdaftar sebagai klien.');
  const [services] = await pool.execute(
    `SELECT services.service_id, services.base_price, services.min_quantity, services.is_active,
      services.print_type, services.print_pricing,
      ST_AsGeoJSON(studios.location) AS studio_location_geojson
     FROM services JOIN studios ON studios.studio_id = services.studio_id
     WHERE services.service_id = ?`,
    [serviceId],
  );
  if (!services.length) throw new HttpError(404, 'Layanan tidak ditemukan.');
  if (Number(services[0].is_active) !== 1) throw new HttpError(409, 'Layanan ini sedang tidak tersedia.');
  if (orderQuantity < Number(services[0].min_quantity)) {
    throw new HttpError(400, `Jumlah minimal untuk layanan ini adalah ${services[0].min_quantity}.`);
  }

  const printType = services[0].print_type || 'NONE';
  const printQuote = printType === 'NONE'
    ? null
    : calculatePrintOrder({
      printType,
      pricing: services[0].print_pricing,
      spec: print_spec,
      quantity: orderQuantity,
      basePrice: Number(services[0].base_price),
    });
  const orderBrief = printQuote ? createPrintBrief(brief, printQuote) : brief.trim();

  let deliveryFee = 0;
  let deliveryLocation = null;
  let deliverySchedule = null;
  let deliveryType = null;
  if (delivery !== null && delivery !== undefined) {
    deliveryType = assertEnum(delivery.delivery_type, ENUMS.deliveryType, 'delivery_type');
    deliveryLocation = delivery.location;
    const deliveryWkt = pointToWkt(deliveryLocation, 'antar-jemput');
    deliverySchedule = parseDateTime(delivery.scheduled_at);
    const studioLocation = decodeGeometry(services[0].studio_location_geojson);
    if (!studioLocation) throw new HttpError(400, 'Lokasi studio belum tersedia untuk menghitung ongkos.');
    deliveryFee = estimateDeliveryFee(distanceInKm(studioLocation, deliveryLocation), deliveryType);
    deliveryLocation = { lat: Number(deliveryLocation.lat), lng: Number(deliveryLocation.lng) };
    delivery.pointWkt = deliveryWkt;
  }

  const totalPrice = (printQuote
    ? printQuote.total
    : Number(services[0].base_price) * orderQuantity) + deliveryFee;
  const connection = await pool.getConnection();
  let orderId;
  try {
    await connection.beginTransaction();
    const [orderResult] = await connection.execute(
      `INSERT INTO orders (client_id, service_id, brief, quantity, deadline, total_price, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [clientId, serviceId, orderBrief, orderQuantity, orderDeadline, totalPrice, 'PENDING'],
    );
    orderId = orderResult.insertId;
    await connection.execute(
      `INSERT INTO payments (order_id, amount, method, payment_status)
       VALUES (?, ?, ?, ?)`,
      [orderId, totalPrice, paymentMethod, 'PENDING'],
    );
    if (deliveryType) {
      await connection.execute(
        `INSERT INTO deliveries (order_id, courier_id, delivery_type, location, fee, status, scheduled_at)
         VALUES (?, NULL, ?, ST_GeomFromText(?, 0), ?, ?, ?)`,
        [orderId, deliveryType, delivery.pointWkt, deliveryFee, 'PENDING', deliverySchedule],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  const order = await findOrder(pool, orderId);
  response.status(201).json(order);
}

export async function updateOrderStatus(pool, request, response) {
  const orderId = parseId(request.params.id, 'order_id');
  const status = assertEnum(request.body?.status, ENUMS.orderStatus, 'status');
  const [result] = await pool.execute('UPDATE orders SET status = ? WHERE order_id = ?', [status, orderId]);
  if (!result.affectedRows) {
    const [rows] = await pool.execute('SELECT order_id FROM orders WHERE order_id = ?', [orderId]);
    if (!rows.length) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  }
  response.json({ updated: true, order_id: orderId, status });
}
