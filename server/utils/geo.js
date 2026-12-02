const EARTH_RADIUS_KM = 6371;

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

export function estimateDeliveryFee(distance, deliveryType) {
  const baseFee = deliveryType === 'JEMPUT' ? 10000 : 8000;
  return Math.ceil(Math.max(0, Number(distance) - 1) * 2.5) * 1000 + baseFee;
}
