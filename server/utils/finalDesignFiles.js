import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
export const finalDesignDirectory = path.resolve(moduleDirectory, '../../public/uploads/final-designs');

export async function saveFinalDesign(file) {
  if (!file) return null;
  const extension = path.extname(file.originalname).toLowerCase();
  const filename = `${randomUUID()}${extension}`;
  await mkdir(finalDesignDirectory, { recursive: true });
  await writeFile(path.join(finalDesignDirectory, filename), file.buffer, { flag: 'wx' });
  return `/uploads/final-designs/${filename}`;
}

export async function removeFinalDesign(fileUrl) {
  if (typeof fileUrl !== 'string' || !fileUrl.startsWith('/uploads/final-designs/')) return;
  const filename = fileUrl.slice('/uploads/final-designs/'.length);
  if (!filename || path.basename(filename) !== filename) return;
  try {
    await unlink(path.join(finalDesignDirectory, filename));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
