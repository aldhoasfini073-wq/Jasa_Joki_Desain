export function normalizeIndonesianPhone(value) {
  return String(value || '').trim().replace(/[\s()-]/g, '');
}

export function isValidIndonesianPhone(value) {
  const phone = normalizeIndonesianPhone(value);
  const digitCount = phone.replace(/\D/g, '').length;
  return digitCount >= 10 && digitCount <= 15
    && /^(?:08\d{8,13}|\+628\d{7,12})$/.test(phone);
}

export function toWhatsAppUrl(value) {
  const phone = normalizeIndonesianPhone(value);
  if (!isValidIndonesianPhone(phone)) return null;
  const digits = phone.replace(/\D/g, '');
  const international = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${international}`;
}
