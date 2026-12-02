import { HttpError } from './http.js';

const posterSizes = ['A4', 'A3'];
const posterPapers = ['HVS', 'ART_PAPER'];
const printModes = ['DESIGN_PRINT', 'PRINT_ONLY'];

export function parsePrintType(value) {
  const printType = value === undefined || value === null || value === '' ? 'NONE' : value;
  if (!['NONE', 'POSTER', 'BANNER', 'SABLON'].includes(printType)) {
    throw new HttpError(400, 'Nilai print_type tidak valid.');
  }
  return printType;
}

function readObject(value) {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      throw new HttpError(400, 'Konfigurasi tarif cetak tidak valid.');
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'Konfigurasi tarif cetak tidak valid.');
  }
  return value;
}

function readRate(value, field, { allowZero = false } = {}) {
  const rate = Number(value);
  if (!Number.isSafeInteger(rate) || rate < (allowZero ? 0 : 1)) {
    throw new HttpError(400, `${field} harus berupa bilangan bulat ${allowZero ? 'nol atau lebih' : 'lebih dari nol'}.`);
  }
  return rate;
}

function parsePosterRates(value, field) {
  const rates = readObject(value);
  return Object.fromEntries(posterSizes.map((size) => [
    size,
    Object.fromEntries(posterPapers.map((paper) => [
      paper,
      readRate(rates[size]?.[paper], `${field} ${size} ${paper}`),
    ])),
  ]));
}

export function parsePrintPricing(value, printType) {
  if (printType === 'NONE') return null;
  const pricing = readObject(value);
  const designFee = pricing.design_fee === undefined ? 0 : readRate(pricing.design_fee, 'Biaya desain', { allowZero: true });

  if (printType === 'POSTER') {
    const posterRates = parsePosterRates(pricing.poster_rates, 'Tarif poster');
    const printOnlyRates = parsePosterRates(
      pricing.print_only_poster_rates || posterRates,
      'Tarif print-only poster',
    );
    return {
      poster_rates: posterRates,
      print_only_poster_rates: printOnlyRates,
      design_fee: designFee,
    };
  }

  if (printType === 'BANNER') {
    return {
      rate_per_m2: readRate(pricing.rate_per_m2, 'Tarif banner per m²'),
      print_only_rate_per_m2: pricing.print_only_rate_per_m2 === undefined
        ? 25000
        : readRate(pricing.print_only_rate_per_m2, 'Tarif print-only banner per m²'),
      design_fee: designFee,
    };
  }

  if (printType === 'SABLON') {
    return {
      print_only_unit_price: pricing.print_only_unit_price === undefined
        ? 45000
        : readRate(pricing.print_only_unit_price, 'Tarif print-only sablon per kaos'),
      design_fee: designFee,
    };
  }

  throw new HttpError(400, 'Jenis layanan cetak tidak valid.');
}

function validateQuantity(quantity) {
  const units = Number(quantity);
  if (!Number.isSafeInteger(units) || units < 1 || units > 500) {
    throw new HttpError(400, 'Jumlah cetak harus antara 1 dan 500.');
  }
  return units;
}

function validatePackageRate(value, field) {
  return readRate(value, field, { allowZero: true });
}

