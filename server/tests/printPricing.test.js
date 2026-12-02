import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePrintOrder, parsePrintPricing } from '../utils/printPricing.js';

const posterPricing = {
  poster_rates: {
    A4: { HVS: 100000, ART_PAPER: 120000 },
    A3: { HVS: 150000, ART_PAPER: 180000 },
  },
  print_only_poster_rates: {
    A4: { HVS: 3000, ART_PAPER: 6000 },
    A3: { HVS: 6000, ART_PAPER: 12000 },
  },
  design_fee: 45000,
};

test('prices design plus poster printing at the service package price', () => {
  const quote = calculatePrintOrder({
    printType: 'POSTER',
    pricing: posterPricing,
    spec: { size: 'A4', paper: 'HVS' },
    quantity: 3,
    basePrice: 100000,
    printMode: 'DESIGN_PRINT',
  });

  assert.equal(quote.unitPrice, 100000);
  assert.equal(quote.subtotal, 300000);
  assert.equal(quote.designFee, 0);
  assert.match(quote.summary.join('\n'), /Mode: Desain \+ cetak/);
});

test('prices print-only poster orders at pure print rates with zero design fee', () => {
  const quote = calculatePrintOrder({
    printType: 'POSTER',
    pricing: posterPricing,
    spec: { size: 'A4', paper: 'HVS' },
    quantity: 3,
    basePrice: 100000,
    printMode: 'PRINT_ONLY',
  });

  assert.equal(quote.unitPrice, 3000);
  assert.equal(quote.subtotal, 9000);
  assert.equal(quote.designFee, 0);
  assert.match(quote.summary.join('\n'), /Biaya joki desain: Rp0/);
});

test('converts custom banner centimetres to square metres and prices every banner', () => {
  const quote = calculatePrintOrder({
    printType: 'BANNER',
    pricing: { rate_per_m2: 50000, print_only_rate_per_m2: 25000 },
    spec: { width: 120, height: 80, unit: 'cm' },
    quantity: 2,
    basePrice: 50000,
    printMode: 'PRINT_ONLY',
  });

  assert.equal(quote.areaM2, 0.96);
  assert.equal(quote.unitPrice, 24000);
  assert.equal(quote.subtotal, 48000);
  assert.match(quote.summary.join('\n'), /Luas: 0,96 m²/);

  const meterQuote = calculatePrintOrder({
    printType: 'BANNER',
    pricing: { rate_per_m2: 50000, print_only_rate_per_m2: 25000 },
    spec: { width: 1.2, height: 0.8, unit: 'm' },
    quantity: 2,
    basePrice: 50000,
    printMode: 'PRINT_ONLY',
  });
  assert.equal(meterQuote.areaM2, quote.areaM2);
  assert.equal(meterQuote.total, quote.total);
});

test('supports print-only shirt prices and the design plus print package price', () => {
  const pricing = { print_only_unit_price: 45000 };
  const pureQuote = calculatePrintOrder({
    printType: 'SABLON',
    pricing,
    quantity: 4,
    basePrice: 125000,
    printMode: 'PRINT_ONLY',
  });
  const packageQuote = calculatePrintOrder({
    printType: 'SABLON',
    pricing,
    quantity: 4,
    basePrice: 125000,
    printMode: 'DESIGN_PRINT',
  });

  assert.equal(pureQuote.total, 180000);
  assert.equal(packageQuote.total, 500000);
});

test('normalizes print pricing and rejects invalid tariff or dimension values', () => {
  assert.deepEqual(parsePrintPricing(JSON.stringify(posterPricing), 'POSTER'), posterPricing);
  assert.throws(() => parsePrintPricing({ poster_rates: {} }, 'POSTER'), (error) => error.status === 400);
  assert.throws(() => calculatePrintOrder({
    printType: 'BANNER',
    pricing: { rate_per_m2: 50000, print_only_rate_per_m2: 25000 },
    spec: { width: 10000, height: 10000, unit: 'cm' },
    quantity: 1,
    printMode: 'PRINT_ONLY',
  }), (error) => error.status === 400);
  assert.throws(() => calculatePrintOrder({
    printType: 'POSTER',
    pricing: posterPricing,
    spec: { size: 'A4', paper: 'HVS' },
    quantity: 501,
    printMode: 'PRINT_ONLY',
  }), (error) => error.status === 400);
});
