import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePrintOrder, parsePrintPricing } from '../utils/printPricing.js';

const posterPricing = {
  poster_rates: {
    A4: { HVS: 3500, ART_PAPER: 6000 },
    A3: { HVS: 7000, ART_PAPER: 12000 },
  },
  design_fee: 45000,
};

test('calculates poster rate by size and paper and adds optional one-time design fee', () => {
  const quote = calculatePrintOrder({
    printType: 'POSTER',
    pricing: posterPricing,
    spec: { size: 'A4', paper: 'HVS', needs_design: true },
    quantity: 3,
  });

  assert.equal(quote.subtotal, 10500);
  assert.equal(quote.designFee, 45000);
  assert.equal(quote.total, 55500);
  assert.match(quote.summary.join('\n'), /Bahan: Kertas HVS/);
});

test('converts custom banner centimetres to square metres and prices every banner', () => {
  const quote = calculatePrintOrder({
    printType: 'BANNER',
    pricing: { rate_per_m2: 50000, design_fee: 20000 },
    spec: { width: 120, height: 80, unit: 'cm', needs_design: false },
    quantity: 2,
  });

  assert.equal(quote.areaM2, 0.96);
  assert.equal(quote.unitPrice, 48000);
  assert.equal(quote.subtotal, 96000);
  assert.equal(quote.total, 96000);
  assert.match(quote.summary.join('\n'), /Luas: 0,96 m²/);

  const meterQuote = calculatePrintOrder({
    printType: 'BANNER',
    pricing: { rate_per_m2: 50000, design_fee: 20000 },
    spec: { width: 1.2, height: 0.8, unit: 'm', needs_design: false },
    quantity: 2,
  });
  assert.equal(meterQuote.areaM2, quote.areaM2);
  assert.equal(meterQuote.total, quote.total);
});

test('normalizes print pricing JSON and rejects incomplete tariffs or invalid banner areas', () => {
  assert.deepEqual(parsePrintPricing(JSON.stringify(posterPricing), 'POSTER'), posterPricing);
  assert.throws(() => parsePrintPricing({ poster_rates: {} }, 'POSTER'), (error) => error.status === 400);
  assert.throws(() => calculatePrintOrder({
    printType: 'BANNER',
    pricing: { rate_per_m2: 50000, design_fee: 0 },
    spec: { width: 10000, height: 10000, unit: 'cm' },
    quantity: 1,
  }), (error) => error.status === 400);
  assert.throws(() => calculatePrintOrder({
    printType: 'POSTER',
    pricing: {
      poster_rates: {
        A4: { HVS: Number.MAX_SAFE_INTEGER, ART_PAPER: 1 },
        A3: { HVS: 1, ART_PAPER: 1 },
      },
      design_fee: 0,
    },
    spec: { size: 'A4', paper: 'HVS', needs_design: false },
    quantity: 2,
  }), (error) => error.status === 400);
});
