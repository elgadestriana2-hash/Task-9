# Warmindo Payu

Website pemesanan customer dan pengelolaan stok Warmindo Payu, Cibiru, Bandung.
Dibangun dengan Node.js, Express, EJS, MySQL (`mysql2`), bcrypt, session, CSRF,
dan CSS responsif mobile-first.

## Fitur

- Customer: beranda, kategori, pencarian, keranjang, catatan, checkout, status pesanan.
- Menu stok nol ditandai **Habis** dan tidak dapat dipesan.
- Checkout menawarkan **Bayar di tempat** atau **QRIS**.
- QRIS memakai mode dummy untuk demo: tombol konfirmasi menandai pembayaran
  sebagai dibayar dan menampilkan notifikasi QRIS masuk pada dashboard admin.
- Admin: login/logout bcrypt, dashboard, menu/kategori, stok, pesanan, laporan.
- Pesanan ditransaksikan bersama pengurangan stok. Lock baris mencegah stok minus
  saat pesanan bersamaan.
- Pembatalan mengembalikan stok sekali saja lewat `stock_restored`.
- Total dihitung dari harga menu di server.

## Persyaratan

- Node.js 18 atau lebih baru
- MySQL 8 / MySQL cloud yang mendukung InnoDB dan SSL

## Menyiapkan database cloud

1. Buat database MySQL cloud.
2. Jalankan `sql/schema.sql` pada database tersebut. File memakai database
   `warmindo_payu`; ubah nama database di file bila perlu.
3. Jalankan `sql/seed.sql`.
   Untuk menambahkan daftar menu dari gambar pada database aplikasi yang sudah
   berjalan, jalankan `sql/menu-image.sql`.
   Jika database aplikasi sudah memiliki tabel `orders`, jalankan
   `sql/payment-migration.sql` sekali untuk menambahkan kolom pembayaran.
4. Salin `.env.example` menjadi `.env`, lalu isi host, port, user, password,
   nama database, dan SSL.

Contoh `.env`:

```env
DB_HOST=host-cloud
DB_PORT=3306
DB_USER=user
DB_PASSWORD=password
DB_NAME=warmindo_payu
DB_SSL=true
DB_SSL_REJECT_UNAUTHORIZED=true
SESSION_SECRET=ganti-random-32-karakter
CSRF_SECRET=ganti-random-32-karakter
PORT=3000
NODE_ENV=development
```

Untuk provider yang menggunakan sertifikat CA khusus, gunakan
`DB_SSL_REJECT_UNAUTHORIZED=false` hanya jika provider memang memerlukannya.
Jangan memasukkan `.env` ke Git.

## Menjalankan

```bash
npm install
npm start
```

Buka `http://localhost:3000`. Login admin seed:

- Username: `admin`
- Password: `Admin123!`

Ganti password seed segera setelah setup production. Harga dan nama menu seed
adalah **contoh** dan wajib diganti dengan harga asli.

## Tes integrasi dan bukti data

Tes integrasi memakai database terpisah. Isi `TEST_DB_NAME` di `.env`, jalankan
schema dan seed pada database itu, lalu:

```bash
npm run test:integration
```

Tes membuat menu fixture, mengirim pesanan melalui `createOrder`, lalu melakukan
`SELECT` dari `orders`, `order_items`, dan `menus.stock`. Hasilnya dicetak sebagai
`BUKTI SELECT`. Tes kedua mengirim dua pesanan bersamaan untuk stok 1 dan
memastikan hanya satu yang berhasil serta stok tetap nol.

Untuk screenshot manual, jalankan `sql/proof.sql` setelah mengganti
`@order_number` dengan nomor pesanan hasil tes. Query tersebut menampilkan:

1. baris `orders`,
2. baris `order_items`,
3. stok menu terkait.

`sql/report.sql` berisi query laporan per tanggal dan detail item terjual.

## Alur data untuk presentasi

1. Browser customer mengirim form `/checkout`.
2. Express memvalidasi input dan CSRF, lalu memanggil `createOrder`.
3. `createOrder` membuka transaksi, mengunci baris menu dengan `SELECT ... FOR UPDATE`,
   membaca harga/stock dari MySQL, menghitung total, dan memeriksa stock.
4. Server memasukkan `orders`, `order_items`, mengurangi `menus.stock`, lalu
   mencatat `stock_movements`.
5. Jika satu langkah gagal, transaksi di-roll back.
6. Setelah commit, server mengosongkan keranjang dan baru menampilkan nomor pesanan.
7. Admin mengubah status. Pembatalan memanggil `cancelOrder`, mengembalikan stock
   dan menandai `stock_restored`; status dibatalkan tidak dapat mengembalikan lagi.

## Deploy

- Set `NODE_ENV=production`, `SESSION_SECRET`, dan `CSRF_SECRET` unik.
- Gunakan HTTPS agar cookie `secure` aktif.
- Set `DB_SSL=true` dan `DB_SSL_REJECT_UNAUTHORIZED=true`.
- Jalankan `npm install --omit=dev` dan `npm start`.
- Gunakan process manager (PM2/systemd) dan reverse proxy.
- Untuk deployment multi-instance, gunakan session store eksternal; session saat ini
  memakai memory store untuk setup kuliah.

## Struktur penting

- `app.js`: Express, session, Helmet, CSRF, routing.
- `config/db.js`: pool MySQL + SSL.
- `services/orderService.js`: transaksi pesanan dan pembatalan.
- `routes/customer.js`: menu, keranjang, checkout, status.
- `routes/admin.js`: login, dashboard, menu, kategori, stok, laporan.
- `sql/schema.sql`, `sql/seed.sql`, `sql/report.sql`, `sql/proof.sql`.
