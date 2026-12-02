import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
export const clientDesignDirectory = path.resolve(moduleDirectory, '../../public/uploads/client-designs');

export async function saveClientDesign(file) {
  if (!file) return null;
  const extension = path.extname(file.originalname).toLowerCase();
  const filename = `${randomUUID()}${extension}`;
  await mkdir(clientDesignDirectory, { recursive: true });
  await writeFile(path.join(clientDesignDirectory, filename), file.buffer, { flag: 'wx' });
  return `/uploads/client-designs/${filename}`;
}

export async function removeClientDesign(fileUrl) {
  if (typeof fileUrl !== 'string' || !fileUrl.startsWith('/uploads/client-designs/')) return;
  const filename = fileUrl.slice('/uploads/client-designs/'.length);
  if (!filename || path.basename(filename) !== filename) return;
  try {
    await unlink(path.join(clientDesignDirectory, filename));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
