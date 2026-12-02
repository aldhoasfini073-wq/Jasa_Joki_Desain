export const printTypes = ['NONE', 'POSTER', 'BANNER'];
export const posterSizes = ['A4', 'A3'];
export const posterPapers = ['HVS', 'ART_PAPER'];

export const defaultPosterPricing = {
  poster_rates: {
    A4: { HVS: 3000, ART_PAPER: 6000 },
    A3: { HVS: 6000, ART_PAPER: 12000 },
  },
  design_fee: 0,
};

export const defaultBannerPricing = {
  rate_per_m2: 50000,
  design_fee: 0,
};

function readObject(value) {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  }
  return value && typeof value === 'object' ? value : {};
}

export function getPrintPricing(value, printType, fallbackDesignFee = 0) {
  const saved = readObject(value);
  const designFee = Number.isFinite(Number(saved.design_fee)) ? Number(saved.design_fee) : fallbackDesignFee;
  if (printType === 'POSTER') {
    const posterRates = saved.poster_rates || {};
    return {
      poster_rates: Object.fromEntries(posterSizes.map((size) => [
        size,
        Object.fromEntries(posterPapers.map((paper) => [
          paper,
          Number(posterRates[size]?.[paper]) || defaultPosterPricing.poster_rates[size][paper],
        ])),
      ])),
      design_fee: designFee,
    };
  }
  if (printType === 'BANNER') {
    return {
      rate_per_m2: Number(saved.rate_per_m2) || defaultBannerPricing.rate_per_m2,
      design_fee: designFee,
    };
  }
  return null;
}

export function calculatePrintQuote(printType, pricing, spec, quantity, basePrice = 0) {
  const units = Number(quantity);
  if (!Number.isSafeInteger(units) || units < 1 || !pricing || !spec) return null;

  if (printType === 'POSTER') {
    const unitPrice = Number(pricing.poster_rates?.[spec.size]?.[spec.paper]);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return null;
    const designFee = spec.needs_design ? Number(pricing.design_fee) : 0;
    const subtotal = unitPrice * units;
    return { unitPrice, subtotal, designFee, total: subtotal + designFee };
  }

  if (printType === 'BANNER') {
    const width = Number(spec.width);
    const height = Number(spec.height);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
    const areaM2 = (spec.unit === 'cm' ? width * height / 10000 : width * height);
    const rate = Number(pricing.rate_per_m2);
    if (!Number.isFinite(areaM2) || areaM2 <= 0 || !Number.isFinite(rate) || rate < 0) return null;
    const unitPrice = Math.ceil(areaM2 * rate);
    const designFee = spec.needs_design ? Number(pricing.design_fee) : 0;
    const subtotal = unitPrice * units;
    return { width, height, unit: spec.unit, areaM2, rate, unitPrice, subtotal, designFee, total: subtotal + designFee };
  }

  return null;
}

export function getPrintStartingPrice(service) {
  if (service.print_type === 'POSTER') {
    const pricing = getPrintPricing(service.print_pricing, 'POSTER', service.base_price);
    return Math.min(...posterSizes.flatMap((size) => posterPapers.map((paper) => pricing.poster_rates[size][paper])));
  }
  if (service.print_type === 'BANNER') {
    return getPrintPricing(service.print_pricing, 'BANNER', service.base_price).rate_per_m2;
  }
  return Number(service.base_price);
}

export function getPrintQuantityLabel(printType, quantity) {
  if (printType === 'POSTER') return `${quantity} lembar`;
  if (printType === 'BANNER') return `${quantity} banner`;
  return `${quantity} item`;
}

export function getPrintBriefSummary(brief = '') {
  if (!brief.startsWith('[SPESIFIKASI CETAK]')) return '';
  return brief.split('\n')
    .filter((line) => /^(Ukuran|Bahan|Dimensi|Luas):/.test(line))
    .join(' · ');
}
