import { assertEnum, ENUMS } from '../utils/enums.js';
import { calculateDeliveryQuote } from '../utils/geo.js';
import { HttpError, parseId, parsePositiveNumber } from '../utils/http.js';
import { decodeGeometry, pointToWkt, polygonToWkt, isValidLocation } from '../utils/geometry.js';
import { parsePrintPricing } from '../utils/printPricing.js';

const userSelect = `SELECT user_id, full_name, phone_number, role,
  ST_AsGeoJSON(location) AS location_geojson, created_at FROM users`;
const studioSelect = `SELECT studio_id, owner_id, studio_name, address,
  ST_AsGeoJSON(location) AS location_geojson,
  ST_AsGeoJSON(service_area) AS service_area_geojson, created_at FROM studios`;

function mapUser({ location_geojson, ...user }) {
  return { ...user, location: decodeGeometry(location_geojson) };
}

function mapStudio({ location_geojson, service_area_geojson, ...studio }) {
  return {
    ...studio,
    location: decodeGeometry(location_geojson),
    service_area: decodeGeometry(service_area_geojson),
  };
}

export async function getBootstrap(pool, _request, response) {
  const [users, studios, services, orders, revisions, payments, deliveries, portfolios] = await Promise.all([
    pool.query(`${userSelect} ORDER BY user_id`),
    pool.query(`${studioSelect} ORDER BY studio_id`),
    pool.query(`SELECT service_id, studio_id, designer_id, service_name, category,
      base_price, estimated_days, description, image_url, is_active, min_quantity,
      print_type, print_pricing
      FROM services ORDER BY service_id`),
    pool.query(`SELECT order_id, client_id, service_id, brief, quantity, deadline,
      total_price, status, design_approved_at, print_ready_at, cancel_reason, cancel_status, cancel_admin_note,
      cancel_requested_at, cancel_reviewed_at, created_at
      FROM orders ORDER BY created_at DESC, order_id DESC`),
    pool.query('SELECT revision_id, order_id, revision_note, requested_at, status FROM revisions ORDER BY requested_at DESC, revision_id DESC'),
    pool.query('SELECT payment_id, order_id, amount, method, payment_status, paid_at FROM payments ORDER BY payment_id DESC'),
    pool.query(`SELECT delivery_id, order_id, courier_id, delivery_type,
      ST_AsGeoJSON(location) AS location_geojson, fee, status, scheduled_at
      FROM deliveries ORDER BY delivery_id DESC`),
    pool.query(`SELECT portfolios.portfolio_id, portfolios.designer_id, portfolios.title,
      portfolios.category, portfolios.description, portfolios.image_url,
      portfolios.created_at, designers.full_name AS designer_name
      FROM portfolios JOIN users AS designers ON designers.user_id = portfolios.designer_id
      WHERE portfolios.is_active = 1
      ORDER BY portfolios.created_at DESC, portfolios.portfolio_id DESC`),
  ]);
  const mappedStudios = studios[0].map(mapStudio);
  const mappedServices = services[0].map((service) => ({
    ...service,
    print_type: service.print_type || 'NONE',
    print_pricing: parsePrintPricing(service.print_pricing, service.print_type || 'NONE'),
  }));
  const mappedDeliveries = deliveries[0].map(({ location_geojson, ...delivery }) => {
    const location = decodeGeometry(location_geojson);
    const order = orders[0].find((item) => item.order_id === delivery.order_id);
    const service = mappedServices.find((item) => item.service_id === order?.service_id);
    const studio = mappedStudios.find((item) => item.studio_id === service?.studio_id);
    const quote = studio && location
      ? calculateDeliveryQuote(studio.location, location, studio.service_area)
      : null;
    return {
      ...(quote || {}),
      ...delivery,
      location,
    };
  });
  response.json({
    users: users[0].map(mapUser),
    studios: mappedStudios,
    services: mappedServices,
    orders: orders[0],
    revisions: revisions[0],
    payments: payments[0],
    deliveries: mappedDeliveries,
    portfolios: portfolios[0],
  });
}

export async function getUsers(pool, request, response) {
  const { role } = request.query;
  if (role) assertEnum(role, ENUMS.role, 'role');
  const [users] = role
    ? await pool.execute(`${userSelect} WHERE role = ? ORDER BY user_id`, [role])
    : await pool.query(`${userSelect} ORDER BY user_id`);
  response.json(users.map(mapUser));
}

export async function getStudios(pool, _request, response) {
  const [studios] = await pool.query(`${studioSelect} ORDER BY studio_id`);
  response.json(studios.map(mapStudio));
}

export async function createStudio(pool, request, response) {
  const { owner_id, studio_name, address, location, service_area } = request.body || {};
  const ownerId = parseId(owner_id, 'owner_id');
  if (typeof studio_name !== 'string' || !studio_name.trim()) {
    throw new HttpError(400, 'studio_name wajib diisi.');
  }
  if (typeof address !== 'string' || !address.trim()) throw new HttpError(400, 'address wajib diisi.');
  const locationWkt = pointToWkt(location, 'studio');
  const areaWkt = polygonToWkt(service_area);
  const [owners] = await pool.execute('SELECT user_id FROM users WHERE user_id = ?', [ownerId]);
  if (!owners.length) throw new HttpError(404, 'Pemilik studio tidak ditemukan.');
  const [result] = await pool.execute(
    `INSERT INTO studios (owner_id, studio_name, address, location, service_area)
     VALUES (?, ?, ?, ST_GeomFromText(?, 0), ST_GeomFromText(?, 0))`,
    [ownerId, studio_name.trim(), address.trim(), locationWkt, areaWkt],
  );
  const [studios] = await pool.execute(`${studioSelect} WHERE studio_id = ?`, [result.insertId]);
  response.status(201).json(mapStudio(studios[0]));
}

