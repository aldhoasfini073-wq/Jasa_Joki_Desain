import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import portfoliosRoutes from '../routes/portfolios.js';
import { portfolioImageDirectory, removePortfolioImage } from '../utils/portfolioImages.js';
import { errorHandler } from '../utils/http.js';

function responsePool() {
  const rows = new Map();
  let nextId = 1;
  const pool = {
    async execute(sql, values) {
      if (sql.includes('SELECT user_id FROM users')) {
        return [[{ user_id: Number(values[0]) }], []];
      }
      if (sql.startsWith('SELECT portfolio_id, designer_id, image_url FROM portfolios WHERE portfolio_id = ?')) {
        const portfolio = rows.get(Number(values[0]));
        return [portfolio ? [{ ...portfolio }] : [], []];
      }
      if (sql.startsWith('INSERT INTO portfolios')) {
        const [designerId, title, category, description, imageUrl] = values;
        const portfolioId = nextId++;
        rows.set(portfolioId, {
          portfolio_id: portfolioId,
          designer_id: Number(designerId),
          title,
          category,
          description,
          image_url: imageUrl,
          created_at: '2026-12-07 12:00:00',
          designer_name: 'Nadia Designer',
        });
        return [{ insertId: portfolioId }, []];
      }
      if (sql.startsWith('UPDATE portfolios')) {
        const [title, category, description, imageUrl, portfolioId, designerId] = values;
        const portfolio = rows.get(Number(portfolioId));
        if (portfolio && portfolio.designer_id === Number(designerId)) {
          Object.assign(portfolio, { title, category, description, image_url: imageUrl });
        }
        return [{ affectedRows: portfolio ? 1 : 0 }, []];
      }
      if (sql.startsWith('DELETE FROM portfolios')) {
        rows.delete(Number(values[0]));
        return [{ affectedRows: 1 }, []];
      }
      if (sql.includes('WHERE portfolios.portfolio_id = ?')) {
        return [[rows.get(Number(values[0]))].filter(Boolean), []];
      }
      if (sql.includes('WHERE portfolios.is_active = 1')) {
        return [[...rows.values()].reverse(), []];
      }
      throw new Error(`Unexpected SQL in portfolio test: ${sql}`);
    },
  };
  return pool;
}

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

