import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
export const designReferenceDirectory = path.resolve(moduleDirectory, '../../public/uploads/design-references');

export async function saveDesignReference(file) {
  const extension = path.extname(file.originalname).toLowerCase();
  const filename = `${randomUUID()}${extension}`;
  await mkdir(designReferenceDirectory, { recursive: true });
  await writeFile(path.join(designReferenceDirectory, filename), file.buffer, { flag: 'wx' });
  return {
    url: `/uploads/design-references/${filename}`,
    originalName: file.originalname,
  };
}

export async function removeDesignReference(fileUrl) {
  if (typeof fileUrl !== 'string' || !fileUrl.startsWith('/uploads/design-references/')) return;
  const filename = fileUrl.slice('/uploads/design-references/'.length);
  if (!filename || path.basename(filename) !== filename) return;
  try {
    await unlink(path.join(designReferenceDirectory, filename));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
