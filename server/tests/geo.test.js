import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDeliveryQuote, distanceInKm, isInsideBangkaBelitung, pointInPolygon } from '../utils/geo.js';
import { decodeGeometry, pointToWkt, polygonToWkt } from '../utils/geometry.js';

function pointWkb(lng, lat, withSrid = false) {
  const buffer = Buffer.alloc(withSrid ? 25 : 21);
  let offset = 0;
  if (withSrid) offset = 4;
  buffer[offset] = 1;
  buffer.writeUInt32LE(1, offset + 1);
  buffer.writeDoubleLE(lng, offset + 5);
  buffer.writeDoubleLE(lat, offset + 13);
  return buffer;
}

function polygonWkb(ring, withSrid = false) {
  const buffer = Buffer.alloc((withSrid ? 4 : 0) + 9 + 4 + ring.length * 16);
  let offset = withSrid ? 4 : 0;
  buffer[offset] = 1;
  buffer.writeUInt32LE(3, offset + 1);
  buffer.writeUInt32LE(1, offset + 5);
  buffer.writeUInt32LE(ring.length, offset + 9);
  offset += 13;
  ring.forEach(([lng, lat]) => {
    buffer.writeDoubleLE(lng, offset);
    buffer.writeDoubleLE(lat, offset + 8);
    offset += 16;
  });
  return buffer;
}

test('decodes GeoJSON and standard/MySQL-internal WKB points as lat/lng', () => {
  assert.deepEqual(decodeGeometry('{"type":"Point","coordinates":[-2.13,-2.14]}'), {
    lat: -2.14,
    lng: -2.13,
  });
  assert.deepEqual(decodeGeometry(pointWkb(115.8, -2.1)), { lat: -2.1, lng: 115.8 });
  assert.deepEqual(decodeGeometry(pointWkb(115.8, -2.1, true)), { lat: -2.1, lng: 115.8 });
});

test('decodes polygon GeoJSON and MySQL-internal WKB coordinates', () => {
  const ring = [[115, -2], [116, -2], [116, -3], [115, -2]];
  assert.deepEqual(decodeGeometry(JSON.stringify({
    type: 'Polygon',
    coordinates: [ring],
  })), ring.map(([lng, lat]) => ({ lat, lng })));
  assert.deepEqual(decodeGeometry(polygonWkb(ring, true)), ring.map(([lng, lat]) => ({ lat, lng })));
});

test('encodes spatial input with longitude before latitude', () => {
  assert.equal(pointToWkt({ lat: -2.1, lng: 115.8 }), 'POINT(115.8 -2.1)');
  assert.equal(
    polygonToWkt([{ lat: -2, lng: 115 }, { lat: -2, lng: 116 }, { lat: -3, lng: 116 }]),
    'POLYGON((115 -2, 116 -2, 116 -3, 115 -2))',
  );
});

test('calculates free studio-zone delivery and fees capped by geographic zone', () => {
  const area = [
    { lat: -2.2, lng: 106 },
    { lat: -2.2, lng: 106.2 },
    { lat: -2.4, lng: 106.2 },
    { lat: -2.4, lng: 106 },
  ];
  assert.equal(pointInPolygon({ lat: -2.3, lng: 106.1 }, area), true);
  assert.equal(pointInPolygon({ lat: -2.2, lng: 106.1 }, area), true);
  assert.equal(distanceInKm({ lat: 0, lng: 0 }, { lat: 0, lng: 0 }), 0);
  const studio = { lat: -2.3, lng: 106.1 };
  const inside = calculateDeliveryQuote(studio, { lat: -2.3, lng: 106.1 }, area);
  assert.equal(inside.zone, 'STUDIO_AREA');
  assert.equal(inside.fee, 0);
  assert.equal(inside.zone_label, 'Gratis Ongkir (Dalam Area Studio)');

  const babel = calculateDeliveryQuote(studio, { lat: -2.13, lng: 106.4 }, area);
  assert.equal(babel.zone, 'BANGKA_BELITUNG');
  assert.ok(babel.fee > 0 && babel.fee <= 30000);
  assert.equal(isInsideBangkaBelitung({ lat: -2.13, lng: 106.4 }), true);

  const outside = calculateDeliveryQuote(studio, { lat: -6, lng: 106 }, area);
  assert.equal(outside.zone, 'OUTSIDE_BANGKA_BELITUNG');
  assert.equal(outside.fee, 50000);
  assert.equal(isInsideBangkaBelitung({ lat: -6, lng: 106 }), false);
});
