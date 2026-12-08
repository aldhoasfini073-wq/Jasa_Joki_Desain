# RuangKarya Pangkalpinang

## Menjalankan aplikasi lokal

1. Pastikan MySQL Laragon aktif dan database `jasa_joki_desain` sudah berisi dump SQL.
2. Salin `.env.example` menjadi `.env`, lalu sesuaikan kredensial MySQL bila perlu.
3. Jalankan `npm install`.
4. Jalankan migrasi katalog dan tarif cetak dengan `npm run db:migrate:catalog`.
5. Jalankan migrasi persetujuan pembatalan dengan `npm run db:migrate:cancellations`.
6. Siapkan tabel portofolio, alur persetujuan desain, dan metode COD dengan `npm run db:migrate:portfolio-approval-cod`.
7. Siapkan tabel inbox lintas peran dengan `npm run db:migrate:messages`.
8. Jalankan `npm run dev:full`.
9. Buka URL Vite yang ditampilkan (biasanya `http://localhost:5173`).

Vite meneruskan request `/api` ke API lokal pada port `3001`. API memakai tabel MySQL yang sudah ada dan tidak menjalankan ulang dump secara otomatis.
Migrasi katalog dan pembatalan bersifat aditif dan aman dijalankan ulang. Migrasi katalog menyiapkan tarif poster, banner, dan sablon; migrasi pembatalan menambahkan status order/delivery serta kolom persetujuan pada `orders`. Foto katalog disimpan di `public/uploads/services/`, file desain siap cetak klien di `public/uploads/client-designs/`, serta hasil desain final di `public/uploads/final-designs/` (folder upload tidak masuk Git).

Untuk menjalankan API saja, gunakan `npm run start:api` (atau `npm run dev:api` saat pengembangan). Jalankan `npm run test:api` untuk tes geospasial, tarif cetak, katalog, pembuatan order, dan pembatalan.

Login saat ini mencocokkan nomor telepon dengan data `users`; dump tidak menyediakan kolom password. Ini hanya cocok untuk prototipe lokal, bukan autentikasi produksi.

## Workspace akun

- `CLIENT`: jelajah peta, katalog, checkout, pesanan, dan revisi.
- `DESIGNER`: antrean pesanan desain berdasarkan `services.designer_id` dan tindak lanjut revisi; pesanan Cetak Saja tidak masuk antrean desain.
- `COURIER`: tugas yang ditetapkan kepadanya atau tugas terbuka; kurir dapat mengambil tugas `PENDING`.
- `ADMIN`: metrik operasional, pembayaran, penugasan kurir, studio, dan pengelolaan katalog layanan (tambah, edit, arsip/nonaktif, dan hapus bila belum dipesan).

Semua peran memakai top navigation yang sama, pencarian kontekstual, menu kerja/filter, notifikasi, inbox, dan pemilih akun demo. Gunakan pemilih akun di profil untuk beralih ke pengguna database saat demo. Pengiriman `ANTAR` tidak dapat dimulai sebelum order berstatus `DONE`.

## REST API

