import { assertEnum, ENUMS } from '../utils/enums.js';
import { calculateDeliveryQuote } from '../utils/geo.js';
import {
  HttpError,
  parseDate,
  parseDateTime,
  parseId,
} from '../utils/http.js';
import { decodeGeometry, pointToWkt } from '../utils/geometry.js';
import { calculatePrintOrder, createPrintBrief, parsePrintPricing } from '../utils/printPricing.js';
import { removeClientDesign, saveClientDesign } from '../utils/clientDesignFiles.js';
import { removeDesignReference, saveDesignReference } from '../utils/designReferenceFiles.js';
import { removeFinalDesign, saveFinalDesign } from '../utils/finalDesignFiles.js';

const orderSelect = `SELECT orders.order_id, orders.client_id, orders.service_id, orders.brief,
  orders.quantity, orders.deadline, orders.total_price, orders.status, orders.created_at,
  orders.design_approved_at, orders.print_ready_at,
  orders.cancel_reason, orders.cancel_status, orders.cancel_admin_note,
  orders.cancel_requested_at, orders.cancel_reviewed_at,
  services.studio_id, services.designer_id, services.service_name, services.category,
  services.base_price, services.estimated_days, services.print_type, services.print_pricing,
  studios.studio_name,
  ST_AsGeoJSON(studios.location) AS studio_location_geojson,
  ST_AsGeoJSON(studios.service_area) AS studio_service_area_geojson,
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
    studio_location_geojson, studio_service_area_geojson,
    print_type, print_pricing,
    payment_payment_id, payment_amount, payment_method, payment_status, payment_paid_at,
    delivery_delivery_id, delivery_courier_id, delivery_type, delivery_location_geojson,
    delivery_fee, delivery_status, delivery_scheduled_at,
    ...order
  } = row;
  const deliveryLocation = delivery_delivery_id === null ? null : decodeGeometry(delivery_location_geojson);
  const studioLocation = decodeGeometry(studio_location_geojson);
  const serviceArea = decodeGeometry(studio_service_area_geojson);
  const deliveryQuote = deliveryLocation && studioLocation
    ? calculateDeliveryQuote(studioLocation, deliveryLocation, serviceArea)
    : null;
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
      location: deliveryLocation,
      ...(deliveryQuote || {}),
      fee: delivery_fee,
      status: delivery_status,
      scheduled_at: delivery_scheduled_at,
    },
  };
}

function validateIndonesianPhone(value) {
  const phone = String(value || '').trim().replace(/[\s()-]/g, '');
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15 || !/^(?:08\d{8,13}|\+628\d{7,12})$/.test(phone)) {
    throw new HttpError(400, 'Nomor HP harus berformat Indonesia, diawali 08 atau +62, dan berisi 10–15 digit.');
  }
  return phone;
}

function createDeliveryAddressLine(deliveryType, address, phoneNumber) {
  if (address === undefined || address === null) return null;
  if (!address || typeof address !== 'object' || Array.isArray(address)) {
    throw new HttpError(400, 'Detail alamat pengiriman tidak valid.');
  }
  const fields = ['detail', 'district', 'city', 'province', 'postal_code'];
  const normalized = Object.fromEntries(fields.map((field) => [
    field,
    typeof address[field] === 'string' ? address[field].trim() : '',
  ]));
  if (fields.some((field) => !normalized[field])) {
    throw new HttpError(400, 'Detail alamat, kecamatan, kota, provinsi, dan kode pos wajib diisi.');
  }
  if (normalized.detail.length > 255 || !/^\d{5}$/.test(normalized.postal_code)) {
    throw new HttpError(400, 'Detail alamat maksimal 255 karakter dan kode pos harus 5 digit.');
  }
  if (!phoneNumber) throw new HttpError(400, 'Nomor HP klien wajib diisi untuk antar-jemput.');
  const label = deliveryType === 'ANTAR' ? 'Antar' : 'Jemput';
  return `[Alamat ${label}: ${normalized.detail}, Kec. ${normalized.district}, ${normalized.city}, ${normalized.province} ${normalized.postal_code} | HP: ${phoneNumber}]`;
}

function parseMultipartObject(value, fieldName) {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    throw new HttpError(400, `${fieldName} tidak valid.`);
  }
}

function validateDesignLink(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f]/.test(value)) {
    throw new HttpError(400, 'Tautan file desain tidak valid.');
  }
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new HttpError(400, 'Tautan file desain harus berupa URL lengkap.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new HttpError(400, 'Tautan file desain harus menggunakan HTTP atau HTTPS.');
  }
  return url.href;
}

function validateReferenceLink(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f]/.test(value)) {
    throw new HttpError(400, 'Tautan referensi desain tidak valid.');
  }
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new HttpError(400, 'Tautan referensi harus berupa URL lengkap.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new HttpError(400, 'Tautan referensi harus menggunakan HTTP atau HTTPS.');
  }
  return url.href;
}

function validateReferenceContext(value) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || value.trim().length > 2000) {
    throw new HttpError(400, 'Catatan konteks referensi maksimal 2.000 karakter.');
  }
  return value.trim();
}

function createDesignReferencesBlock(files, link, context) {
  if (!files.length && !link && !context) return '';
  const lines = ['[REFERENSI_DESAIN_CLIENT]'];
  for (const file of files) {
    lines.push(`FILE: ${file.url} | ${encodeURIComponent(file.originalName)}`);
  }
  if (link) lines.push(`LINK: ${encodeURIComponent(link)}`);
  if (context) lines.push(`CATATAN: ${encodeURIComponent(context)}`);
  lines.push('[/REFERENSI_DESAIN_CLIENT]');
  return lines.join('\n');
}

function getTaggedValue(brief, name) {
  const prefix = `[${name}: `;
  const line = String(brief || '').split('\n').find((item) => item.startsWith(prefix));
  return line ? line.slice(prefix.length, line.lastIndexOf(']')) : '';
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
    ) AND orders.brief NOT LIKE ?`);
    values.push(parseId(request.query.designer_id, 'designer_id'));
    values.push('%[MODE: PRINT_ONLY / DESAIN_CLIENT]%');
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
  const body = request.body || {};
  const designFile = request.files?.design_file?.[0] || request.file || null;
  const referenceFiles = request.files?.reference_files || [];
  const {
    client_id, service_id, brief, quantity, deadline, method,
  } = body;
  const delivery = parseMultipartObject(body.delivery, 'Data antar-jemput');
  const printSpec = parseMultipartObject(body.print_spec, 'Spesifikasi cetak');
  const designLink = validateDesignLink(body.design_link);
  const referenceLink = validateReferenceLink(body.reference_link);
  const referenceContext = validateReferenceContext(body.reference_context);
  const clientId = parseId(client_id, 'client_id');
  const serviceId = parseId(service_id, 'service_id');
  if (typeof brief !== 'string' || !brief.trim()) throw new HttpError(400, 'Brief pesanan wajib diisi.');
  const orderQuantity = Number(quantity);
  if (!Number.isSafeInteger(orderQuantity) || orderQuantity < 1 || orderQuantity > 500) {
    throw new HttpError(400, 'Jumlah harus antara 1 dan 500.');
  }
  const orderDeadline = parseDate(deadline);
  const paymentMethod = assertEnum(method, ENUMS.paymentMethod, 'method');
  const [clients] = await pool.execute('SELECT user_id, phone_number FROM users WHERE user_id = ? AND role = ?', [clientId, 'CLIENT']);
  if (!clients.length) throw new HttpError(403, 'Akun ini tidak terdaftar sebagai klien.');
  const [services] = await pool.execute(
    `SELECT services.service_id, services.base_price, services.min_quantity, services.is_active,
      services.category, services.print_type, services.print_pricing,
      ST_AsGeoJSON(studios.location) AS studio_location_geojson,
      ST_AsGeoJSON(studios.service_area) AS studio_service_area_geojson
     FROM services JOIN studios ON studios.studio_id = services.studio_id
     WHERE services.service_id = ?`,
    [serviceId],
  );
  if (!services.length) throw new HttpError(404, 'Layanan tidak ditemukan.');
  if (Number(services[0].is_active) !== 1) throw new HttpError(409, 'Layanan ini sedang tidak tersedia.');
  if (orderQuantity < Number(services[0].min_quantity)) {
    throw new HttpError(400, `Jumlah minimal untuk layanan ini adalah ${services[0].min_quantity}.`);
  }

  const savedPrintType = services[0].print_type || 'NONE';
  const printType = savedPrintType === 'NONE' && services[0].category === 'SABLON'
    ? 'SABLON'
    : savedPrintType;
  const printMode = printType === 'NONE'
    ? 'DESIGN_PRINT'
    : assertEnum(body.print_mode || 'DESIGN_PRINT', ['DESIGN_PRINT', 'PRINT_ONLY'], 'print_mode');
  if (paymentMethod === 'COD' && printType === 'NONE') {
    throw new HttpError(400, 'COD hanya tersedia untuk layanan cetak atau sablon.');
  }
  if (printType !== 'NONE' && printMode === 'DESIGN_PRINT' && !delivery) {
    throw new HttpError(400, 'Layanan desain dan cetak wajib memilih pengantaran agar dapat diteruskan ke kurir.');
  }
  if (printType === 'NONE' && (body.print_mode === 'PRINT_ONLY' || designFile || designLink)) {
    throw new HttpError(400, 'Mode cetak saja hanya tersedia untuk layanan cetak atau sablon.');
  }
  if (printMode === 'PRINT_ONLY' && !designFile && !designLink) {
    throw new HttpError(400, 'Unggah file desain siap cetak atau masukkan tautan file sebelum membuat pesanan.');
  }
  if (printMode === 'PRINT_ONLY' && (referenceFiles.length || referenceLink || referenceContext)) {
    throw new HttpError(400, 'Referensi desain hanya dapat dilampirkan pada pesanan yang menggunakan jasa desain.');
  }
  if (printMode === 'DESIGN_PRINT' && (designFile || designLink)) {
    throw new HttpError(400, 'File desain klien hanya dapat dikirim pada mode Cetak Saja.');
  }
  const printQuote = printType === 'NONE'
    ? null
    : calculatePrintOrder({
      printType,
      pricing: printType === 'SABLON' && !services[0].print_pricing
        ? { print_only_unit_price: 45000 }
        : services[0].print_pricing,
      spec: printSpec,
      quantity: orderQuantity,
      basePrice: Number(services[0].base_price),
      printMode,
    });
  let orderBrief = printQuote ? createPrintBrief(brief, printQuote, printMode) : brief.trim();

  let deliveryFee = 0;
  let deliveryLocation = null;
  let deliverySchedule = null;
  let deliveryType = null;
  let deliveryPhone = null;
  let deliveryAddressLine = null;
  if (delivery !== null && delivery !== undefined) {
    deliveryType = assertEnum(delivery.delivery_type, ENUMS.deliveryType, 'delivery_type');
    if (deliveryType !== 'ANTAR') {
      throw new HttpError(400, 'Kurir hanya tersedia untuk mengantar hasil cetakan ke klien.');
    }
    if (printType === 'NONE') {
      throw new HttpError(400, 'Layanan desain digital dikirim secara online dan tidak menggunakan kurir.');
    }
    deliveryLocation = delivery.location;
    const deliveryWkt = pointToWkt(deliveryLocation, 'antar-jemput');
    deliverySchedule = parseDateTime(delivery.scheduled_at);
    if (delivery.phone_number !== undefined && delivery.phone_number !== null && delivery.phone_number !== '') {
      deliveryPhone = validateIndonesianPhone(delivery.phone_number);
    }
    if (delivery.address !== undefined) {
      deliveryPhone = deliveryPhone || validateIndonesianPhone(clients[0].phone_number);
      deliveryAddressLine = createDeliveryAddressLine(deliveryType, delivery.address, deliveryPhone);
      orderBrief = `${orderBrief}\n${deliveryAddressLine}`;
    }
    const studioLocation = decodeGeometry(services[0].studio_location_geojson);
    if (!studioLocation) throw new HttpError(400, 'Lokasi studio belum tersedia untuk menghitung ongkos.');
    const serviceArea = decodeGeometry(services[0].studio_service_area_geojson);
    deliveryFee = calculateDeliveryQuote(studioLocation, deliveryLocation, serviceArea).fee;
    deliveryLocation = { lat: Number(deliveryLocation.lat), lng: Number(deliveryLocation.lng) };
    delivery.pointWkt = deliveryWkt;
  }

  const totalPrice = (printQuote
    ? printQuote.total
    : Number(services[0].base_price) * orderQuantity) + deliveryFee;
  let clientDesignUrl = null;
  const savedReferenceFiles = [];
  let connection = null;
  let orderId;
  try {
    if (printMode === 'PRINT_ONLY' && designFile) {
      clientDesignUrl = await saveClientDesign(designFile);
      orderBrief = createPrintBrief(brief, printQuote, printMode, { fileUrl: clientDesignUrl, link: designLink });
    } else if (printMode === 'PRINT_ONLY') {
      orderBrief = createPrintBrief(brief, printQuote, printMode, { link: designLink });
    }
    for (const file of referenceFiles) {
      savedReferenceFiles.push(await saveDesignReference(file));
    }
    const referenceBlock = createDesignReferencesBlock(savedReferenceFiles, referenceLink, referenceContext);
    if (referenceBlock) orderBrief = `${orderBrief}\n\n${referenceBlock}`;
    connection = await pool.getConnection();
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
      if (deliveryPhone) {
         await connection.execute(
           'UPDATE users SET phone_number = ?, location = ST_GeomFromText(?, 0) WHERE user_id = ? AND role = ?',
           [deliveryPhone, delivery.pointWkt, clientId, 'CLIENT'],
         );
      } else {
         await connection.execute(
           'UPDATE users SET location = ST_GeomFromText(?, 0) WHERE user_id = ? AND role = ?',
           [delivery.pointWkt, clientId, 'CLIENT'],
         );
      }
    }
    await connection.commit();
  } catch (error) {
    if (connection) await connection.rollback();
    if (clientDesignUrl) {
      try {
        await removeClientDesign(clientDesignUrl);
      } catch (cleanupError) {
        console.error('Gagal membersihkan file desain setelah pesanan gagal:', cleanupError);
      }
    }
    for (const file of savedReferenceFiles) {
      try {
        await removeDesignReference(file.url);
      } catch (cleanupError) {
        console.error('Gagal membersihkan file referensi setelah pesanan gagal:', cleanupError);
      }
    }
    throw error;
  } finally {
    connection?.release();
  }

  const order = await findOrder(pool, orderId);
  response.status(201).json(order);
}

