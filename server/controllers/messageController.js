import { HttpError, parseId } from '../utils/http.js';

const messageSelect = `SELECT messages.message_id, messages.client_id, messages.sender_id,
  messages.recipient_id, messages.order_id, messages.message_text, messages.created_at,
  sender.full_name AS sender_name, sender.role AS sender_role,
  recipient.full_name AS recipient_name, recipient.role AS recipient_role
  FROM client_messages AS messages
  JOIN users AS sender ON sender.user_id = messages.sender_id
  JOIN users AS recipient ON recipient.user_id = messages.recipient_id`;

async function findUsers(pool, ids) {
  const placeholders = ids.map(() => '?').join(', ');
  const [users] = await pool.execute(
    `SELECT user_id, role FROM users WHERE user_id IN (${placeholders})`,
    ids,
  );
  return new Map(users.map((user) => [Number(user.user_id), user]));
}

export async function getUserMessages(pool, request, response) {
  const userId = parseId(request.query.user_id ?? request.query.client_id, 'user_id');
  const users = await findUsers(pool, [userId]);
  if (!users.has(userId)) throw new HttpError(404, 'Pengguna tidak ditemukan.');
  const [messages] = await pool.execute(
    `${messageSelect}
     WHERE messages.sender_id = ? OR messages.recipient_id = ?
     ORDER BY messages.created_at, messages.message_id`,
    [userId, userId],
  );
  response.json(messages);
}

export const getClientMessages = getUserMessages;

async function findOrder(pool, orderId) {
  const [orders] = await pool.execute(
    `SELECT orders.order_id, orders.client_id, services.designer_id
     FROM orders JOIN services ON services.service_id = orders.service_id
     WHERE orders.order_id = ?`,
    [orderId],
  );
  return orders[0] || null;
}

async function courierAssignedToOrder(pool, courierId, orderId) {
  const [deliveries] = await pool.execute(
    `SELECT delivery_id FROM deliveries
     WHERE order_id = ? AND courier_id = ?`,
    [orderId, courierId],
  );
  return deliveries.length > 0;
}

function isPair(roles, first, second) {
  return roles.includes(first) && roles.includes(second);
}

export async function createClientMessage(pool, request, response) {
  const senderId = parseId(request.body?.sender_id, 'sender_id');
  const recipientId = parseId(request.body?.recipient_id, 'recipient_id');
  const orderId = request.body?.order_id == null || request.body.order_id === ''
    ? null
    : parseId(request.body.order_id, 'order_id');
  const messageText = request.body?.message_text;
  if (typeof messageText !== 'string' || !messageText.trim()) {
    throw new HttpError(400, 'Pesan tidak boleh kosong.');
  }
  if (messageText.trim().length > 2000) throw new HttpError(400, 'Pesan maksimal 2.000 karakter.');

  const users = await findUsers(pool, [...new Set([senderId, recipientId])]);
  const sender = users.get(senderId);
  const recipient = users.get(recipientId);
  if (!sender || !recipient) throw new HttpError(404, 'Pengirim atau penerima tidak ditemukan.');
  if (senderId === recipientId) throw new HttpError(400, 'Pesan tidak dapat dikirim ke akun sendiri.');

  const roles = [sender.role, recipient.role];
  const hasAdmin = roles.includes('ADMIN');
  const clientDesignerPair = isPair(roles, 'CLIENT', 'DESIGNER');
  const clientCourierPair = isPair(roles, 'CLIENT', 'COURIER');
  const adminStaffPair = hasAdmin && roles.some((role) => ['DESIGNER', 'COURIER'].includes(role));
  if (!hasAdmin && !clientDesignerPair && !clientCourierPair && !adminStaffPair) {
    throw new HttpError(403, 'Percakapan antar peran ini tidak diizinkan.');
  }

  const order = orderId === null ? null : await findOrder(pool, orderId);
  if (orderId !== null && !order) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  if (order) {
    const clientId = Number(order.client_id);
    if (roles.includes('CLIENT') && Number(sender.role === 'CLIENT' ? senderId : recipientId) !== clientId) {
      throw new HttpError(403, 'Pesanan tidak terkait dengan klien dalam percakapan.');
    }
    if (roles.includes('DESIGNER')) {
      const designerId = Number(sender.role === 'DESIGNER' ? senderId : recipientId);
      if (Number(order.designer_id) !== designerId) {
        throw new HttpError(403, 'Desainer tersebut tidak menangani pesanan ini.');
      }
    }
    if (roles.includes('COURIER')) {
      const courierId = Number(sender.role === 'COURIER' ? senderId : recipientId);
      if (!await courierAssignedToOrder(pool, courierId, orderId)) {
        throw new HttpError(403, 'Kurir tersebut tidak ditugaskan pada pengiriman ini.');
      }
    }
  }

  if (clientCourierPair && !order) {
    throw new HttpError(400, 'Pesan antara klien dan kurir harus terkait dengan pesanan.');
  }
  if (clientDesignerPair && !order && sender.role !== 'CLIENT') {
    throw new HttpError(400, 'Pesan desainer kepada klien harus terkait dengan pesanan.');
  }

  const participantClientId = roles.includes('CLIENT')
    ? Number(sender.role === 'CLIENT' ? senderId : recipientId)
    : null;
  const messageClientId = order ? Number(order.client_id) : participantClientId;
  const requestedClientId = request.body?.client_id == null || request.body.client_id === ''
    ? null
    : parseId(request.body.client_id, 'client_id');
  if (requestedClientId !== null && messageClientId !== requestedClientId) {
    throw new HttpError(403, 'Pesan tidak terkait dengan klien yang dipilih.');
  }

  const [result] = await pool.execute(
    `INSERT INTO client_messages (client_id, sender_id, recipient_id, order_id, message_text)
     VALUES (?, ?, ?, ?, ?)`,
    [messageClientId, senderId, recipientId, orderId, messageText.trim()],
  );
  const [messages] = await pool.execute(
    `${messageSelect} WHERE messages.message_id = ?`,
    [result.insertId],
  );
  response.status(201).json(messages[0]);
}
