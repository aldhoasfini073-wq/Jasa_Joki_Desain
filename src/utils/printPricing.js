export const printTypes = ['NONE', 'POSTER', 'BANNER', 'SABLON'];
export const posterSizes = ['A4', 'A3'];
export const posterPapers = ['HVS', 'ART_PAPER'];
export const printModes = ['DESIGN_PRINT', 'PRINT_ONLY'];

const posterRates = {
  A4: { HVS: 3000, ART_PAPER: 6000 },
  A3: { HVS: 6000, ART_PAPER: 12000 },
};

export const defaultPosterPricing = {
  poster_rates: posterRates,
  print_only_poster_rates: posterRates,
  design_fee: 0,
};

export const defaultBannerPricing = {
  rate_per_m2: 50000,
  print_only_rate_per_m2: 25000,
  design_fee: 0,
};

export const defaultSablonPricing = {
  print_only_unit_price: 45000,
  design_fee: 0,
};

export function getServicePrintType(service) {
  if (service?.print_type === 'NONE' && service.category === 'SABLON') return 'SABLON';
  return service?.print_type || 'NONE';
}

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

function readRate(value, fallback) {
  const rate = Number(value);
  return Number.isSafeInteger(rate) && rate > 0 ? rate : fallback;
}

export function getPrintPricing(value, printType, fallbackDesignFee = 0) {
  const saved = readObject(value);
  const designFee = Number.isSafeInteger(Number(saved.design_fee)) && Number(saved.design_fee) >= 0
    ? Number(saved.design_fee)
    : fallbackDesignFee;
  if (printType === 'POSTER') {
    const posterRatesSaved = saved.poster_rates || {};
    const printOnlySaved = saved.print_only_poster_rates || posterRatesSaved;
    return {
      poster_rates: Object.fromEntries(posterSizes.map((size) => [
        size,
        Object.fromEntries(posterPapers.map((paper) => [
          paper,
          readRate(posterRatesSaved[size]?.[paper], defaultPosterPricing.poster_rates[size][paper]),
        ])),
      ])),
      print_only_poster_rates: Object.fromEntries(posterSizes.map((size) => [
        size,
        Object.fromEntries(posterPapers.map((paper) => [
          paper,
          readRate(printOnlySaved[size]?.[paper], defaultPosterPricing.print_only_poster_rates[size][paper]),
        ])),
      ])),
      design_fee: designFee,
    };
  }
  if (printType === 'BANNER') {
    return {
      rate_per_m2: readRate(saved.rate_per_m2, defaultBannerPricing.rate_per_m2),
      print_only_rate_per_m2: readRate(saved.print_only_rate_per_m2, defaultBannerPricing.print_only_rate_per_m2),
      design_fee: designFee,
    };
  }
  if (printType === 'SABLON') {
    return {
      print_only_unit_price: readRate(saved.print_only_unit_price, defaultSablonPricing.print_only_unit_price),
      design_fee: designFee,
    };
  }
  return null;
}

export function calculatePrintQuote(printType, pricing, spec, quantity, basePrice = 0, printMode = 'DESIGN_PRINT') {
  const units = Number(quantity);
  if (!Number.isSafeInteger(units) || units < 1 || !pricing
    || !printModes.includes(printMode)) return null;
  const isPrintOnly = printMode === 'PRINT_ONLY';

  if (printType === 'POSTER') {
    const unitPrice = Number(isPrintOnly
      ? pricing.print_only_poster_rates?.[spec?.size]?.[spec?.paper]
      : basePrice);
    if (!posterSizes.includes(spec?.size) || !posterPapers.includes(spec?.paper)
      || !Number.isSafeInteger(unitPrice) || unitPrice < 0) return null;
    const subtotal = unitPrice * units;
    if (!Number.isSafeInteger(subtotal)) return null;
    return {
      printType, printMode, unitPrice, subtotal, printSubtotal: subtotal,
      designFee: 0, total: subtotal,
    };
  }

  if (printType === 'BANNER') {
    const width = Number(spec?.width);
    const height = Number(spec?.height);
    const unit = spec?.unit;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0
      || !['cm', 'm'].includes(unit)) return null;
    const areaM2 = unit === 'cm' ? width * height / 10000 : width * height;
    const rate = Number(isPrintOnly ? pricing.print_only_rate_per_m2 : basePrice);
    if (!Number.isFinite(areaM2) || areaM2 <= 0 || !Number.isSafeInteger(rate) || rate < 0) return null;
    const unitPrice = Math.ceil(areaM2 * rate);
    const subtotal = unitPrice * units;
    if (!Number.isSafeInteger(unitPrice) || !Number.isSafeInteger(subtotal)) return null;
    return {
      printType, printMode, width, height, unit, areaM2, rate, unitPrice,
      subtotal, printSubtotal: subtotal, designFee: 0, total: subtotal,
    };
  }

  if (printType === 'SABLON') {
    const unitPrice = Number(isPrintOnly ? pricing.print_only_unit_price : basePrice);
    if (!Number.isSafeInteger(unitPrice) || unitPrice < 0) return null;
    const subtotal = unitPrice * units;
    if (!Number.isSafeInteger(subtotal)) return null;
    return {
      printType, printMode, unitPrice, subtotal, printSubtotal: subtotal,
      designFee: 0, total: subtotal,
    };
  }

  return null;
}

export function getPrintStartingPrice(service) {
  const printType = getServicePrintType(service);
  if (printType === 'POSTER') {
    const pricing = getPrintPricing(service.print_pricing, 'POSTER');
    return Math.min(...posterSizes.flatMap((size) => posterPapers.map((paper) => pricing.print_only_poster_rates[size][paper])));
  }
  if (printType === 'BANNER') {
    return getPrintPricing(service.print_pricing, 'BANNER').print_only_rate_per_m2;
  }
  if (printType === 'SABLON') {
    return getPrintPricing(service.print_pricing, 'SABLON').print_only_unit_price;
  }
  return Number(service.base_price);
}

export function getPrintQuantityLabel(printType, quantity) {
  if (printType === 'POSTER') return `${quantity} lembar`;
  if (printType === 'BANNER') return `${quantity} banner`;
  if (printType === 'SABLON') return `${quantity} kaos`;
  return `${quantity} item`;
}

export function getPrintBriefSummary(brief = '') {
  if (!brief.startsWith('[SPESIFIKASI CETAK]')) return '';
  return brief.split('\n')
    .filter((line) => /^(Ukuran|Bahan|Dimensi|Luas):/.test(line))
    .join(' · ');
}
