import { HttpError } from './http.js';

const posterSizes = ['A4', 'A3'];
const posterPapers = ['HVS', 'ART_PAPER'];
const printTypes = ['NONE', 'POSTER', 'BANNER'];

function positivePrice(value, field, { allowZero = false } = {}) {
  const price = Number(value);
  if (!Number.isSafeInteger(price) || (allowZero ? price < 0 : price <= 0)) {
    throw new HttpError(400, `${field} harus berupa harga ${allowZero ? 'nol atau lebih' : 'positif'} dalam Rupiah.`);
  }
  return price;
}

export function parsePrintType(value = 'NONE') {
  const printType = String(value).toUpperCase();
  if (!printTypes.includes(printType)) {
    throw new HttpError(400, 'print_type harus bernilai NONE, POSTER, atau BANNER.');
  }
  return printType;
}

export function parsePrintPricing(value, printType) {
  if (printType === 'NONE') return null;
  let pricing = value;
  if (typeof pricing === 'string') {
    try {
      pricing = JSON.parse(pricing);
    } catch {
      throw new HttpError(400, 'print_pricing harus berupa konfigurasi JSON yang valid.');
    }
  }
  if (!pricing || typeof pricing !== 'object' || Array.isArray(pricing)) {
    throw new HttpError(400, 'print_pricing wajib diisi untuk layanan cetak.');
  }
  const designFee = positivePrice(pricing.design_fee ?? 0, 'design_fee', { allowZero: true });

  if (printType === 'POSTER') {
    const rates = pricing.poster_rates;
    const posterRates = {};
    for (const size of posterSizes) {
      if (!rates?.[size] || typeof rates[size] !== 'object') {
        throw new HttpError(400, `Tarif poster ukuran ${size} wajib diisi.`);
      }
      posterRates[size] = {};
      for (const paper of posterPapers) {
        posterRates[size][paper] = positivePrice(rates[size][paper], `poster_rates.${size}.${paper}`);
      }
    }
    return { poster_rates: posterRates, design_fee: designFee };
  }

  return {
    rate_per_m2: positivePrice(pricing.rate_per_m2, 'rate_per_m2'),
    design_fee: designFee,
  };
}

function parseBoolean(value, field) {
  if (value === true || value === 1 || value === '1') return true;
  if (value === false || value === 0 || value === '0') return false;
  throw new HttpError(400, `${field} harus bernilai true atau false.`);
}

function formatCurrency(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatNumber(value) {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value);
}

export function calculatePrintOrder({ printType, pricing, spec, quantity, basePrice }) {
  if (printType === 'NONE') return null;
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    throw new HttpError(400, 'Spesifikasi cetak wajib diisi.');
  }
  const units = Number(quantity);
  if (!Number.isSafeInteger(units) || units < 1 || units > 500) {
    throw new HttpError(400, 'Jumlah cetak harus antara 1 dan 500.');
  }
  const config = parsePrintPricing(pricing, printType);

  if (printType === 'POSTER') {
    const { size, paper } = spec;
    if (!posterSizes.includes(size) || !posterPapers.includes(paper)) {
      throw new HttpError(400, 'Pilih ukuran poster A4/A3 dan bahan HVS/ART_PAPER.');
    }
    const needsDesign = parseBoolean(spec.needs_design ?? false, 'needs_design');
    const unitPrice = config.poster_rates[size][paper];
    const subtotal = unitPrice * units;
    const designFee = needsDesign ? config.design_fee : 0;
    if (!Number.isSafeInteger(subtotal) || !Number.isSafeInteger(subtotal + designFee)) {
      throw new HttpError(400, 'Total harga poster terlalu besar.');
    }
    return {
      printType,
      needsDesign,
      unitPrice,
      subtotal,
      designFee,
      total: subtotal + designFee,
      summary: [
        'Jenis cetak: Print Poster',
        `Ukuran: ${size}${size === 'A4' ? ' (21 x 29,7 cm)' : ' (29,7 x 42 cm)'}`,
        `Bahan: ${paper === 'HVS' ? 'Kertas HVS' : 'Art Paper'}`,
        `Tarif: ${formatCurrency(unitPrice)} per lembar`,
        `Jumlah: ${units} lembar`,
        `Subtotal cetak: ${formatCurrency(subtotal)}`,
        `Desain baru: ${needsDesign ? formatCurrency(designFee) : 'Tidak'}`,
        `Subtotal cetak dan desain: ${formatCurrency(subtotal + designFee)}`,
      ],
    };
  }

  if (printType === 'BANNER') {
    const width = Number(spec.width);
    const height = Number(spec.height);
    const unit = spec.unit;
    const minDimension = unit === 'm' ? 0.01 : 1;
    const maxDimension = unit === 'm' ? 100 : 10000;
    if (!Number.isFinite(width) || !Number.isFinite(height)
      || width < minDimension || height < minDimension
      || width > maxDimension || height > maxDimension
      || !['cm', 'm'].includes(unit)) {
      throw new HttpError(400, 'Dimensi banner harus antara 1 cm dan 100 m.');
    }
    const areaM2 = unit === 'cm' ? (width * height) / 10000 : width * height;
    if (!Number.isFinite(areaM2) || areaM2 <= 0 || areaM2 > 1000) {
      throw new HttpError(400, 'Luas banner maksimal 1.000 m².');
    }
    const needsDesign = parseBoolean(spec.needs_design ?? false, 'needs_design');
    const unitPrice = Math.ceil(areaM2 * config.rate_per_m2);
    const subtotal = unitPrice * units;
    const designFee = needsDesign ? config.design_fee : 0;
    if (!Number.isSafeInteger(unitPrice) || !Number.isSafeInteger(subtotal)
      || !Number.isSafeInteger(subtotal + designFee)) {
      throw new HttpError(400, 'Total harga banner terlalu besar.');
    }
    return {
      printType,
      needsDesign,
      width,
      height,
      unit,
      areaM2,
      rate: config.rate_per_m2,
      unitPrice,
      subtotal,
      designFee,
      total: subtotal + designFee,
      summary: [
        'Jenis cetak: Cetak Banner Custom',
        `Dimensi: ${formatNumber(width)} x ${formatNumber(height)} ${unit}`,
        `Luas: ${formatNumber(areaM2)} m²`,
        `Tarif: ${formatCurrency(config.rate_per_m2)} per m²`,
        `Tarif per banner: ${formatCurrency(unitPrice)}`,
        `Jumlah: ${units} banner`,
        `Subtotal cetak: ${formatCurrency(subtotal)}`,
        `Desain baru: ${needsDesign ? formatCurrency(designFee) : 'Tidak'}`,
        `Subtotal cetak dan desain: ${formatCurrency(subtotal + designFee)}`,
      ],
    };
  }

  throw new HttpError(400, 'Jenis layanan cetak tidak didukung.');
}

export function createPrintBrief(note, quote) {
  return [
    '[SPESIFIKASI CETAK]',
    ...quote.summary,
    '',
    'Catatan klien:',
    note.trim(),
  ].join('\n');
}
