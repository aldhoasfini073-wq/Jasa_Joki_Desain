export async function searchMapLocation(query) {
  const trimmedQuery = String(query || '').trim();
  if (trimmedQuery.length < 3) throw new Error('Ketik minimal 3 karakter untuk mencari lokasi.');
  const params = new URLSearchParams({
    q: `${trimmedQuery}, Indonesia`,
    format: 'jsonv2',
    countrycodes: 'id',
    limit: '1',
  });
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: { 'Accept-Language': 'id' },
  });
  if (!response.ok) throw new Error('Pencarian lokasi belum tersedia. Coba pilih titik langsung di peta.');
  const results = await response.json();
  if (!results.length) throw new Error('Lokasi tidak ditemukan. Coba kata kunci jalan atau nama tempat.');
  return {
    location: { lat: Number(results[0].lat), lng: Number(results[0].lon) },
    displayName: results[0].display_name,
  };
}
