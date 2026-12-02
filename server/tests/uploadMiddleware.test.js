import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { serviceImageUpload } from '../middleware/serviceUpload.js';
import { errorHandler } from '../utils/http.js';

test('service image upload accepts all catalog form fields with an image', async (t) => {
  const app = express();
  app.post('/upload', serviceImageUpload.single('image'), (request, response) => {
    response.json({ fieldCount: Object.keys(request.body).length, hasImage: Boolean(request.file) });
  });
  app.use(errorHandler);

  const server = await new Promise((resolve, reject) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    listener.once('error', reject);
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const form = new FormData();
  for (let index = 0; index < 12; index += 1) form.append(`field_${index}`, String(index));
  form.append('image', new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), 'service.jpg');

  const response = await fetch(`http://127.0.0.1:${server.address().port}/upload`, {
    method: 'POST',
    body: form,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { fieldCount: 12, hasImage: true });
});
