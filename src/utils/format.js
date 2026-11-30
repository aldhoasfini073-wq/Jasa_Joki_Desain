export const formatRupiah = (amount) => new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
}).format(amount || 0);

export const formatDate = (value, options = { day: 'numeric', month: 'short', year: 'numeric' }) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('id-ID', options).format(new Date(value));
};

export const humanizeEnum = (value = '') => value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

export const getStatusTone = (status) => {
  const tones = {
    PENDING: 'amber', PROCESS: 'blue', REVISION: 'violet', DONE: 'green',
    OPEN: 'violet', PAID: 'green', FAILED: 'red', ON_THE_WAY: 'blue',
  };
  return tones[status] || 'gray';
};