export function calculatePrintOrder({ printType, pricing, spec, quantity, basePrice = 0, printMode = 'DESIGN_PRINT' }) {
  const normalizedPricing = parsePrintPricing(pricing, printType);
  const units = validateQuantity(quantity);
  if (!printModes.includes(printMode)) throw new HttpError(400, 'Mode pemesanan cetak tidak valid.');
  const isPrintOnly = printMode === 'PRINT_ONLY';
  const normalizedSpec = spec && typeof spec === 'object' && !Array.isArray(spec) ? spec : {};

  if (printType === 'POSTER') {
    const { size, paper } = normalizedSpec;
    if (!posterSizes.includes(size) || !posterPapers.includes(paper)) {
      throw new HttpError(400, 'Pilih ukuran poster A4/A3 dan bahan HVS/Art Paper.');
    }
    const unitPrice = isPrintOnly
      ? normalizedPricing.print_only_poster_rates[size][paper]
      : validatePackageRate(basePrice, 'Harga paket desain + cetak');
    const subtotal = unitPrice * units;
    if (!Number.isSafeInteger(subtotal)) throw new HttpError(400, 'Total cetak melebihi batas yang didukung.');
    return {
      printType, printMode, size, paper, unitPrice, subtotal, printSubtotal: subtotal,
      designFee: 0, total: subtotal,
      summary: [
        `Mode: ${isPrintOnly ? 'Cetak saja (desain dari klien)' : 'Desain + cetak'}`,
        `Ukuran: ${size}`,
        `Bahan: ${paper === 'HVS' ? 'Kertas HVS' : 'Art Paper'}`,
        `Tarif per lembar: Rp${unitPrice}`,
        `Jumlah: ${units} lembar`,
        ...(isPrintOnly ? ['Biaya joki desain: Rp0'] : []),
        `Subtotal: Rp${subtotal}`,
      ],
    };
  }

  if (printType === 'BANNER') {
    const { width, height, unit } = normalizedSpec;
    const normalizedWidth = Number(width);
    const normalizedHeight = Number(height);
    if (!Number.isFinite(normalizedWidth) || !Number.isFinite(normalizedHeight)
      || normalizedWidth <= 0 || normalizedHeight <= 0
      || normalizedWidth > 10000 || normalizedHeight > 10000
      || !['cm', 'm'].includes(unit)) {
      throw new HttpError(400, 'Ukuran banner harus berupa lebar dan panjang positif dengan satuan cm atau m.');
    }
    const areaM2 = unit === 'cm'
      ? normalizedWidth * normalizedHeight / 10000
      : normalizedWidth * normalizedHeight;
    if (!Number.isFinite(areaM2) || areaM2 <= 0 || areaM2 > 500) {
      throw new HttpError(400, 'Luas banner harus lebih dari 0 dan maksimal 500 m².');
    }
    const rate = isPrintOnly
      ? normalizedPricing.print_only_rate_per_m2
      : validatePackageRate(basePrice, 'Harga paket desain + cetak per m²');
    const unitPrice = Math.ceil(areaM2 * rate);
    const subtotal = unitPrice * units;
    if (!Number.isSafeInteger(subtotal)) throw new HttpError(400, 'Total cetak melebihi batas yang didukung.');
    const displayWidth = unit === 'cm' ? `${normalizedWidth} cm` : `${normalizedWidth} m`;
    const displayHeight = unit === 'cm' ? `${normalizedHeight} cm` : `${normalizedHeight} m`;
    return {
      printType, printMode, width: normalizedWidth, height: normalizedHeight, unit,
      areaM2, rate, unitPrice, subtotal, printSubtotal: subtotal,
      designFee: 0, total: subtotal,
      summary: [
        `Mode: ${isPrintOnly ? 'Cetak saja (desain dari klien)' : 'Desain + cetak'}`,
        `Dimensi: ${displayWidth} × ${displayHeight}`,
        `Luas: ${areaM2.toLocaleString('id-ID', { maximumFractionDigits: 4 })} m²`,
        `Tarif: Rp${rate}/m²`,
        `Harga per banner: Rp${unitPrice}`,
        `Jumlah: ${units} banner`,
        ...(isPrintOnly ? ['Biaya joki desain: Rp0'] : []),
        `Subtotal: Rp${subtotal}`,
      ],
    };
  }

  if (printType === 'SABLON') {
    const unitPrice = isPrintOnly
      ? normalizedPricing.print_only_unit_price
      : validatePackageRate(basePrice, 'Harga paket desain + sablon per kaos');
    const subtotal = unitPrice * units;
    if (!Number.isSafeInteger(subtotal)) throw new HttpError(400, 'Total sablon melebihi batas yang didukung.');
    return {
      printType, printMode, unitPrice, subtotal, printSubtotal: subtotal,
      designFee: 0, total: subtotal,
      summary: [
        `Mode: ${isPrintOnly ? 'Cetak saja (desain dari klien)' : 'Desain + sablon'}`,
        `Tarif per kaos: Rp${unitPrice}`,
        `Jumlah: ${units} kaos`,
        ...(isPrintOnly ? ['Biaya joki desain: Rp0'] : []),
        `Subtotal: Rp${subtotal}`,
      ],
    };
  }

  throw new HttpError(400, 'Jenis layanan cetak tidak valid.');
}

export function createPrintBrief(brief, quote, printMode = 'DESIGN_PRINT', designAsset = {}) {
  const lines = [
    `[MODE: ${printMode === 'PRINT_ONLY' ? 'PRINT_ONLY / DESAIN_CLIENT' : 'DESIGN_PRINT / JOKI_DESAIN'}]`,
    '[SPESIFIKASI CETAK]',
    ...quote.summary,
  ];
  if (designAsset.fileUrl) lines.push(`[FILE_DESAIN_CLIENT: ${designAsset.fileUrl}]`);
  if (designAsset.link) lines.push(`[LINK_DESAIN_CLIENT: ${designAsset.link}]`);
  lines.push('', `Catatan: ${brief.trim()}`);
  return lines.join('\n');
}
