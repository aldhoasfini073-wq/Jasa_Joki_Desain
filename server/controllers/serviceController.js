import { assertEnum, ENUMS } from '../utils/enums.js';
import { HttpError, parseId, parsePositiveNumber } from '../utils/http.js';
import { removeServiceImage, saveServiceImage } from '../utils/serviceImages.js';
import { parsePrintPricing, parsePrintType } from '../utils/printPricing.js';

const serviceSelect = `SELECT services.service_id, services.studio_id, services.designer_id,
  services.service_name, services.category, services.base_price, services.estimated_days,
  services.description, services.image_url, services.is_active, services.min_quantity,
  services.print_type, services.print_pricing,
  studios.studio_name, designers.full_name AS designer_name
 FROM services
 JOIN studios ON studios.studio_id = services.studio_id
 JOIN users AS designers ON designers.user_id = services.designer_id`;

function mapService(row) {
  return {
    ...row,
    print_type: row.print_type || 'NONE',
    print_pricing: parsePrintPricing(row.print_pricing, row.print_type || 'NONE'),
  };
}

function validateImageUrl(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new HttpError(400, 'image_url tidak valid.');
  const imageUrl = value.trim();
  if (!imageUrl) return null;
  if (imageUrl.length > 255 || /[\u0000-\u001f]/.test(imageUrl)) {
    throw new HttpError(400, 'image_url maksimal 255 karakter.');
  }
  if (imageUrl.startsWith('/')) {
    if (imageUrl.startsWith('//') || imageUrl.includes('\\')
      || imageUrl.split('/').includes('..')) {
      throw new HttpError(400, 'Path image_url tidak valid.');
    }
    return imageUrl;
  }
  let url;
  try {
    url = new URL(imageUrl);
  } catch {
    throw new HttpError(400, 'image_url harus berupa URL HTTP/HTTPS atau path lokal.');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new HttpError(400, 'image_url hanya mendukung URL HTTP/HTTPS.');
  }
  return imageUrl;
}

function parseActive(value, { optional = false } = {}) {
  if (value === undefined && optional) return undefined;
  if (value === true || value === 1 || value === '1') return 1;
  if (value === false || value === 0 || value === '0') return 0;
  throw new HttpError(400, 'is_active harus bernilai 1 atau 0.');
}

function validateServiceInput(body, { partial = false } = {}) {
  const values = {};
  if (!partial || Object.hasOwn(body, 'studio_id')) values.studio_id = parseId(body.studio_id, 'studio_id');
  if (!partial || Object.hasOwn(body, 'designer_id')) values.designer_id = parseId(body.designer_id, 'designer_id');
  if (!partial || Object.hasOwn(body, 'service_name')) {
    if (typeof body.service_name !== 'string' || !body.service_name.trim() || body.service_name.trim().length > 100) {
      throw new HttpError(400, 'service_name wajib diisi dan maksimal 100 karakter.');
    }
    values.service_name = body.service_name.trim();
  }
  if (!partial || Object.hasOwn(body, 'category')) {
    values.category = assertEnum(body.category, ENUMS.category, 'category');
  }
  if (!partial || Object.hasOwn(body, 'base_price')) {
    values.base_price = parsePositiveNumber(body.base_price, 'base_price', { allowZero: true });
  }
  if (!partial || Object.hasOwn(body, 'estimated_days')) {
    const days = Number(body.estimated_days);
    if (!Number.isSafeInteger(days) || days < 1) {
      throw new HttpError(400, 'estimated_days harus berupa bilangan bulat positif.');
    }
    values.estimated_days = days;
  }
  if (!partial || Object.hasOwn(body, 'min_quantity')) {
    const minimum = Number(body.min_quantity ?? 1);
    if (!Number.isSafeInteger(minimum) || minimum < 1 || minimum > 500) {
      throw new HttpError(400, 'min_quantity harus berupa bilangan bulat antara 1 dan 500.');
    }
    values.min_quantity = minimum;
  }
  if (!partial || Object.hasOwn(body, 'description')) {
    const description = body.description ?? '';
    if (typeof description !== 'string' || Buffer.byteLength(description, 'utf8') > 65535) {
      throw new HttpError(400, 'description maksimal 65.535 byte.');
    }
    values.description = description.trim() || null;
  }
  if (Object.hasOwn(body, 'is_active') || !partial) {
    values.is_active = body.is_active === undefined && !partial
      ? 1
      : parseActive(body.is_active, { optional: partial });
  }
  if (Object.hasOwn(body, 'image_url')) values.image_url = validateImageUrl(body.image_url);
  if (!partial || Object.hasOwn(body, 'print_type')) {
    values.print_type = parsePrintType(body.print_type);
  }
  if (!partial || Object.hasOwn(body, 'print_type') || Object.hasOwn(body, 'print_pricing')) {
    const printType = values.print_type || parsePrintType(body.print_type);
    values.print_pricing = parsePrintPricing(body.print_pricing, printType);
  }
  return values;
}

