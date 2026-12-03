export const formatRupiah = (amount) => new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
}).format(amount || 0);

export const formatDate = (value, options = { day: 'numeric', month: 'short', year: 'numeric' }) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('id-ID', options).format(new Date(value));
};

const statusLabels = {
  CANCEL_REQUESTED: 'Menunggu Persetujuan Pembatalan',
  CANCELLED: 'Dibatalkan',
  PENDING_APPROVAL: 'Menunggu Persetujuan Admin',
  APPROVED: 'Pembatalan Disetujui',
  REJECTED: 'Pembatalan Ditolak',
  NONE: 'Tidak Ada Pengajuan',
};

export const humanizeEnum = (value = '') => statusLabels[value]
  || value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

export const getStatusTone = (status) => {
  const tones = {
    PENDING: 'amber', PROCESS: 'blue', REVISION: 'violet', DONE: 'green',
    CANCEL_REQUESTED: 'amber', PENDING_APPROVAL: 'amber', APPROVED: 'green',
    CANCELLED: 'red', REJECTED: 'red',
    OPEN: 'violet', PAID: 'green', FAILED: 'red', ON_THE_WAY: 'blue',
  };
  return tones[status] || 'gray';
};
