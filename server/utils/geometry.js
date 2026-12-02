import { HttpError } from './http.js';

function isCoordinatePair(value) {
  return Array.isArray(value) && value.length >= 2
    && Number.isFinite(Number(value[0])) && Number.isFinite(Number(value[1]));
}

function coordinatesToLocation(type, coordinates) {
  if (type === 'Point' && isCoordinatePair(coordinates)) {
    return { lat: Number(coordinates[1]), lng: Number(coordinates[0]) };
  }
  if (type === 'Polygon' && Array.isArray(coordinates) && Array.isArray(coordinates[0])) {
    return coordinates[0].map(([lng, lat]) => ({ lat: Number(lat), lng: Number(lng) }));
  }
  throw new Error(`Tipe geometri atau koordinat tidak didukung: ${type}`);
}

function readWkbAt(buffer, offset) {
  if (buffer.length < offset + 5) throw new Error('Data WKB tidak lengkap.');

  const littleEndian = buffer[offset] === 1;
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const readUint32 = (position) => view.getUint32(position, littleEndian);
  const byteOrder = buffer[offset];
  if (byteOrder !== 0 && byteOrder !== 1) throw new Error('Urutan byte WKB tidak valid.');
  const type = readUint32(offset + 1);
  let cursor = offset + 5;
  const readPoint = () => {
    if (cursor + 16 > buffer.length) throw new Error('Koordinat WKB tidak lengkap.');
    const x = view.getFloat64(cursor, littleEndian);
    const y = view.getFloat64(cursor + 8, littleEndian);
    cursor += 16;
    return [x, y];
  };

  if (type === 1) {
    const coordinates = readPoint();
    if (cursor !== buffer.length) throw new Error('Data WKB Point memiliki panjang tidak valid.');
    return { type: 'Point', coordinates };
  }
  if (type === 3) {
    const ringCount = readUint32(cursor);
    cursor += 4;
    const rings = [];
    for (let ringIndex = 0; ringIndex < ringCount; ringIndex += 1) {
      if (cursor + 4 > buffer.length) throw new Error('Ring WKB tidak lengkap.');
      const pointCount = readUint32(cursor);
      cursor += 4;
      const ring = [];
      for (let pointIndex = 0; pointIndex < pointCount; pointIndex += 1) {
        ring.push(readPoint());
      }
      rings.push(ring);
    }
    if (cursor !== buffer.length) throw new Error('Data WKB Polygon memiliki panjang tidak valid.');
    return { type: 'Polygon', coordinates: rings };
  }
  throw new Error(`Tipe geometri WKB tidak didukung: ${type}`);
}

function readWkb(buffer) {
  for (const offset of [0, 4]) {
    try {
      return readWkbAt(buffer, offset);
    } catch (error) {
      if (offset === 4) throw error;
    }
  }
  throw new Error('Data WKB tidak valid.');
}

export function decodeGeometry(value) {
  if (value === null || value === undefined || value === '') return null;
  let geometry;
  if (Buffer.isBuffer(value)) {
    geometry = readWkb(value);
  } else if (typeof value === 'string') {
    geometry = JSON.parse(value);
  } else {
    geometry = value;
  }
  return coordinatesToLocation(geometry.type, geometry.coordinates);
}

export function isValidLocation(location) {
  return location !== null && typeof location === 'object'
    && Number.isFinite(Number(location.lat)) && Number.isFinite(Number(location.lng))
    && Math.abs(Number(location.lat)) <= 90 && Math.abs(Number(location.lng)) <= 180;
}

export function pointToWkt(location, fieldName = 'location') {
  if (!isValidLocation(location)) throw new HttpError(400, `Titik ${fieldName} tidak valid.`);
  return `POINT(${Number(location.lng)} ${Number(location.lat)})`;
}

function polygonCoordinates(serviceArea) {
  if (serviceArea && serviceArea.type === 'Polygon') return serviceArea.coordinates?.[0];
  return serviceArea;
}

export function polygonToWkt(serviceArea, fieldName = 'service_area') {
  const ring = polygonCoordinates(serviceArea);
  if (!Array.isArray(ring) || ring.length < 3) {
    throw new HttpError(400, `Polygon ${fieldName} tidak valid.`);
  }
  const points = ring.map((point) => {
    if (Array.isArray(point) && isCoordinatePair(point)) {
      const [lng, lat] = point.map(Number);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return [lng, lat];
    } else if (isValidLocation(point)) {
      return [Number(point.lng), Number(point.lat)];
    }
    throw new HttpError(400, `Koordinat polygon ${fieldName} tidak valid.`);
  });
  const first = points[0];
  const last = points[points.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) points.push(first);
  if (points.length < 4) throw new HttpError(400, `Polygon ${fieldName} tidak valid.`);
  return `POLYGON((${points.map(([lng, lat]) => `${lng} ${lat}`).join(', ')}))`;
}
