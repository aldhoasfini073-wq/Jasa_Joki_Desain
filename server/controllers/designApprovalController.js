import { HttpError, parseId } from '../utils/http.js';

function isPrintOnly(brief) {
  return String(brief || '').includes('[MODE: PRINT_ONLY / DESAIN_CLIENT]');
}

function hasDesignOutput(brief) {
  return String(brief || '').includes('[FILE_HASIL_DESAIN: ')
    || String(brief || '').includes('[LINK_HASIL_DESAIN: ');
}

export async function approveDesign(pool, request, response) {
  const orderId = parseId(request.params.orderId, 'order_id');
  const clientId = parseId(request.body?.client_id, 'client_id');
  const connection = await pool.getConnection();
  let approvedStatus;
  try {
    await connection.beginTransaction();
    const [orders] = await connection.execute(
      `SELECT orders.order_id, orders.client_id, orders.brief, orders.status,
        orders.cancel_status, orders.design_approved_at,
        services.category, services.print_type
       FROM orders JOIN services ON services.service_id = orders.service_id
       WHERE orders.order_id = ? FOR UPDATE`,
      [orderId],
    );
    if (!orders.length) throw new HttpError(404, 'Pesanan tidak ditemukan.');
    const order = orders[0];
    if (Number(order.client_id) !== clientId) throw new HttpError(403, 'Pesanan ini bukan milik akun klien tersebut.');
    if (['CANCEL_REQUESTED', 'CANCELLED'].includes(order.status) || order.cancel_status === 'PENDING_APPROVAL') {
      throw new HttpError(409, 'Desain tidak dapat disetujui saat pembatalan sedang diproses.');
    }
    if (order.design_approved_at) throw new HttpError(409, 'Desain pesanan ini sudah disetujui.');
    if (isPrintOnly(order.brief)) throw new HttpError(409, 'Pesanan cetak saja tidak memiliki tahap persetujuan desain.');
    if (!hasDesignOutput(order.brief)) throw new HttpError(409, 'Designer belum mengirimkan hasil desain untuk ditinjau.');
    if (!['PENDING', 'PROCESS', 'REVISION'].includes(order.status)) {
      throw new HttpError(409, 'Status pesanan tidak mendukung persetujuan desain.');
    }

    const isPhysical = (order.print_type || (order.category === 'SABLON' ? 'SABLON' : 'NONE')) !== 'NONE';
    if (isPhysical) {
      const [deliveries] = await connection.execute(
        `SELECT delivery_id FROM deliveries
         WHERE order_id = ? AND delivery_type = 'ANTAR' LIMIT 1 FOR UPDATE`,
        [orderId],
      );
      if (!deliveries.length) throw new HttpError(409, 'Pengantaran belum disiapkan untuk pesanan cetak ini.');
      approvedStatus = 'PROCESS';
    } else {
      approvedStatus = 'DONE';
    }
    await connection.execute(
      `UPDATE orders SET design_approved_at = CURRENT_TIMESTAMP, status = ?
       WHERE order_id = ?`,
      [approvedStatus, orderId],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  response.json({
    order_id: orderId,
    design_approved: true,
    status: approvedStatus,
    next_action: approvedStatus === 'PROCESS' ? 'PRINT_AND_DELIVER' : 'PAYMENT',
  });
}

export async function markPrintReady(pool, request, response) {
  const orderId = parseId(request.params.orderId, 'order_id');
  const designerId = parseId(request.body?.designer_id, 'designer_id');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [orders] = await connection.execute(
      `SELECT orders.status, orders.cancel_status, orders.design_approved_at, orders.print_ready_at,
        services.designer_id, services.category, services.print_type
       FROM orders JOIN services ON services.service_id = orders.service_id
       WHERE orders.order_id = ? FOR UPDATE`,
      [orderId],
    );
    if (!orders.length) throw new HttpError(404, 'Pesanan tidak ditemukan.');
    const order = orders[0];
    if (Number(order.designer_id) !== designerId) throw new HttpError(403, 'Pesanan ini tidak ditugaskan kepada Designer tersebut.');
    if (['CANCEL_REQUESTED', 'CANCELLED'].includes(order.status) || order.cancel_status === 'PENDING_APPROVAL') {
      throw new HttpError(409, 'Produksi tidak dapat dilanjutkan saat pembatalan sedang diproses.');
    }
    const isPhysical = (order.print_type || (order.category === 'SABLON' ? 'SABLON' : 'NONE')) !== 'NONE';
    if (!isPhysical || !order.design_approved_at) {
      throw new HttpError(409, 'Cetak hanya dapat ditandai siap setelah desain fisik disetujui klien.');
    }
    if (order.print_ready_at) throw new HttpError(409, 'Pesanan ini sudah ditandai siap untuk dikirim.');
    const [deliveries] = await connection.execute(
      `SELECT delivery_id FROM deliveries
       WHERE order_id = ? AND delivery_type = 'ANTAR' LIMIT 1 FOR UPDATE`,
      [orderId],
    );
    if (!deliveries.length) throw new HttpError(409, 'Tugas pengantaran belum tersedia.');
    await connection.execute(
      `UPDATE orders SET status = 'DONE', print_ready_at = CURRENT_TIMESTAMP
       WHERE order_id = ?`,
      [orderId],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  response.json({ order_id: orderId, print_ready: true, status: 'DONE' });
}
