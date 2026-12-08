import { assertEnum, ENUMS } from '../utils/enums.js';
import { HttpError, parseId } from '../utils/http.js';
import { removePortfolioImage, savePortfolioImage } from '../utils/portfolioImages.js';

function validateImageUrl(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 255 || /[\u0000-\u001f]/.test(value)) {
    throw new HttpError(400, 'Unggah gambar atau masukkan URL gambar yang valid.');
  }
  const urlValue = value.trim();
  if (urlValue.startsWith('/')) {
    if (urlValue.startsWith('//') || urlValue.includes('\\') || urlValue.split('/').includes('..')) {
      throw new HttpError(400, 'Path gambar portofolio tidak valid.');
    }
    return urlValue;
  }
  let url;
  try {
    url = new URL(urlValue);
  } catch {
    throw new HttpError(400, 'URL gambar harus menggunakan HTTP atau HTTPS.');
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw new HttpError(400, 'URL gambar harus menggunakan HTTP atau HTTPS.');
  return url.href;
}

export async function getPortfolios(pool, _request, response) {
  const [rows] = await pool.execute(
    `SELECT portfolios.portfolio_id, portfolios.designer_id, portfolios.title,
      portfolios.category, portfolios.description, portfolios.image_url,
      portfolios.created_at, designers.full_name AS designer_name
     FROM portfolios
     JOIN users AS designers ON designers.user_id = portfolios.designer_id
     WHERE portfolios.is_active = 1
     ORDER BY portfolios.created_at DESC, portfolios.portfolio_id DESC`,
  );
  response.json(rows);
}

export async function createPortfolio(pool, request, response) {
  const body = request.body || {};
  const designerId = parseId(body.designer_id, 'designer_id');
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!title || title.length > 120) throw new HttpError(400, 'Judul karya wajib diisi dan maksimal 120 karakter.');
  if (description.length > 1000) throw new HttpError(400, 'Deskripsi karya maksimal 1.000 karakter.');
  const category = assertEnum(body.category, ENUMS.category, 'category');
  const [designers] = await pool.execute(
    'SELECT user_id FROM users WHERE user_id = ? AND role = ?',
    [designerId, 'DESIGNER'],
  );
  if (!designers.length) throw new HttpError(403, 'Portofolio hanya dapat ditambahkan oleh akun Designer.');

  const submittedImageUrl = request.file ? null : validateImageUrl(body.image_url);
  const uploadedUrl = await savePortfolioImage(request.file);
  const imageUrl = uploadedUrl || submittedImageUrl;
  let result;
  try {
    [result] = await pool.execute(
      `INSERT INTO portfolios (designer_id, title, category, description, image_url)
       VALUES (?, ?, ?, ?, ?)`,
      [designerId, title, category, description || null, imageUrl],
    );
  } catch (error) {
    if (uploadedUrl) await removePortfolioImage(uploadedUrl);
    throw error;
  }
  const [rows] = await pool.execute(
    `SELECT portfolios.portfolio_id, portfolios.designer_id, portfolios.title,
      portfolios.category, portfolios.description, portfolios.image_url,
      portfolios.created_at, designers.full_name AS designer_name
     FROM portfolios JOIN users AS designers ON designers.user_id = portfolios.designer_id
     WHERE portfolios.portfolio_id = ?`,
    [result.insertId],
  );
  response.status(201).json(rows[0]);
}

export async function updatePortfolio(pool, request, response) {
  const portfolioId = parseId(request.params.portfolioId, 'portfolio_id');
  const body = request.body || {};
  const designerId = parseId(body.designer_id, 'designer_id');
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!title || title.length > 120) throw new HttpError(400, 'Judul karya wajib diisi dan maksimal 120 karakter.');
  if (description.length > 1000) throw new HttpError(400, 'Deskripsi karya maksimal 1.000 karakter.');
  const category = assertEnum(body.category, ENUMS.category, 'category');
  const [existingRows] = await pool.execute(
    'SELECT portfolio_id, designer_id, image_url FROM portfolios WHERE portfolio_id = ?',
    [portfolioId],
  );
  const existing = existingRows[0];
  if (!existing) throw new HttpError(404, 'Portofolio tidak ditemukan.');
  if (String(existing.designer_id) !== String(designerId)) {
    throw new HttpError(403, 'Portofolio ini bukan milik akun Designer tersebut.');
  }

  const submittedImageUrl = request.file
    ? null
    : typeof body.image_url === 'string' && body.image_url.trim()
      ? validateImageUrl(body.image_url)
      : existing.image_url;
  const uploadedUrl = await savePortfolioImage(request.file);
  const imageUrl = uploadedUrl || submittedImageUrl;
  try {
    await pool.execute(
      `UPDATE portfolios
       SET title = ?, category = ?, description = ?, image_url = ?
       WHERE portfolio_id = ? AND designer_id = ?`,
      [title, category, description || null, imageUrl, portfolioId, designerId],
    );
  } catch (error) {
    if (uploadedUrl) await removePortfolioImage(uploadedUrl);
    throw error;
  }
  if (existing.image_url !== imageUrl) await removePortfolioImage(existing.image_url);

  const [rows] = await pool.execute(
    `SELECT portfolios.portfolio_id, portfolios.designer_id, portfolios.title,
      portfolios.category, portfolios.description, portfolios.image_url,
      portfolios.created_at, designers.full_name AS designer_name
     FROM portfolios JOIN users AS designers ON designers.user_id = portfolios.designer_id
     WHERE portfolios.portfolio_id = ?`,
    [portfolioId],
  );
  response.json(rows[0]);
}

export async function deletePortfolio(pool, request, response) {
  const portfolioId = parseId(request.params.portfolioId, 'portfolio_id');
  const designerId = parseId(request.body?.designer_id, 'designer_id');
  const [rows] = await pool.execute(
    'SELECT portfolio_id, designer_id, image_url FROM portfolios WHERE portfolio_id = ?',
    [portfolioId],
  );
  const portfolio = rows[0];
  if (!portfolio) throw new HttpError(404, 'Portofolio tidak ditemukan.');
  if (String(portfolio.designer_id) !== String(designerId)) {
    throw new HttpError(403, 'Portofolio ini bukan milik akun Designer tersebut.');
  }

  await pool.execute(
    'DELETE FROM portfolios WHERE portfolio_id = ? AND designer_id = ?',
    [portfolioId, designerId],
  );
  await removePortfolioImage(portfolio.image_url);
  response.json({ deleted: true, portfolio_id: portfolioId });
}
