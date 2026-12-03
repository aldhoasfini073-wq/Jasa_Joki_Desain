import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HttpError } from './http.js';

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
export const portfolioImageDirectory = path.resolve(moduleDirectory, '../../public/uploads/portfolios');

const extensionByMime = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function hasValidImageSignature(file) {
  const { buffer, mimetype } = file;
  if (mimetype === 'image/jpeg') return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimetype === 'image/png') {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  return mimetype === 'image/webp' && buffer.length >= 12
    && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
}

export async function savePortfolioImage(file) {
  if (!file) return null;
  if (!hasValidImageSignature(file)) throw new HttpError(400, 'Isi file bukan gambar JPG, PNG, atau WEBP yang valid.');
  await mkdir(portfolioImageDirectory, { recursive: true });
  const filename = `${randomUUID()}${extensionByMime[file.mimetype]}`;
  await writeFile(path.join(portfolioImageDirectory, filename), file.buffer, { flag: 'wx' });
  return `/uploads/portfolios/${filename}`;
}

export async function removePortfolioImage(imageUrl) {
  if (typeof imageUrl !== 'string' || !imageUrl.startsWith('/uploads/portfolios/')) return;
  const filename = imageUrl.slice('/uploads/portfolios/'.length);
  if (!filename || path.basename(filename) !== filename) return;
  try {
    await unlink(path.join(portfolioImageDirectory, filename));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
