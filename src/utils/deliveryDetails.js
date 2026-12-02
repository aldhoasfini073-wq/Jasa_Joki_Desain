export function getDeliveryDetails(brief, fallbackPhone = '') {
  const addressMatch = String(brief || '').match(/\[Alamat (?:Antar|Jemput): ([^\]]+)\]/);
  const addressAndPhone = addressMatch?.[1] || '';
  const phoneMatch = addressAndPhone.match(/\|\s*HP:\s*([^\]]+)$/);
  return {
    address: addressAndPhone.replace(/\s*\|\s*HP:\s*[^\]]+$/, '').trim(),
    phoneNumber: phoneMatch?.[1]?.trim() || fallbackPhone || '',
  };
}