export async function updateOrderStatus(pool, request, response) {
  const orderId = parseId(request.params.id, 'order_id');
  const status = assertEnum(request.body?.status, ['PENDING', 'PROCESS', 'REVISION', 'DONE'], 'status');
  const actorId = parseId(request.body?.actor_id, 'actor_id');
  const [orders] = await pool.execute(
    `SELECT orders.status, orders.cancel_status, services.designer_id
     FROM orders JOIN services ON services.service_id = orders.service_id
     WHERE orders.order_id = ?`,
    [orderId],
  );
  if (!orders.length) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  const [actors] = await pool.execute('SELECT user_id, role FROM users WHERE user_id = ?', [actorId]);
  const actor = actors[0];
  if (!actor || (actor.role !== 'ADMIN'
    && !(actor.role === 'DESIGNER' && Number(orders[0].designer_id) === actorId))) {
    throw new HttpError(403, 'Hanya Admin atau Designer yang ditugaskan dapat memperbarui status pesanan.');
  }
  if (status === 'DONE' && actor.role === 'DESIGNER') {
    throw new HttpError(409, 'Status DONE diberikan setelah klien menyetujui desain atau pesanan ditandai siap kirim.');
  }
  const [result] = await pool.execute(
    `UPDATE orders SET status = ? WHERE order_id = ?
     AND status NOT IN ('CANCEL_REQUESTED', 'CANCELLED')
     AND cancel_status <> 'PENDING_APPROVAL'`,
    [status, orderId],
  );
  if (!result.affectedRows) {
    const [rows] = await pool.execute('SELECT order_id, status FROM orders WHERE order_id = ?', [orderId]);
    if (!rows.length) throw new HttpError(404, 'Pesanan tidak ditemukan.');
    throw new HttpError(409, 'Status pesanan tidak dapat diubah saat pembatalan menunggu keputusan atau pesanan sudah dibatalkan.');
  }
  response.json({ updated: true, order_id: orderId, status });
}

