export const initialDatabase = {
  users: [
    { user_id: 1, full_name: 'Nadia Putri', phone_number: '0812-7001-2345', role: 'CLIENT', location: { lat: -2.1312, lng: 106.1168 }, created_at: '2025-01-03T08:30:00' },
    { user_id: 2, full_name: 'Rizky Pratama', phone_number: '0812-7002-3456', role: 'DESIGNER', location: { lat: -2.1282, lng: 106.1092 }, created_at: '2024-12-11T09:00:00' },
    { user_id: 3, full_name: 'Dewi Anggraini', phone_number: '0812-7003-4567', role: 'DESIGNER', location: { lat: -2.1355, lng: 106.1231 }, created_at: '2024-12-13T10:00:00' },
    { user_id: 4, full_name: 'Fajar Saputra', phone_number: '0812-7004-5678', role: 'COURIER', location: { lat: -2.1242, lng: 106.1151 }, created_at: '2024-12-15T10:00:00' },
    { user_id: 5, full_name: 'Admin RuangKarya', phone_number: '0812-7005-6789', role: 'ADMIN', location: { lat: -2.13, lng: 106.12 }, created_at: '2024-11-01T08:00:00' },
  ],
  studios: [
    {
      studio_id: 1, owner_id: 2, studio_name: 'KertasKita Studio', address: 'Jl. Jenderal Sudirman No. 28, Gabek',
      location: { lat: -2.1252, lng: 106.1115 },
      service_area: [{ lat: -2.111, lng: 106.097 }, { lat: -2.111, lng: 106.134 }, { lat: -2.145, lng: 106.134 }, { lat: -2.145, lng: 106.097 }],
      created_at: '2024-10-10T09:00:00',
    },
    {
      studio_id: 2, owner_id: 3, studio_name: 'Bangka Visual Works', address: 'Jl. Depati Hamzah, Semabung Lama',
      location: { lat: -2.139, lng: 106.122 },
      service_area: [{ lat: -2.119, lng: 106.105 }, { lat: -2.119, lng: 106.145 }, { lat: -2.153, lng: 106.145 }, { lat: -2.153, lng: 106.105 }],
      created_at: '2024-11-02T09:00:00',
    },
    {
      studio_id: 3, owner_id: 2, studio_name: 'Cetak Ceria Pangkalpinang', address: 'Jl. Ahmad Yani, Taman Sari',
      location: { lat: -2.1305, lng: 106.105 },
      service_area: [{ lat: -2.111, lng: 106.091 }, { lat: -2.111, lng: 106.126 }, { lat: -2.148, lng: 106.126 }, { lat: -2.148, lng: 106.091 }],
      created_at: '2024-09-18T09:00:00',
    },
  ],
  services: [
    { service_id: 1, studio_id: 1, designer_id: 2, service_name: 'Identitas Logo UMKM', category: 'LOGO', base_price: 350000, estimated_days: 4 },
    { service_id: 2, studio_id: 1, designer_id: 2, service_name: 'Poster Event Kampus', category: 'POSTER', base_price: 175000, estimated_days: 2 },
    { service_id: 3, studio_id: 2, designer_id: 3, service_name: 'Sablon Kaos Custom', category: 'SABLON', base_price: 85000, estimated_days: 5 },
    { service_id: 4, studio_id: 2, designer_id: 3, service_name: 'Paket Konten Instagram', category: 'SOSMED', base_price: 275000, estimated_days: 3 },
    { service_id: 5, studio_id: 3, designer_id: 2, service_name: 'Desain UI/UX Aplikasi', category: 'UI_UX', base_price: 650000, estimated_days: 7 },
    { service_id: 6, studio_id: 3, designer_id: 2, service_name: 'Cetak Poster A3', category: 'POSTER', base_price: 35000, estimated_days: 1 },
  ],
  orders: [
    { order_id: 1001, client_id: 1, service_id: 2, brief: 'Poster untuk acara musik akustik kampus, warna hangat dan nuansa senja.', quantity: 2, deadline: '2025-06-22', total_price: 362000, status: 'PROCESS', created_at: '2025-06-14T10:30:00' },
    { order_id: 1002, client_id: 1, service_id: 3, brief: 'Kaos komunitas lari 20 pcs, sablon satu warna di bagian depan.', quantity: 20, deadline: '2025-06-27', total_price: 1715000, status: 'REVISION', created_at: '2025-06-12T14:15:00' },
    { order_id: 1003, client_id: 1, service_id: 1, brief: 'Logo kedai kopi rumahan dengan aksen batu satam.', quantity: 1, deadline: '2025-06-18', total_price: 350000, status: 'DONE', created_at: '2025-06-08T09:20:00' },
  ],
  revisions: [
    { revision_id: 1, order_id: 1002, revision_note: 'Boleh geser logo sedikit ke tengah dan gunakan warna krem?', requested_at: '2025-06-15T13:40:00', status: 'OPEN' },
    { revision_id: 2, order_id: 1001, revision_note: 'Konsep awal sudah cocok, lanjutkan ke versi final.', requested_at: '2025-06-15T16:10:00', status: 'DONE' },
  ],
  payments: [
    { payment_id: 1, order_id: 1001, amount: 362000, method: 'QRIS', payment_status: 'PAID', paid_at: '2025-06-14T10:35:00' },
    { payment_id: 2, order_id: 1002, amount: 1715000, method: 'EWALLET', payment_status: 'PAID', paid_at: '2025-06-12T14:20:00' },
    { payment_id: 3, order_id: 1003, amount: 350000, method: 'TRANSFER', payment_status: 'PAID', paid_at: '2025-06-08T09:25:00' },
  ],
  deliveries: [
    { delivery_id: 1, order_id: 1001, courier_id: 4, delivery_type: 'ANTAR', location: { lat: -2.1312, lng: 106.1168 }, fee: 12000, status: 'ON_THE_WAY', scheduled_at: '2025-06-18T15:00:00' },
    { delivery_id: 2, order_id: 1002, courier_id: 4, delivery_type: 'JEMPUT', location: { lat: -2.1312, lng: 106.1168 }, fee: 15000, status: 'PENDING', scheduled_at: '2025-06-19T10:00:00' },
  ],
};

export const categories = ['LOGO', 'POSTER', 'UI_UX', 'SOSMED', 'SABLON'];
export const roles = ['CLIENT', 'DESIGNER', 'COURIER', 'ADMIN'];
