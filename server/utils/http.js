export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

export const asyncRoute = (handler) => (request, response, next) => {
  Promise.resolve(handler(request, response, next)).catch(next);
};

export const withPool = (pool, handler) => asyncRoute(
  (request, response, next) => handler(pool, request, response, next),
);

export function parseId(value, fieldName = 'id') {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new HttpError(400, `${fieldName} tidak valid.`);
  }
  return parsed;
}

export function parsePositiveNumber(value, fieldName, { allowZero = false } = {}) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || (allowZero ? parsed < 0 : parsed <= 0)) {
    throw new HttpError(400, `${fieldName} tidak valid.`);
  }
  return parsed;
}

export function parseDateTime(value, fieldName = 'scheduled_at') {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, `${fieldName} wajib diisi.`);
  }
  const normalized = value.trim().replace('T', ' ');
  const parsed = Date.parse(normalized.replace(' ', 'T'));
  if (!Number.isFinite(parsed)) throw new HttpError(400, `${fieldName} tidak valid.`);
  return normalized.length === 16 ? `${normalized}:00` : normalized;
}

export function parseDate(value, fieldName = 'deadline') {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpError(400, `${fieldName} tidak valid.`);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, `${fieldName} tidak valid.`);
  }
  return value;
}

export function errorHandler(error, _request, response, _next) {
  console.error(error);
  const uploadError = error.name === 'MulterError';
  const status = error.status || (uploadError ? (error.code === 'LIMIT_FILE_SIZE' ? 413 : 400) : 500);
  const message = error.status || uploadError
    ? error.message
    : 'Terjadi kesalahan pada API/database.';
  response.status(status).json({ error: message });
}
