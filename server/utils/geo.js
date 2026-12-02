const EARTH_RADIUS_KM = 6371;
// Approximate offline bounds for the Bangka and Belitung islands.
const BABEL_BOUNDS = [
  { south: -3.35, north: -1.15, west: 105, east: 107.55 },
  { south: -3.8, north: -2.2, west: 107.1, east: 108.8 },
];
const DELIVERY_RATES = {
  BANGKA_BELITUNG: { base: 5000, perKm: 2000, cap: 30000 },
  OUTSIDE_BANGKA_BELITUNG: { base: 10000, perKm: 3000, cap: 50000 },
};

export function distanceInKm(start, end) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(Number(end.lat) - Number(start.lat));
  const longitudeDelta = radians(Number(end.lng) - Number(start.lng));
  const value = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(Number(start.lat))) * Math.cos(radians(Number(end.lat)))
      * Math.sin(longitudeDelta / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export function pointInPolygon(point, polygon) {
  if (!point || !Array.isArray(polygon) || polygon.length < 3) return false;
  const x = Number(point.lng);
  const y = Number(point.lat);
  let inside = false;
  for (let current = 0, previous = polygon.length - 1; current < polygon.length; previous = current, current += 1) {
    const currentPoint = polygon[current];
    const previousPoint = polygon[previous];
    const currentX = Number(currentPoint.lng);
    const currentY = Number(currentPoint.lat);
    const previousX = Number(previousPoint.lng);
    const previousY = Number(previousPoint.lat);
    const cross = (x - currentX) * (previousY - currentY) - (y - currentY) * (previousX - currentX);
    if (Math.abs(cross) < 1e-10
      && x >= Math.min(currentX, previousX) && x <= Math.max(currentX, previousX)
      && y >= Math.min(currentY, previousY) && y <= Math.max(currentY, previousY)) return true;
    const intersects = ((currentY > y) !== (previousY > y))
      && x < ((previousX - currentX) * (y - currentY)) / (previousY - currentY) + currentX;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function isInsideBangkaBelitung(point) {
  return BABEL_BOUNDS.some(({ south, north, west, east }) => (
    Number(point?.lat) >= south && Number(point?.lat) <= north
    && Number(point?.lng) >= west && Number(point?.lng) <= east
  ));
}

export function calculateDeliveryQuote(studioLocation, location, serviceArea) {
  const distance = distanceInKm(studioLocation, location);
  const isCovered = pointInPolygon(location, serviceArea || []);
  const inBangkaBelitung = isInsideBangkaBelitung(location);
  const zone = isCovered ? 'STUDIO_AREA'
    : inBangkaBelitung ? 'BANGKA_BELITUNG' : 'OUTSIDE_BANGKA_BELITUNG';
  const rate = DELIVERY_RATES[zone];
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
