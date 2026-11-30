const radians = (degrees) => (degrees * Math.PI) / 180;

export function distanceInKm(start, end) {
  const earthRadius = 6371;
  const latDelta = radians(end.lat - start.lat);
  const lngDelta = radians(end.lng - start.lng);
  const value = Math.sin(latDelta / 2) ** 2
    + Math.cos(radians(start.lat)) * Math.cos(radians(end.lat)) * Math.sin(lngDelta / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export function isInsidePolygon(point, polygon) {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const currentPoint = polygon[index];
    const previousPoint = polygon[previous];
    const crosses = ((currentPoint.lng > point.lng) !== (previousPoint.lng > point.lng))
      && (point.lat < ((previousPoint.lat - currentPoint.lat) * (point.lng - currentPoint.lng))
        / (previousPoint.lng - currentPoint.lng) + currentPoint.lat);
    if (crosses) inside = !inside;
  }
  return inside;
}

export function estimateDeliveryFee(distance, deliveryType) {
  const baseFee = deliveryType === 'JEMPUT' ? 10000 : 8000;
  return Math.ceil(Math.max(0, distance - 1) * 2500 / 1000) * 1000 + baseFee;
}

export function toMapPosition(point) {
  return {
    x: 8 + ((point.lng - 106.085) / 0.075) * 84,
    y: 8 + ((-2.105 - point.lat) / 0.065) * 84,
  };
}

export function fromMapPosition(xPercent, yPercent) {
  return {
    lng: 106.085 + ((xPercent - 8) / 84) * 0.075,
    lat: -2.105 - ((yPercent - 8) / 84) * 0.065,
  };
}
