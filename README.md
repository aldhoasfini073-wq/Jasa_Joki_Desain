# RuangKarya Pangkalpinang

## Menjalankan aplikasi lokal

1. Pastikan MySQL Laragon aktif dan database `jasa_joki_desain` sudah berisi dump SQL.
2. Salin `.env.example` menjadi `.env`, lalu sesuaikan kredensial MySQL bila perlu.
3. Jalankan `npm install`.
4. Jalankan migrasi katalog dan tarif cetak dengan `npm run db:migrate:catalog`.
5. Jalankan `npm run dev:full`.
6. Buka URL Vite yang ditampilkan (biasanya `http://localhost:5173`).

Vite meneruskan request `/api` ke API lokal pada port `3001`. API memakai tabel MySQL yang sudah ada dan tidak menjalankan ulang dump secara otomatis.
Migrasi katalog bersifat aditif dan aman dijalankan ulang; migrasi tarif cetak menambahkan konfigurasi ukuran/bahan dan menyiapkan layanan banner awal. Foto upload disimpan di `public/uploads/services/` (folder ini tidak masuk Git).

Untuk menjalankan API saja, gunakan `npm run start:api` (atau `npm run dev:api` saat pengembangan). Jalankan `npm run test:api` untuk tes utilitas geospasial.

Login saat ini mencocokkan nomor telepon dengan data `users`; dump tidak menyediakan kolom password. Ini hanya cocok untuk prototipe lokal, bukan autentikasi produksi.

## Workspace akun

- `CLIENT`: jelajah peta, katalog, checkout, pesanan, dan revisi.
- `DESIGNER`: antrean pesanan berdasarkan `services.designer_id` dan tindak lanjut revisi.
- `COURIER`: tugas yang ditetapkan kepadanya atau tugas terbuka; kurir dapat mengambil tugas `PENDING`.
- `ADMIN`: metrik operasional, pembayaran, penugasan kurir, studio, dan pengelolaan katalog layanan (tambah, edit, arsip/nonaktif, dan hapus bila belum dipesan).

Gunakan pemilih akun di header untuk beralih ke salah satu pengguna database saat demo. Pengiriman `ANTAR` tidak dapat dimulai sebelum order berstatus `DONE`.

## REST API

Semua endpoint memakai prefix `/api` dan mengembalikan JSON.

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/health`, `/bootstrap` | Cek koneksi dan ambil data awal seluruh tabel |
| POST | `/auth/login` | Demo login dengan `phone_number` |
| GET | `/users?role=CLIENT` | Daftar user, dapat difilter berdasarkan role |
| PATCH | `/users/:userId/location` | Simpan titik lokasi klien |
| GET, POST | `/studios` | Baca dan buat studio beserta geometri |
| GET | `/studios/nearby?lat=...&lng=...&delivery_type=JEMPUT` | Cek cakupan, jarak, dan ongkos |
| GET, POST, PATCH | `/services`, `/services/:id` | Baca, buat, dan perbarui layanan |
| PUT | `/services/:id` | Ganti seluruh data layanan |
| PATCH | `/services/:id/status` | Aktifkan atau nonaktifkan layanan |
| DELETE | `/services/:id` | Hapus layanan yang belum dipakai pesanan |
| GET, POST | `/orders` | Daftar order terfilter atau membuat order, payment, dan delivery atomik |
| PATCH | `/orders/:id/status` | Ubah status order |
| GET, POST | `/orders/:orderId/revisions` | Baca atau ajukan revisi |
| PATCH | `/revisions/:revisionId` | Ubah status revisi |
| PATCH | `/payments/:paymentId` | Perbarui status/metode pembayaran |
| GET, PATCH | `/deliveries`, `/deliveries/:deliveryId` | Baca atau perbarui tugas antar-jemput |

Filter order yang didukung: `client_id`, `designer_id`, `courier_id`, dan `status`. Filter delivery yang didukung: `courier_id`, `status`, dan `delivery_type`. Endpoint status/assignment lama yang dipakai frontend tetap tersedia.

`GET /api/services` hanya menampilkan layanan aktif; ADMIN dapat memakai `?include_inactive=true`. Upload foto memakai multipart field `image` (JPG/PNG/WEBP, maksimal 10 MB; frontend mengompres foto yang lebih besar otomatis hingga batas sumber 20 MB); URL gambar eksternal HTTP/HTTPS juga didukung. Layanan yang sudah memiliki pesanan tidak dapat dihapus—nonaktifkan sebagai arsip.

API menggunakan parameter SQL terikat, validasi enum, transaksi MySQL untuk pembuatan order dan revisi, serta mengubah geometri MySQL ke objek `{ lat, lng }` untuk konsumen frontend. Demo login belum merupakan autentikasi atau otorisasi; endpoint manajemen belum dilindungi autentikasi ADMIN yang sesungguhnya dan jangan diekspos ke internet.

Print Poster mendukung ukuran A4/A3 dan kertas HVS/Art Paper; Cetak Banner memakai tarif awal Rp50.000/m². ADMIN dapat mengubah tarif dan biaya desain baru melalui **Kelola katalog layanan**. Jalankan migrasi setelah pembaruan sebelum menjalankan API.
