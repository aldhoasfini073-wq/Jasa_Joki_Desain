import multer from 'multer';
import path from 'node:path';
import { HttpError } from '../utils/http.js';

const allowedTypes = new Map([
  ['image/jpeg', ['.jpg', '.jpeg']],
  ['image/png', ['.png']],
  ['image/webp', ['.webp']],
]);

export const portfolioImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 4, fieldSize: 64 * 1024 },
  fileFilter(_request, file, callback) {
    const extensions = allowedTypes.get(file.mimetype);
    if (!extensions || !extensions.includes(path.extname(file.originalname).toLowerCase())) {
      callback(new HttpError(400, 'Gambar portofolio harus JPG, PNG, atau WEBP.'));
      return;
    }
    callback(null, true);
  },
});
