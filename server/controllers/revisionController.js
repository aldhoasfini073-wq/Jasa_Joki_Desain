import { assertEnum, ENUMS } from '../utils/enums.js';
import { HttpError, parseId } from '../utils/http.js';

export async function getOrderRevisions(pool, request, response) {
  const orderId = parseId(request.params.orderId, 'order_id');
  const [orders] = await pool.execute('SELECT order_id FROM orders WHERE order_id = ?', [orderId]);
  if (!orders.length) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  const [revisions] = await pool.execute(
    `SELECT revision_id, order_id, revision_note, requested_at, status
     FROM revisions WHERE order_id = ? ORDER BY requested_at DESC, revision_id DESC`,
    [orderId],
  );
  response.json(revisions);
}

export async function createRevision(pool, request, response) {
  const orderId = parseId(request.params.orderId, 'order_id');
  const clientId = parseId(request.body?.client_id, 'client_id');
  const note = request.body?.revision_note;
  if (typeof note !== 'string' || !note.trim()) throw new HttpError(400, 'Catatan revisi wajib diisi.');
  const connection = await pool.getConnection();
  let revisionId;
  try {
    await connection.beginTransaction();
    const [orders] = await connection.execute(
      'SELECT order_id, client_id, brief, status, design_approved_at FROM orders WHERE order_id = ? FOR UPDATE',
      [orderId],
    );
    if (!orders.length) throw new HttpError(404, 'Pesanan tidak ditemukan.');
    if (Number(orders[0].client_id) !== clientId) throw new HttpError(403, 'Pesanan ini bukan milik akun klien tersebut.');
    if (['CANCEL_REQUESTED', 'CANCELLED', 'DONE'].includes(orders[0].status)) {
      throw new HttpError(409, 'Revisi tidak dapat ditambahkan ke pesanan yang sudah selesai atau sedang dibatalkan.');
    }
    if (orders[0].design_approved_at) throw new HttpError(409, 'Desain yang sudah disetujui tidak dapat diajukan revisi.');
    if (!String(orders[0].brief || '').includes('[FILE_HASIL_DESAIN: ')
      && !String(orders[0].brief || '').includes('[LINK_HASIL_DESAIN: ')) {
      throw new HttpError(409, 'Revisi dapat diajukan setelah Designer mengirimkan hasil desain.');
    }
    const [result] = await connection.execute(
      'INSERT INTO revisions (order_id, revision_note, status) VALUES (?, ?, ?)',
      [orderId, note.trim(), 'OPEN'],
    );
    revisionId = result.insertId;
    await connection.execute(
      `UPDATE orders SET status = 'REVISION' WHERE order_id = ? AND status <> 'REVISION'`,
      [orderId],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  const [rows] = await pool.execute(
    'SELECT revision_id, order_id, revision_note, requested_at, status FROM revisions WHERE revision_id = ?',
    [revisionId],
  );
  response.status(201).json(rows[0]);
}

export async function updateRevision(pool, request, response) {
  const revisionId = parseId(request.params.revisionId, 'revision_id');
  const status = assertEnum(request.body?.status, ENUMS.revisionStatus, 'status');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [revisions] = await connection.execute(
      `SELECT revisions.order_id, orders.status AS order_status
       FROM revisions JOIN orders ON orders.order_id = revisions.order_id
       WHERE revisions.revision_id = ? FOR UPDATE`,
      [revisionId],
    );
    if (!revisions.length) throw new HttpError(404, 'Catatan revisi tidak ditemukan.');
    if (['CANCEL_REQUESTED', 'CANCELLED', 'DONE'].includes(revisions[0].order_status)) {
      throw new HttpError(409, 'Revisi tidak dapat diubah karena pesanan sudah selesai atau sedang dibatalkan.');
    }
    const orderId = revisions[0].order_id;
    await connection.execute('UPDATE revisions SET status = ? WHERE revision_id = ?', [status, revisionId]);
    if (status === 'DONE') {
      const [openRevisions] = await connection.execute(
        'SELECT revision_id FROM revisions WHERE order_id = ? AND status = ? LIMIT 1',
        [orderId, 'OPEN'],
      );
      if (!openRevisions.length) {
        await connection.execute(
          `UPDATE orders SET status = 'PROCESS' WHERE order_id = ? AND status = 'REVISION'`,
          [orderId],
        );
      }
    } else {
      await connection.execute(
        `UPDATE orders SET status = 'REVISION' WHERE order_id = ? AND status IN ('PENDING', 'PROCESS')`,
        [orderId],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  const [rows] = await pool.execute(
    'SELECT revision_id, order_id, revision_note, requested_at, status FROM revisions WHERE revision_id = ?',
    [revisionId],
  );
  response.json(rows[0]);
}
