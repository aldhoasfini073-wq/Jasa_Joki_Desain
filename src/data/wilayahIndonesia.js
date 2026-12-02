const provinceData = [
  ['11', 'Aceh', -5.55, 95.32],
  ['51', 'Bali', -8.65, 115.22],
  ['36', 'Banten', -6.12, 106.15],
  ['17', 'Bengkulu', -3.8, 102.27],
  ['34', 'DI Yogyakarta', -7.8, 110.37],
  ['31', 'DKI Jakarta', -6.2, 106.82],
  ['75', 'Gorontalo', 0.54, 123.06],
  ['15', 'Jambi', -1.61, 103.61],
  ['32', 'Jawa Barat', -6.91, 107.61],
  ['33', 'Jawa Tengah', -6.99, 110.42],
  ['35', 'Jawa Timur', -7.25, 112.75],
  ['61', 'Kalimantan Barat', -0.02, 109.34],
  ['63', 'Kalimantan Selatan', -3.32, 114.59],
  ['64', 'Kalimantan Timur', -0.5, 117.15],
  ['62', 'Kalimantan Tengah', -2.21, 113.92],
  ['65', 'Kalimantan Utara', 3.3, 117.63],
  ['19', 'Kepulauan Bangka Belitung', -2.13, 106.11],
  ['21', 'Kepulauan Riau', 1.08, 104.03],
  ['18', 'Lampung', -5.43, 105.26],
  ['81', 'Maluku', -3.7, 128.18],
  ['82', 'Maluku Utara', 0.79, 127.38],
  ['52', 'Nusa Tenggara Barat', -8.58, 116.1],
  ['53', 'Nusa Tenggara Timur', -10.18, 123.61],
  ['papua', 'Papua', -2.53, 140.72, '94'],
  ['papua-pegunungan', 'Papua Pegunungan', -4.08, 138.95, null],
  ['papua-barat-daya', 'Papua Barat Daya', -0.88, 131.25, null],
  ['papua-selatan', 'Papua Selatan', -8.49, 140.4, null],
  ['papua-tengah', 'Papua Tengah', -3.97, 136.37, null],
  ['papua-barat', 'Papua Barat', -0.86, 134.06, '91'],
  ['14', 'Riau', 0.51, 101.45],
  ['76', 'Sulawesi Barat', -2.67, 118.89],
  ['73', 'Sulawesi Selatan', -5.15, 119.43],
  ['72', 'Sulawesi Tengah', -0.9, 119.87],
  ['74', 'Sulawesi Tenggara', -3.99, 122.51],
  ['71', 'Sulawesi Utara', 1.49, 124.85],
  ['13', 'Sumatera Barat', -0.95, 100.35],
  ['16', 'Sumatera Selatan', -2.99, 104.76],
  ['12', 'Sumatera Utara', 3.59, 98.67],
];

export const provinces = provinceData
  .map(([id, name, lat, lng, apiId = id]) => ({ id, name, apiId, center: { lat, lng } }))
  .sort((left, right) => left.name.localeCompare(right.name, 'id'));

export const bangkaBelitungRegencies = [
  { id: '1901', name: 'Kabupaten Bangka', center: { lat: -1.9, lng: 105.9 } },
  { id: '1903', name: 'Kabupaten Bangka Barat', center: { lat: -2.05, lng: 105.4 } },
  { id: '1905', name: 'Kabupaten Bangka Selatan', center: { lat: -2.8, lng: 106.6 } },
  { id: '1904', name: 'Kabupaten Bangka Tengah', center: { lat: -2.35, lng: 106.1 } },
  { id: '1902', name: 'Kabupaten Belitung', center: { lat: -2.87, lng: 107.95 } },
  { id: '1906', name: 'Kabupaten Belitung Timur', center: { lat: -2.95, lng: 108.1 } },
  { id: '1971', name: 'Kota Pangkal Pinang', center: { lat: -2.13, lng: 106.11 } },
].sort((left, right) => left.name.localeCompare(right.name, 'id'));

export const pangkalpinangDistricts = [
  { id: '1971020', name: 'Bukit Intan', center: { lat: -2.15, lng: 106.11 }, postalCodes: [] },
  { id: '1971031', name: 'Gabek', center: { lat: -2.09, lng: 106.11 }, postalCodes: [] },
  { id: '1971041', name: 'Gerunggang', center: { lat: -2.09, lng: 106.12 }, postalCodes: [] },
  { id: '1971021', name: 'Girimaya', center: { lat: -2.15, lng: 106.09 }, postalCodes: [] },
  { id: '1971030', name: 'Pangkal Balam', center: { lat: -2.1, lng: 106.08 }, postalCodes: [] },
  { id: '1971010', name: 'Rangkui', center: { lat: -2.13, lng: 106.1 }, postalCodes: [] },
  { id: '1971040', name: 'Taman Sari', center: { lat: -2.12, lng: 106.1 }, postalCodes: ['33121', '33122', '33123', '33126', '33127'] },
].sort((left, right) => left.name.localeCompare(right.name, 'id'));

const apiCache = new Map();
const apiBase = 'https://www.emsifa.com/api-wilayah-indonesia/api';

async function fetchRegionList(path) {
  if (!apiCache.has(path)) {
    apiCache.set(path, fetch(`${apiBase}/${path}.json`)
      .then((response) => {
        if (!response.ok) throw new Error('Daftar wilayah belum dapat dimuat.');
        return response.json();
      })
      .then((rows) => rows.map((row) => ({ id: row.id, name: toTitleCase(row.name) }))
        .sort((left, right) => left.name.localeCompare(right.name, 'id')))
      .catch((error) => {
        apiCache.delete(path);
        throw error;
      }));
  }
  return apiCache.get(path);
}

function toTitleCase(value) {
  return value.toLocaleLowerCase('id').replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toLocaleUpperCase('id'));
}

export async function loadRegencies(provinceId) {
  if (String(provinceId) === '19') return bangkaBelitungRegencies;
  const province = provinces.find((item) => item.id === String(provinceId));
  if (!province?.apiId) throw new Error('Daftar wilayah provinsi ini belum tersedia secara daring.');
  return fetchRegionList(`regencies/${encodeURIComponent(province.apiId)}`);
}

export async function loadDistricts(regencyId) {
  if (String(regencyId) === '1971') return pangkalpinangDistricts;
  return fetchRegionList(`districts/${encodeURIComponent(regencyId)}`);
}

export function getPostalCodes(districtId) {
  return pangkalpinangDistricts.find((district) => district.id === String(districtId))?.postalCodes || [];
}
