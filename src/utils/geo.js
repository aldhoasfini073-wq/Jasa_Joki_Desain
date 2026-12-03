const radians = (degrees) => (degrees * Math.PI) / 180;
export const pangkalpinangLocation = Object.freeze({ lat: -2.1291, lng: 106.1138 });

export function normalizeMapLocation(value, fallback = pangkalpinangLocation) {
  let location = value;
  if (typeof value === 'string') {
    const match = value.match(/^\s*POINT\s*\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)\s*$/i);
    if (match) location = { lng: Number(match[1]), lat: Number(match[2]) };
    else {
      try {
        location = JSON.parse(value);
      } catch {
        return fallback;
      }
    }
  }
  if (Array.isArray(location)) location = { lng: location[0], lat: location[1] };
  if (location?.type === 'Point' && Array.isArray(location.coordinates)) {
    location = { lng: location.coordinates[0], lat: location.coordinates[1] };
  }
  const lat = Number(location?.lat);
  const lng = Number(location?.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    return { lat, lng };
  }
  return fallback;
}

// Approximate offline bounds for the Bangka and Belitung islands.
const babelBounds = [
  { south: -3.35, north: -1.15, west: 105, east: 107.55 },
  { south: -3.8, north: -2.2, west: 107.1, east: 108.8 },
];
const deliveryRates = {
  BANGKA_BELITUNG: { base: 5000, perKm: 2000, cap: 30000 },
  OUTSIDE_BANGKA_BELITUNG: { base: 10000, perKm: 3000, cap: 50000 },
};

export function distanceInKm(start, end) {
  const earthRadius = 6371;
  const latDelta = radians(end.lat - start.lat);
  const lngDelta = radians(end.lng - start.lng);
  const value = Math.sin(latDelta / 2) ** 2
    + Math.cos(radians(start.lat)) * Math.cos(radians(end.lat)) * Math.sin(lngDelta / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export function isInsidePolygon(point, polygon) {
  if (!point || !Array.isArray(polygon) || polygon.length < 3) return false;
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const currentPoint = polygon[index];
    const previousPoint = polygon[previous];
    const cross = (point.lng - currentPoint.lng) * (previousPoint.lat - currentPoint.lat)
      - (point.lat - currentPoint.lat) * (previousPoint.lng - currentPoint.lng);
    if (Math.abs(cross) < 1e-10
      && point.lng >= Math.min(currentPoint.lng, previousPoint.lng)
      && point.lng <= Math.max(currentPoint.lng, previousPoint.lng)
      && point.lat >= Math.min(currentPoint.lat, previousPoint.lat)
      && point.lat <= Math.max(currentPoint.lat, previousPoint.lat)) return true;
    const crosses = ((currentPoint.lng > point.lng) !== (previousPoint.lng > point.lng))
      && (point.lat < ((previousPoint.lat - currentPoint.lat) * (point.lng - currentPoint.lng))
        / (previousPoint.lng - currentPoint.lng) + currentPoint.lat);
    if (crosses) inside = !inside;
  }
  return inside;
}

export function isInsideBangkaBelitung(point) {
  return babelBounds.some(({ south, north, west, east }) => (
    point.lat >= south && point.lat <= north && point.lng >= west && point.lng <= east
  ));
}

export function calculateDeliveryQuote(studioLocation, location, serviceArea) {
  const distance = distanceInKm(studioLocation, location);
  const isCovered = isInsidePolygon(location, serviceArea || []);
  const inBangkaBelitung = isInsideBangkaBelitung(location);
  const zone = isCovered ? 'STUDIO_AREA'
    : inBangkaBelitung ? 'BANGKA_BELITUNG' : 'OUTSIDE_BANGKA_BELITUNG';
  const rate = deliveryRates[zone];
  const cap = rate?.cap || 0;
  const fee = rate ? Math.min(cap, Math.round(rate.base + distance * rate.perKm)) : 0;
  const zoneLabel = zone === 'STUDIO_AREA'
    ? 'Gratis Ongkir (Dalam Area Studio)'
    : zone === 'BANGKA_BELITUNG'
      ? 'Dalam Bangka Belitung (Maks. Rp 30.000)'
      : 'Luar Bangka Belitung (Maks. Rp 50.000)';

  return {
    zone,
    zone_label: zoneLabel,
    distance_km: Number(distance.toFixed(2)),
    fee: Number(fee.toFixed(2)),
    fee_cap: Number(cap.toFixed(2)),
    is_covered: isCovered,
  };
}

export function toMapPosition(point) {
  return {
    x: 8 + ((point.lng - 106.045) / 0.145) * 84,
    y: 8 + ((-2.045 - point.lat) / 0.14) * 84,
  };
}

export function fromMapPosition(xPercent, yPercent) {
  return {
    lng: 106.045 + ((xPercent - 8) / 84) * 0.145,
    lat: -2.045 - ((yPercent - 8) / 84) * 0.14,
  };
}