test('portfolio endpoint persists JSON and uploaded-image portfolios with designer names', async (t) => {
  const app = express();
  app.use(express.json());
  app.use('/uploads/portfolios', express.static(portfolioImageDirectory));
  app.use('/api/portfolios', portfoliosRoutes(responsePool()));
  const baseUrl = await startTestServer(t, app);
  const uploadedImages = [];
  t.after(() => Promise.all(uploadedImages.map(removePortfolioImage)));

  const jsonResponse = await fetch(`${baseUrl}/api/portfolios`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      designer_id: 7,
      title: 'Identitas visual',
      category: 'LOGO',
      description: 'Logo untuk usaha lokal.',
      image_url: 'https://images.example.test/logo.jpg',
    }),
  });
  assert.equal(jsonResponse.status, 201);
  const savedJsonPortfolio = await jsonResponse.json();
  assert.equal(savedJsonPortfolio.designer_name, 'Nadia Designer');
  assert.equal(savedJsonPortfolio.image_url, 'https://images.example.test/logo.jpg');

  const form = new FormData();
  form.append('designer_id', '7');
  form.append('title', 'Poster acara');
  form.append('category', 'POSTER');
  form.append('description', 'Poster karya terbaru.');
  form.append('image_url', '');
  form.append('image', new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), 'poster.jpg');
  const uploadResponse = await fetch(`${baseUrl}/api/portfolios`, { method: 'POST', body: form });
  assert.equal(uploadResponse.status, 201);
  const savedUploadPortfolio = await uploadResponse.json();
  assert.equal(savedUploadPortfolio.designer_name, 'Nadia Designer');
  assert.match(savedUploadPortfolio.image_url, /^\/uploads\/portfolios\/[a-f0-9-]+\.jpg$/);
  uploadedImages.push(savedUploadPortfolio.image_url);

  const imageResponse = await fetch(`${baseUrl}${savedUploadPortfolio.image_url}`);
  assert.equal(imageResponse.status, 200);
  assert.deepEqual(
    new Uint8Array(await imageResponse.arrayBuffer()),
    new Uint8Array([0xff, 0xd8, 0xff]),
  );

  const listResponse = await fetch(`${baseUrl}/api/portfolios`);
  assert.equal(listResponse.status, 200);
  const portfolios = await listResponse.json();
  assert.deepEqual(portfolios.map((portfolio) => portfolio.portfolio_id), [2, 1]);
  assert.equal(portfolios[1].designer_name, 'Nadia Designer');

  const updateResponse = await fetch(`${baseUrl}/api/portfolios/1`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      designer_id: 7,
      title: 'Identitas visual terbaru',
      category: 'LOGO',
      description: 'Pembaruan logo.',
    }),
  });
  assert.equal(updateResponse.status, 200);
  const updatedPortfolio = await updateResponse.json();
  assert.equal(updatedPortfolio.title, 'Identitas visual terbaru');
  assert.equal(updatedPortfolio.image_url, 'https://images.example.test/logo.jpg');

  const wrongOwnerResponse = await fetch(`${baseUrl}/api/portfolios/1`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      designer_id: 8,
      title: 'Tidak boleh diubah',
      category: 'LOGO',
      description: '',
    }),
  });
  assert.equal(wrongOwnerResponse.status, 403);

  const replacementForm = new FormData();
  replacementForm.append('designer_id', '7');
  replacementForm.append('title', 'Poster diperbarui');
  replacementForm.append('category', 'POSTER');
  replacementForm.append('description', 'Gambar diganti.');
  replacementForm.append('image_url', '');
  replacementForm.append('image', new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0x01])], { type: 'image/jpeg' }), 'poster-baru.jpg');
  const replacementResponse = await fetch(`${baseUrl}/api/portfolios/2`, {
    method: 'PATCH',
    body: replacementForm,
  });
  assert.equal(replacementResponse.status, 200);
  const replacedPortfolio = await replacementResponse.json();
  assert.equal(replacedPortfolio.title, 'Poster diperbarui');
  assert.notEqual(replacedPortfolio.image_url, savedUploadPortfolio.image_url);
  const replacedImageResponse = await fetch(`${baseUrl}${savedUploadPortfolio.image_url}`);
  assert.equal(replacedImageResponse.status, 404);
  uploadedImages.push(replacedPortfolio.image_url);

  const wrongOwnerDeleteResponse = await fetch(`${baseUrl}/api/portfolios/2`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ designer_id: 8 }),
  });
  assert.equal(wrongOwnerDeleteResponse.status, 403);

  const deleteResponse = await fetch(`${baseUrl}/api/portfolios/2`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ designer_id: 7 }),
  });
  assert.equal(deleteResponse.status, 200);
  assert.deepEqual(await deleteResponse.json(), { deleted: true, portfolio_id: 2 });
  const removedImageResponse = await fetch(`${baseUrl}${replacedPortfolio.image_url}`);
  assert.equal(removedImageResponse.status, 404);

  const remainingResponse = await fetch(`${baseUrl}/api/portfolios`);
  assert.deepEqual((await remainingResponse.json()).map((portfolio) => portfolio.portfolio_id), [1]);
});

test('portfolio endpoint returns a clear validation error for unsupported categories', async (t) => {
  const app = express();
  app.use(express.json());
  app.use('/api/portfolios', portfoliosRoutes(responsePool()));
  const baseUrl = await startTestServer(t, app);

  const response = await fetch(`${baseUrl}/api/portfolios`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      designer_id: 7,
      title: 'Karya invalid',
      category: 'BANNER',
      image_url: 'https://images.example.test/karya.jpg',
    }),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Nilai category tidak valid.' });
});
