import multer from 'multer';
import path from 'node:path';
import { HttpError } from '../utils/http.js';

const allowedTypes = new Map([
  ['.pdf', new Set(['application/pdf', 'application/octet-stream'])],
  ['.png', new Set(['image/png'])],
  ['.webp', new Set(['image/webp'])],
  ['.jpg', new Set(['image/jpeg'])],
  ['.jpeg', new Set(['image/jpeg'])],
  ['.cdr', new Set(['application/octet-stream', 'application/cdr', 'image/x-coreldraw'])],
  ['.ai', new Set(['application/postscript', 'application/pdf', 'application/octet-stream', 'application/illustrator', 'application/vnd.adobe.illustrator'])],
  ['.psd', new Set(['image/vnd.adobe.photoshop', 'image/x-photoshop', 'application/octet-stream'])],
  ['.zip', new Set(['application/zip', 'application/x-zip-compressed', 'application/octet-stream'])],
]);

export const clientDesignUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 6, fields: 12, fieldSize: 256 * 1024 },
  fileFilter(_request, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!allowedTypes.get(extension)?.has(file.mimetype)) {
      callback(new HttpError(400, 'File desain harus PDF, PNG, JPG/JPEG, CDR, AI, PSD, atau ZIP.'));
      return;
    }
    callback(null, true);
  },
});
