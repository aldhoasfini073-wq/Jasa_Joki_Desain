import { HttpError, parseId } from '../utils/http.js';

const clientNotifications = `SELECT notification_id, title, kind, status, created_at FROM (
  SELECT CONCAT('order-', orders.order_id, '-', orders.status) AS notification_id,
    services.service_name AS title, 'ORDER' AS kind,
    orders.status AS status, orders.created_at AS created_at
  FROM orders JOIN services ON services.service_id = orders.service_id
  WHERE orders.client_id = ?
  UNION ALL
  SELECT CONCAT('cancel-', orders.order_id, '-', orders.cancel_status),
    services.service_name, 'CANCELLATION', orders.cancel_status,
    COALESCE(orders.cancel_reviewed_at, orders.cancel_requested_at, orders.created_at)
  FROM orders JOIN services ON services.service_id = orders.service_id
  WHERE orders.client_id = ? AND orders.cancel_status IS NOT NULL
    AND orders.cancel_status <> 'NONE'
  UNION ALL
  SELECT CONCAT('payment-', payments.payment_id, '-', payments.payment_status),
    services.service_name, 'PAYMENT', payments.payment_status, payments.paid_at
  FROM payments
  JOIN orders ON orders.order_id = payments.order_id
  JOIN services ON services.service_id = orders.service_id
  WHERE orders.client_id = ? AND payments.payment_status = 'PAID'
  UNION ALL
  SELECT CONCAT('delivery-', deliveries.delivery_id, '-', deliveries.status),
    services.service_name, 'DELIVERY', deliveries.status, deliveries.scheduled_at
  FROM deliveries
  JOIN orders ON orders.order_id = deliveries.order_id
  JOIN services ON services.service_id = orders.service_id
  WHERE orders.client_id = ? AND deliveries.status IN ('ON_THE_WAY', 'DONE')
) AS client_notifications
ORDER BY created_at DESC, notification_id`;

const designerNotifications = `SELECT notification_id, title, kind, status, created_at FROM (
  SELECT CONCAT('order-', orders.order_id, '-', orders.status) AS notification_id,
    services.service_name AS title, 'ORDER' AS kind, orders.status,
    orders.created_at
  FROM orders JOIN services ON services.service_id = orders.service_id
  WHERE services.designer_id = ?
  UNION ALL
  SELECT CONCAT('revision-', revisions.revision_id, '-', revisions.status),
    services.service_name, 'REVISION', revisions.status, revisions.requested_at
  FROM revisions
  JOIN orders ON orders.order_id = revisions.order_id
  JOIN services ON services.service_id = orders.service_id
  WHERE services.designer_id = ?
  UNION ALL
  SELECT CONCAT('design-approved-', orders.order_id),
    services.service_name, 'DESIGN_APPROVED', 'APPROVED', orders.design_approved_at
  FROM orders
  JOIN services ON services.service_id = orders.service_id
  WHERE services.designer_id = ? AND orders.design_approved_at IS NOT NULL
  UNION ALL
  SELECT CONCAT('message-', messages.message_id), sender.full_name, 'MESSAGE', 'NEW',
    messages.created_at
  FROM client_messages AS messages
  JOIN users AS sender ON sender.user_id = messages.sender_id
  WHERE messages.recipient_id = ?
) AS designer_notifications
ORDER BY created_at DESC, notification_id`;

const courierNotifications = `SELECT notification_id, title, kind, status, created_at FROM (
  SELECT CONCAT('delivery-', deliveries.delivery_id, '-', deliveries.status) AS notification_id,
    CONCAT(services.service_name, ' · Pesanan #', orders.order_id) AS title,
    'DELIVERY' AS kind, deliveries.status,
    COALESCE(deliveries.scheduled_at, orders.created_at) AS created_at
  FROM deliveries
  JOIN orders ON orders.order_id = deliveries.order_id
  JOIN services ON services.service_id = orders.service_id
  WHERE deliveries.courier_id = ? OR (deliveries.courier_id IS NULL AND deliveries.status = 'PENDING')
  UNION ALL
  SELECT CONCAT('message-', messages.message_id), sender.full_name, 'MESSAGE', 'NEW',
    messages.created_at
  FROM client_messages AS messages
  JOIN users AS sender ON sender.user_id = messages.sender_id
  WHERE messages.recipient_id = ?
) AS courier_notifications
ORDER BY created_at DESC, notification_id`;

const adminNotifications = `SELECT notification_id, title, kind, status, created_at FROM (
  SELECT CONCAT('order-', orders.order_id, '-', orders.status) AS notification_id,
    services.service_name AS title, 'ORDER' AS kind, orders.status,
    orders.created_at
  FROM orders JOIN services ON services.service_id = orders.service_id
  WHERE orders.status IN ('PENDING', 'CANCEL_REQUESTED')
  UNION ALL
  SELECT CONCAT('cancel-', orders.order_id, '-', orders.cancel_status),
    services.service_name, 'CANCELLATION', orders.cancel_status,
    COALESCE(orders.cancel_requested_at, orders.created_at)
  FROM orders JOIN services ON services.service_id = orders.service_id
  WHERE orders.cancel_status = 'PENDING_APPROVAL'
  UNION ALL
  SELECT CONCAT('payment-', payments.payment_id, '-', payments.payment_status),
    services.service_name, 'PAYMENT', payments.payment_status, orders.created_at
  FROM payments
  JOIN orders ON orders.order_id = payments.order_id
  JOIN services ON services.service_id = orders.service_id
  WHERE payments.payment_status = 'PENDING'
  UNION ALL
  SELECT CONCAT('delivery-', deliveries.delivery_id, '-', deliveries.status),
    CONCAT(services.service_name, ' · Pesanan #', orders.order_id),
    'DELIVERY', deliveries.status, COALESCE(deliveries.scheduled_at, orders.created_at)
  FROM deliveries
  JOIN orders ON orders.order_id = deliveries.order_id
  JOIN services ON services.service_id = orders.service_id
  WHERE deliveries.status IN ('PENDING', 'ON_THE_WAY')
  UNION ALL
  SELECT CONCAT('message-', messages.message_id), sender.full_name, 'MESSAGE', 'NEW',
    messages.created_at
  FROM client_messages AS messages
  JOIN users AS sender ON sender.user_id = messages.sender_id
  WHERE messages.recipient_id = ?
) AS admin_notifications
ORDER BY created_at DESC, notification_id`;

export async function getClientNotifications(pool, request, response) {
  const userId = parseId(request.query.user_id ?? request.query.client_id, 'user_id');
  const [users] = await pool.execute(
    'SELECT user_id, role FROM users WHERE user_id = ?',
    [userId],
  );
  const user = users[0];
  if (!user) throw new HttpError(404, 'Pengguna tidak ditemukan.');

  const queries = {
    CLIENT: [clientNotifications, [userId, userId, userId, userId]],
    DESIGNER: [designerNotifications, [userId, userId, userId, userId]],
    COURIER: [courierNotifications, [userId, userId]],
    ADMIN: [adminNotifications, [userId]],
  };
  const query = queries[user.role];
  if (!query) throw new HttpError(400, 'Peran pengguna tidak mendukung notifikasi.');
  const [notifications] = await pool.execute(...query);
  response.json(notifications);
}
