import { HttpError, parseId } from '../utils/http.js';

const activeStatuses = ['PENDING', 'PROCESS', 'REVISION'];

function validateCancelReason(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, 'Alasan pembatalan wajib diisi.');
  }
  if (value.trim().length > 2000) {
    throw new HttpError(400, 'Alasan pembatalan maksimal 2.000 karakter.');
  }
  return value.trim();
}

function validateAdminNote(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > 2000) {
    throw new HttpError(400, 'Catatan Admin maksimal 2.000 karakter.');
  }
  return value.trim() || null;
}

async function findOrderForUpdate(connection, orderId) {
  const [orders] = await connection.execute(
    `SELECT order_id, client_id, status, cancel_status, cancel_previous_status
     FROM orders WHERE order_id = ? FOR UPDATE`,
    [orderId],
  );
  if (!orders.length) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  return orders[0];
}

async function requireRole(connection, userId, role) {
  const [users] = await connection.execute('SELECT user_id FROM users WHERE user_id = ? AND role = ?', [userId, role]);
  if (!users.length) throw new HttpError(403, `Akun ini tidak terdaftar sebagai ${role === 'CLIENT' ? 'klien' : 'Admin'}.`);
}

export async function requestCancellation(pool, request, response) {
  const orderId = parseId(request.params.orderId, 'order_id');
  const clientId = parseId(request.body?.client_id, 'client_id');
  const reason = validateCancelReason(request.body?.cancel_reason);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const order = await findOrderForUpdate(connection, orderId);
    if (Number(order.client_id) !== clientId) throw new HttpError(403, 'Pesanan ini bukan milik akun klien tersebut.');
    await requireRole(connection, clientId, 'CLIENT');
    if (!activeStatuses.includes(order.status)) {
      throw new HttpError(409, 'Pembatalan hanya dapat diajukan untuk pesanan yang belum selesai atau dibatalkan.');
    }
    if (order.cancel_status === 'PENDING_APPROVAL') {
      throw new HttpError(409, 'Pengajuan pembatalan pesanan ini sedang menunggu persetujuan Admin.');
    }
    await connection.execute(
      `UPDATE orders SET status = 'CANCEL_REQUESTED', cancel_reason = ?,
        cancel_status = 'PENDING_APPROVAL', cancel_admin_note = NULL,
        cancel_requested_at = CURRENT_TIMESTAMP, cancel_reviewed_at = NULL,
        cancel_previous_status = ? WHERE order_id = ?`,
      [reason, order.status, orderId],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  response.json({ updated: true, order_id: orderId, status: 'CANCEL_REQUESTED', cancel_status: 'PENDING_APPROVAL' });
}

export async function reviewCancellation(pool, request, response) {
  const orderId = parseId(request.params.orderId, 'order_id');
  const adminId = parseId(request.body?.admin_id, 'admin_id');
  const action = request.body?.action;
  if (!['APPROVE', 'REJECT'].includes(action)) throw new HttpError(400, 'Keputusan harus APPROVE atau REJECT.');
  const adminNote = validateAdminNote(request.body?.cancel_admin_note);
  const connection = await pool.getConnection();
  let refundRequired = false;
  try {
    await connection.beginTransaction();
    await requireRole(connection, adminId, 'ADMIN');
    const order = await findOrderForUpdate(connection, orderId);
    if (order.cancel_status !== 'PENDING_APPROVAL' || order.status !== 'CANCEL_REQUESTED') {
      throw new HttpError(409, 'Tidak ada pengajuan pembatalan yang menunggu keputusan untuk pesanan ini.');
    }
    if (action === 'APPROVE') {
      const [paidPayments] = await connection.execute(
        'SELECT payment_id FROM payments WHERE order_id = ? AND payment_status = ? LIMIT 1',
        [orderId, 'PAID'],
      );
      refundRequired = paidPayments.length > 0;
      await connection.execute(
        `UPDATE orders SET status = 'CANCELLED', cancel_status = 'APPROVED',
          cancel_admin_note = ?, cancel_reviewed_at = CURRENT_TIMESTAMP,
          cancel_previous_status = NULL WHERE order_id = ?`,
        [adminNote, orderId],
      );
      await connection.execute(
        `UPDATE deliveries SET status = 'CANCELLED'
         WHERE order_id = ? AND status IN ('PENDING', 'ON_THE_WAY')`,
        [orderId],
      );
      await connection.execute(
        `UPDATE payments SET payment_status = 'FAILED', paid_at = NULL
         WHERE order_id = ? AND payment_status = 'PENDING'`,
        [orderId],
      );
    } else {
      const restoredStatus = activeStatuses.includes(order.cancel_previous_status)
        ? order.cancel_previous_status
        : 'PENDING';
      await connection.execute(
        `UPDATE orders SET status = ?, cancel_status = 'REJECTED',
          cancel_admin_note = ?, cancel_reviewed_at = CURRENT_TIMESTAMP,
          cancel_previous_status = NULL WHERE order_id = ?`,
        [restoredStatus, adminNote, orderId],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  response.json({
    updated: true,
    order_id: orderId,
    action,
    status: action === 'APPROVE' ? 'CANCELLED' : 'REJECTED',
    refund_required: refundRequired,
  });
}