export async function saveOrderDeliverable(pool, request, response) {
  const orderId = parseId(request.params.id, 'order_id');
  const actorId = parseId(request.body?.actor_id, 'actor_id');
  const [orders] = await pool.execute(
    `SELECT orders.order_id, orders.brief, orders.status, orders.cancel_status,
      orders.design_approved_at, services.designer_id, services.category, services.print_type
     FROM orders JOIN services ON services.service_id = orders.service_id
     WHERE orders.order_id = ?`,
    [orderId],
  );
  if (!orders.length) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  const order = orders[0];
  if (['CANCEL_REQUESTED', 'CANCELLED'].includes(order.status)
    || order.cancel_status === 'PENDING_APPROVAL') {
    throw new HttpError(409, 'Hasil desain tidak dapat diperbarui saat pembatalan sedang diproses atau pesanan sudah dibatalkan.');
  }
  const [actors] = await pool.execute('SELECT user_id, role FROM users WHERE user_id = ?', [actorId]);
  const actor = actors[0];
  if (!actor || (actor.role !== 'ADMIN'
    && !(actor.role === 'DESIGNER' && Number(order.designer_id) === actorId))) {
    throw new HttpError(403, 'Hanya Admin atau desainer yang ditugaskan yang dapat mengirim file hasil desain.');
  }
  if (order.brief.includes('[MODE: PRINT_ONLY / DESAIN_CLIENT]')) {
    throw new HttpError(409, 'Pesanan cetak saja tidak menerima hasil desain dari Designer.');
  }
  if (order.design_approved_at) {
    throw new HttpError(409, 'Hasil desain tidak dapat diubah setelah disetujui klien.');
  }

  const previousFileUrl = getTaggedValue(order.brief, 'FILE_HASIL_DESAIN');
  const previousLink = getTaggedValue(order.brief, 'LINK_HASIL_DESAIN');
  const linkProvided = Object.hasOwn(request.body || {}, 'link');
  const nextLink = linkProvided && request.body.link
    ? validateDesignLink(request.body.link)
    : previousLink ? decodeURIComponent(previousLink) : '';
  let uploadedFileUrl = null;
  try {
    uploadedFileUrl = await saveFinalDesign(request.file);
    const fileUrl = uploadedFileUrl || previousFileUrl;
    if (!fileUrl && !nextLink) {
      throw new HttpError(400, 'Unggah file hasil desain atau masukkan tautan Google Drive sebelum menyimpan.');
    }
    const retainedLines = String(order.brief || '').split('\n').filter((line) => (
      !line.startsWith('[FILE_HASIL_DESAIN: ')
      && !line.startsWith('[LINK_HASIL_DESAIN: ')
    ));
    if (fileUrl) retainedLines.push(`[FILE_HASIL_DESAIN: ${fileUrl}]`);
    if (nextLink) retainedLines.push(`[LINK_HASIL_DESAIN: ${encodeURIComponent(nextLink)}]`);
    const updatedBrief = retainedLines.join('\n');
    const [result] = await pool.execute(
      `UPDATE orders SET brief = ?, status = IF(status = 'PENDING', 'PROCESS', status)
       WHERE order_id = ?
       AND status NOT IN ('CANCEL_REQUESTED', 'CANCELLED')
       AND cancel_status <> 'PENDING_APPROVAL'`,
      [updatedBrief, orderId],
    );
    if (!result.affectedRows) {
      throw new HttpError(409, 'Hasil desain tidak dapat diperbarui karena pembatalan sedang diproses atau pesanan sudah dibatalkan.');
    }
  } catch (error) {
    if (uploadedFileUrl) {
      try {
        await removeFinalDesign(uploadedFileUrl);
      } catch (cleanupError) {
        console.error('Gagal membersihkan file hasil desain setelah penyimpanan gagal:', cleanupError);
      }
    }
    throw error;
  }
  if (uploadedFileUrl && previousFileUrl && previousFileUrl !== uploadedFileUrl) {
    await removeFinalDesign(previousFileUrl);
  }
  response.json({ updated: true, order_id: orderId });
}
