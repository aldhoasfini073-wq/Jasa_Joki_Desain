import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { finalDesignUpload } from '../middleware/finalDesignUpload.js';
import { clientDesignUpload } from '../middleware/clientDesignUpload.js';
import { serviceImageUpload } from '../middleware/serviceUpload.js';
import { errorHandler } from '../utils/http.js';

async function startTestServer(t, app) {
  app.use(errorHandler);
  const server = await new Promise((resolve, reject) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    listener.once('error', reject);
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

test('service image upload accepts all catalog form fields with an image', async (t) => {
  const app = express();
  app.post('/upload', serviceImageUpload.single('image'), (request, response) => {
    response.json({ fieldCount: Object.keys(request.body).length, hasImage: Boolean(request.file) });
  });
  const baseUrl = await startTestServer(t, app);

  const form = new FormData();
  for (let index = 0; index < 12; index += 1) form.append(`field_${index}`, String(index));
  form.append('image', new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), 'service.jpg');

  const response = await fetch(`${baseUrl}/upload`, { method: 'POST', body: form });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { fieldCount: 12, hasImage: true });
});

test('final design uploads accept files larger than 25 MB up to the 100 MB limit', async (t) => {
  const app = express();
  app.patch('/upload', finalDesignUpload.single('file'), (request, response) => {
    response.json({ size: request.file.size });
  });
  const baseUrl = await startTestServer(t, app);

  const fileSize = 26 * 1024 * 1024;
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(fileSize)], { type: 'application/pdf' }), 'final.pdf');
  const response = await fetch(`${baseUrl}/upload`, { method: 'PATCH', body: form });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { size: fileSize });
});

test('order upload middleware accepts several WEBP and PDF design reference files', async (t) => {
  const app = express();
  app.post('/orders', clientDesignUpload.fields([
    { name: 'design_file', maxCount: 1 },
    { name: 'reference_files', maxCount: 5 },
  ]), (request, response) => {
    response.json({
      count: request.files.reference_files.length,
      names: request.files.reference_files.map((file) => file.originalname),
    });
  });
  const baseUrl = await startTestServer(t, app);
  const form = new FormData();
  form.append('reference_files', new Blob(['image sample'], { type: 'image/webp' }), 'palette.webp');
  form.append('reference_files', new Blob(['%PDF sample'], { type: 'application/pdf' }), 'sketch.pdf');

  const response = await fetch(`${baseUrl}/orders`, { method: 'POST', body: form });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { count: 2, names: ['palette.webp', 'sketch.pdf'] });
});

test('order upload middleware keeps JSON order submissions supported', async (t) => {
  const app = express();
  app.use(express.json());
  app.post('/orders', clientDesignUpload.fields([
    { name: 'design_file', maxCount: 1 },
    { name: 'reference_files', maxCount: 5 },
  ]), (request, response) => {
    response.json({ brief: request.body.brief, files: request.files || null });
  });
  const baseUrl = await startTestServer(t, app);

  const response = await fetch(`${baseUrl}/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brief: 'Logo UMKM' }),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { brief: 'Logo UMKM', files: null });
});