Semua endpoint memakai prefix `/api` dan mengembalikan JSON.

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/health`, `/bootstrap` | Cek koneksi dan ambil data awal seluruh tabel |
| POST | `/auth/login` | Demo login dengan `phone_number` |
| GET | `/users?role=CLIENT` | Daftar user, dapat difilter berdasarkan role |
| PATCH | `/users/:userId/location` | Simpan titik lokasi klien |
| GET, POST | `/studios` | Baca dan buat studio beserta geometri |
| GET | `/studios/nearby?lat=...&lng=...&delivery_type=ANTAR` | Cek cakupan, jarak, dan ongkos |
| GET, POST, PATCH | `/services`, `/services/:id` | Baca, buat, dan perbarui layanan |
| PUT | `/services/:id` | Ganti seluruh data layanan |
| PATCH | `/services/:id/status` | Aktifkan atau nonaktifkan layanan |
| DELETE | `/services/:id` | Hapus layanan yang belum dipakai pesanan |
| GET, POST | `/portfolios` | Baca portofolio aktif atau simpan portofolio desainer |
| PATCH, DELETE | `/portfolios/:portfolioId` | Ubah atau hapus portofolio milik desainer |
| GET, POST | `/orders` | Daftar order terfilter atau membuat order, payment, dan delivery atomik |
| PATCH | `/orders/:id/status` | Ubah status order |
| POST | `/orders/:orderId/request-cancel` | Klien mengajukan pembatalan dengan alasan wajib |
| PATCH | `/orders/:orderId/review-cancel` | Admin menyetujui atau menolak pengajuan pembatalan |
| PATCH | `/orders/:id/deliverable` | Desainer/Admin mengirim hasil desain digital berupa file atau tautan |
| GET, POST | `/orders/:orderId/revisions` | Baca atau ajukan revisi |
| PATCH | `/revisions/:revisionId` | Ubah status revisi |
| PATCH | `/payments/:paymentId` | Perbarui status/metode pembayaran |
| GET, PATCH | `/deliveries`, `/deliveries/:deliveryId` | Baca atau perbarui tugas antar-jemput |
| GET, POST | `/messages?user_id=...`, `/messages` | Baca dan kirim pesan sesuai peran dan hubungan order |
| GET | `/notifications?user_id=...` | Ringkasan notifikasi relevan untuk klien, designer, kurir, atau Admin |

Inbox mengizinkan Admin berbicara dengan semua peran, Designer berbicara dengan Admin dan klien pada pesanan yang ditangani, serta Courier berbicara dengan Admin dan klien pada pengiriman yang ditugaskan. Status pesan/notifikasi yang sudah dibaca disimpan lokal di browser demo.

Filter order yang didukung: `client_id`, `designer_id`, `courier_id`, dan `status`. Filter delivery yang didukung: `courier_id`, `status`, dan `delivery_type`. Endpoint status/assignment lama yang dipakai frontend tetap tersedia.

Saat `POST /api/orders` menyertakan `delivery`, payload dapat berisi `location: { lat, lng }`, `scheduled_at`, `phone_number`, dan `address: { detail, district, city, province, postal_code }`. API menyimpan koordinat pin sebagai `POINT`, memperbarui `users.location` serta nomor HP, dan menambahkan ringkasan alamat/kontak ke `orders.brief`. Workspace kurir menampilkan tautan navigasi Google Maps dan WhatsApp.

Checkout menyediakan 38 provinsi A–Z, daftar kabupaten/kota dan kecamatan daring dengan fallback input manual, serta data lokal Pangkalpinang. Kode pos Taman Sari tersedia sebagai pilihan `33121`, `33122`, `33123`, `33126`, dan `33127`; wilayah lain dapat diisi manual bila daftar kode pos tidak tersedia. Pencarian alamat memakai OpenStreetMap Nominatim; peta tetap dapat ditandai ketika ubin peta offline.

`GET /api/services` hanya menampilkan layanan aktif; ADMIN dapat memakai `?include_inactive=true`. Upload foto memakai multipart field `image` (JPG/PNG/WEBP, maksimal 10 MB; frontend mengompres foto yang lebih besar otomatis hingga batas sumber 20 MB); URL gambar eksternal HTTP/HTTPS juga didukung. Layanan yang sudah memiliki pesanan tidak dapat dihapus—nonaktifkan sebagai arsip.

Portofolio disimpan pada tabel MySQL `portfolios`; jalankan `npm run db:migrate:portfolio-approval-cod` sebelum API digunakan. `POST /api/portfolios` menerima `multipart/form-data` dengan field file `image` atau JSON dengan `image_url`. Desainer dapat memperbarui portofolionya melalui `PATCH /api/portfolios/:portfolioId` dan menghapusnya melalui `DELETE /api/portfolios/:portfolioId`, dengan `designer_id` pada body sebagai pemeriksaan kepemilikan. Gambar unggahan tersedia di `/uploads/portfolios/` (folder ini tidak masuk Git), dan portofolio aktif dimuat kembali melalui `/api/bootstrap` serta `GET /api/portfolios`.

API menggunakan parameter SQL terikat, validasi enum, transaksi MySQL untuk pembuatan order dan revisi, serta mengubah geometri MySQL ke objek `{ lat, lng }` untuk konsumen frontend. Demo login belum merupakan autentikasi atau otorisasi; endpoint manajemen belum dilindungi autentikasi ADMIN yang sesungguhnya dan jangan diekspos ke internet.

Checkout cetak menyediakan mode **Desain + Cetak** (harga dasar layanan; Banner memakai harga dasar per m²) dan **Cetak Saja** (tanpa biaya joki desain). Mode Cetak Saja wajib menyertakan multipart field `design_file` (PDF, PNG, JPG/JPEG, CDR, AI, PSD, ZIP hingga 25 MB) atau `design_link` HTTP/HTTPS. File tersimpan di `/uploads/client-designs/` dan referensinya dicatat pada `orders.brief`. Tarif awal print-only: Poster A4 HVS Rp3.000/lembar, Banner Rp25.000/m², dan Sablon Rp45.000/kaos; ADMIN dapat mengubah tarif ini melalui **Kelola katalog layanan**. Jalankan `npm run db:migrate:catalog` setelah pembaruan agar layanan dan tarif yang sudah ada mendapat konfigurasi print-only.

Pada pesanan **Desain + Cetak** dan layanan desain digital, CLIENT dapat melampirkan hingga 5 file referensi (JPG, JPEG, PNG, WEBP, PDF, AI, PSD, CDR, ZIP; maksimal 25 MB per file), link Pinterest/Drive/Figma, dan catatan konteks. File tersimpan di `/uploads/design-references/`; daftar referensi dicatat terstruktur di `orders.brief` dan ditampilkan pada detail pesanan Client, Designer, serta Admin. Form ini tidak ditampilkan dan file referensi ditolak pada mode **Cetak Saja**.

Layanan desain digital tidak memakai kurir; hasil final dikirim online oleh desainer yang ditugaskan atau ADMIN melalui unggahan (PDF, PNG, JPG/JPEG, CDR, AI, PSD, ZIP; maksimal 100 MB) atau tautan HTTP/HTTPS seperti Google Drive. File tersimpan di `/uploads/final-designs/` dan tautan/file tercatat di `orders.brief`. Untuk layanan cetak/sablon, checkout hanya menawarkan ambil sendiri atau kurir **ANTAR**; pesanan baru tidak menerima tipe **JEMPUT**.

Klien mengajukan pembatalan dari halaman pesanan dengan alasan wajib; pesanan tetap menunggu keputusan ADMIN. Persetujuan membatalkan delivery aktif dan menandai pembayaran `PENDING` sebagai `FAILED`. Pembayaran `PAID` tetap tercatat dan ditandai perlu tindak lanjut refund oleh Admin. Penolakan mengembalikan order ke status pengerjaan sebelumnya beserta catatan Admin.