async function validateServiceRelations(pool, service) {
  const [studios, designers] = await Promise.all([
    service.studio_id === undefined
      ? Promise.resolve([[]])
      : pool.execute('SELECT studio_id FROM studios WHERE studio_id = ?', [service.studio_id]),
    service.designer_id === undefined
      ? Promise.resolve([[]])
      : pool.execute('SELECT user_id FROM users WHERE user_id = ? AND role = ?', [service.designer_id, 'DESIGNER']),
  ]);
  if (service.studio_id !== undefined && !studios[0].length) {
    throw new HttpError(404, 'Studio tidak ditemukan.');
  }
  if (service.designer_id !== undefined && !designers[0].length) {
    throw new HttpError(404, 'Designer tidak ditemukan.');
  }
}

async function removeImageIfUnused(pool, imageUrl) {
  if (!imageUrl?.startsWith('/uploads/services/')) return;
  const [rows] = await pool.execute('SELECT COUNT(*) AS used_count FROM services WHERE image_url = ?', [imageUrl]);
  if (Number(rows[0].used_count) === 0) {
    try {
      await removeServiceImage(imageUrl);
    } catch (error) {
      console.error(`Gagal menghapus file gambar layanan ${imageUrl}:`, error);
    }
  }
}

export async function getServices(pool, request, response) {
  const includeInactiveValue = request.query.include_inactive;
  if (includeInactiveValue !== undefined && !['true', 'false'].includes(includeInactiveValue)) {
    throw new HttpError(400, 'include_inactive harus bernilai true atau false.');
  }
  const filters = [];
  const values = [];
  if (includeInactiveValue !== 'true') filters.push('services.is_active = 1');
  if (request.query.category) {
    filters.push('services.category = ?');
    values.push(assertEnum(request.query.category, ENUMS.category, 'category'));
  }
  for (const field of ['studio_id', 'designer_id']) {
    if (request.query[field] !== undefined) {
      filters.push(`services.${field} = ?`);
      values.push(parseId(request.query[field], field));
    }
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const [services] = await pool.execute(
    `${serviceSelect} ${where} ORDER BY services.service_id`,
    values,
  );
  response.json(services.map(mapService));
}

export async function createService(pool, request, response) {
  const values = validateServiceInput(request.body || {});
  await validateServiceRelations(pool, values);
  const submittedImageUrl = request.file ? null : validateImageUrl(request.body?.image_url);
  const uploadedUrl = await saveServiceImage(request.file);
  const imageUrl = uploadedUrl || submittedImageUrl;
  let result;
  try {
    [result] = await pool.execute(
      `INSERT INTO services (
        studio_id, designer_id, service_name, category, base_price, estimated_days,
        description, image_url, is_active, min_quantity, print_type, print_pricing
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        values.studio_id, values.designer_id, values.service_name, values.category,
        values.base_price, values.estimated_days, values.description, imageUrl,
        values.is_active, values.min_quantity, values.print_type,
        values.print_pricing ? JSON.stringify(values.print_pricing) : null,
      ],
    );
  } catch (error) {
    if (uploadedUrl) {
      try {
        await removeServiceImage(uploadedUrl);
      } catch (cleanupError) {
        console.error('Gagal membersihkan upload layanan setelah insert gagal:', cleanupError);
      }
    }
    throw error;
  }
  const [rows] = await pool.execute(`${serviceSelect} WHERE services.service_id = ?`, [result.insertId]);
  response.status(201).json(mapService(rows[0]));
}

export async function updateService(pool, request, response) {
  const serviceId = parseId(request.params.id, 'service_id');
  const [existingRows] = await pool.execute(
    `SELECT studio_id, designer_id, service_name, category, base_price, estimated_days,
      description, image_url, is_active, min_quantity, print_type, print_pricing
     FROM services WHERE service_id = ?`,
    [serviceId],
  );
  if (!existingRows.length) throw new HttpError(404, 'Layanan tidak ditemukan.');
  const existing = existingRows[0];
  const input = request.method === 'PUT'
    ? request.body || {}
    : { ...existing, ...(request.body || {}) };
  const values = validateServiceInput(input);
  await validateServiceRelations(pool, values);
  const oldImageUrl = existing.image_url;
  const submittedImageUrl = request.file ? null : validateImageUrl(input.image_url);
  const uploadedUrl = await saveServiceImage(request.file);
  const imageUrl = uploadedUrl || submittedImageUrl || oldImageUrl;
  const [result] = await pool.execute(
    `UPDATE services SET
      studio_id = ?, designer_id = ?, service_name = ?, category = ?, base_price = ?,
      estimated_days = ?, min_quantity = ?, description = ?, image_url = ?, is_active = ?,
      print_type = ?, print_pricing = ?
     WHERE service_id = ?`,
    [
      values.studio_id, values.designer_id, values.service_name, values.category,
      values.base_price, values.estimated_days, values.min_quantity, values.description,
      imageUrl, values.is_active, values.print_type,
      values.print_pricing ? JSON.stringify(values.print_pricing) : null, serviceId,
    ],
  ).catch(async (error) => {
    if (uploadedUrl) {
      try {
        await removeServiceImage(uploadedUrl);
      } catch (cleanupError) {
        console.error('Gagal membersihkan upload layanan setelah update gagal:', cleanupError);
      }
    }
    throw error;
  });
  if (!result.affectedRows) {
    const [rows] = await pool.execute('SELECT service_id FROM services WHERE service_id = ?', [serviceId]);
    if (!rows.length) {
      if (uploadedUrl) {
        try {
          await removeServiceImage(uploadedUrl);
        } catch (cleanupError) {
          console.error('Gagal membersihkan upload layanan yang tidak tersimpan:', cleanupError);
        }
      }
      throw new HttpError(404, 'Layanan tidak ditemukan.');
    }
  }
  const [rows] = await pool.execute(`${serviceSelect} WHERE services.service_id = ?`, [serviceId]);
  if (oldImageUrl !== imageUrl) await removeImageIfUnused(pool, oldImageUrl);
  response.json(mapService(rows[0]));
}

export async function updateServiceStatus(pool, request, response) {
  const serviceId = parseId(request.params.id, 'service_id');
  const isActive = parseActive(request.body?.is_active);
  const [result] = await pool.execute(
    'UPDATE services SET is_active = ? WHERE service_id = ?',
    [isActive, serviceId],
  );
  if (!result.affectedRows) {
    const [rows] = await pool.execute('SELECT service_id FROM services WHERE service_id = ?', [serviceId]);
    if (!rows.length) throw new HttpError(404, 'Layanan tidak ditemukan.');
  }
  response.json({ service_id: serviceId, is_active: isActive });
}

export async function deleteService(pool, request, response) {
  const serviceId = parseId(request.params.id, 'service_id');
  const connection = await pool.getConnection();
  let oldImageUrl;
  try {
    await connection.beginTransaction();
    const [services] = await connection.execute(
      'SELECT image_url FROM services WHERE service_id = ? FOR UPDATE',
      [serviceId],
    );
    if (!services.length) throw new HttpError(404, 'Layanan tidak ditemukan.');
    oldImageUrl = services[0].image_url;
    const [orders] = await connection.execute(
      'SELECT order_id FROM orders WHERE service_id = ? LIMIT 1',
      [serviceId],
    );
    if (orders.length) {
      throw new HttpError(409, 'Layanan sudah memiliki riwayat pesanan. Nonaktifkan layanan (is_active = 0) agar relasi pesanan tetap aman.');
    }
    await connection.execute('DELETE FROM services WHERE service_id = ?', [serviceId]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451) {
      throw new HttpError(409, 'Layanan masih digunakan oleh data lain. Nonaktifkan layanan agar riwayat tetap aman.');
    }
    throw error;
  } finally {
    connection.release();
  }
  await removeImageIfUnused(pool, oldImageUrl);
  response.json({ deleted: true, service_id: serviceId });
}