export async function getNearbyStudios(pool, request, response) {
  const location = { lat: Number(request.query.lat), lng: Number(request.query.lng) };
  if (!isValidLocation(location)) throw new HttpError(400, 'Koordinat lat dan lng tidak valid.');
  const deliveryType = request.query.delivery_type || 'ANTAR';
  assertEnum(deliveryType, ENUMS.deliveryType, 'delivery_type');
  const maxDistance = request.query.max_distance_km === undefined
    ? null
    : parsePositiveNumber(request.query.max_distance_km, 'max_distance_km', { allowZero: true });
  const pointWkt = pointToWkt(location, 'client');
  const [studios] = await pool.execute(
    `SELECT studio_id, owner_id, studio_name, address,
      ST_AsGeoJSON(location) AS location_geojson,
      ST_AsGeoJSON(service_area) AS service_area_geojson, created_at,
      ST_Contains(service_area, ST_GeomFromText(?, 0)) AS is_covered,
      ST_Distance_Sphere(location, ST_GeomFromText(?, 0)) AS distance_meters
     FROM studios
     HAVING (? IS NULL OR distance_meters <= ?)
     ORDER BY distance_meters`,
    [pointWkt, pointWkt, maxDistance === null ? null : maxDistance * 1000, maxDistance === null ? null : maxDistance * 1000],
  );
  response.json(studios.map((row) => {
    const studio = mapStudio(row);
    const quote = calculateDeliveryQuote(studio.location, location, studio.service_area);
    return {
      ...studio,
      ...quote,
      delivery_type: deliveryType,
      delivery_fee: quote.fee,
    };
  }));
}

export async function login(pool, request, response) {
  const phoneNumber = String(request.body?.phone_number || '').replace(/\D/g, '');
  const normalizedPhone = phoneNumber.startsWith('62') ? `0${phoneNumber.slice(2)}`
    : phoneNumber.startsWith('0') ? phoneNumber : `0${phoneNumber}`;
  if (!phoneNumber) throw new HttpError(400, 'Masukkan nomor telepon.');
  const [users] = await pool.execute(
    `${userSelect} WHERE
     CASE WHEN LEFT(REPLACE(REPLACE(REPLACE(phone_number, ' ', ''), '-', ''), '+', ''), 2) = '62'
       THEN CONCAT('0', SUBSTRING(REPLACE(REPLACE(REPLACE(phone_number, ' ', ''), '-', ''), '+', ''), 3))
       ELSE REPLACE(REPLACE(REPLACE(phone_number, ' ', ''), '-', ''), '+', '')
     END = ? LIMIT 1`,
    [normalizedPhone],
  );
  if (!users.length) throw new HttpError(401, 'Nomor telepon tidak ditemukan di database.');
  response.json({ user: mapUser(users[0]) });
}

export async function registerClient(pool, request, response) {
  const fullName = typeof request.body?.full_name === 'string' ? request.body.full_name.trim() : '';
  const inputPhone = String(request.body?.phone_number || '').trim().replace(/[\s()-]/g, '');
  const digits = inputPhone.replace(/\D/g, '');
  const phoneNumber = digits.startsWith('62') ? `0${digits.slice(2)}` : digits.startsWith('0') ? digits : `0${digits}`;
  if (fullName.length < 2 || fullName.length > 100) {
    throw new HttpError(400, 'Nama lengkap wajib diisi dan maksimal 100 karakter.');
  }
  if (digits.length < 10 || digits.length > 15 || !/^08\d{8,13}$/.test(phoneNumber)) {
    throw new HttpError(400, 'Nomor telepon harus berformat Indonesia, diawali 08, dan berisi 10–15 digit.');
  }
  let result;
  try {
    [result] = await pool.execute(
      'INSERT INTO users (full_name, phone_number, role) VALUES (?, ?, ?)',
      [fullName, phoneNumber, 'CLIENT'],
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Nomor telepon sudah terdaftar. Silakan masuk.');
    throw error;
  }
  const [users] = await pool.execute(`${userSelect} WHERE user_id = ?`, [result.insertId]);
  response.status(201).json({ user: mapUser(users[0]) });
}

export async function updateUserLocation(pool, request, response) {
  const userId = parseId(request.params.userId, 'user_id');
  const pointWkt = pointToWkt(request.body?.location, 'client');
  const [result] = await pool.execute(
    'UPDATE users SET location = ST_GeomFromText(?, 0) WHERE user_id = ? AND role = ?',
    [pointWkt, userId, 'CLIENT'],
  );
  if (!result.affectedRows) throw new HttpError(404, 'Klien tidak ditemukan.');
  response.json({ updated: true });
}

