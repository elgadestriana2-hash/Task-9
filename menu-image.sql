-- Tambahkan daftar menu dari gambar Warmindo Payu.
-- Jalankan pada database aplikasi yang aktif.

UPDATE categories
SET name = 'Makanan'
WHERE name = 'Nasi Goreng';

UPDATE categories
SET name = 'Camilan'
WHERE name = 'Cemilan';

UPDATE categories
SET is_active = 0
WHERE name = 'Indomie';

INSERT INTO categories (name, is_active)
VALUES ('Tambahan', 1)
ON DUPLICATE KEY UPDATE is_active = 1;

UPDATE menus
SET is_active = 0
WHERE name LIKE '%(CONTOH)%';

INSERT INTO menus (category_id, name, description, price, stock, is_active)
SELECT c.id, v.name, NULL, v.price, 20, 1
FROM categories c
JOIN (
  SELECT 'Makanan' AS category_name, 'ALL VARIAN INDOMIE GORENG' AS name, 8000 AS price UNION ALL
  SELECT 'Makanan', 'INDOMIE + TELUR GORENG', 12000 UNION ALL
  SELECT 'Makanan', 'INDOMIE + TELUR DADAR', 12000 UNION ALL
  SELECT 'Makanan', 'MIE GORENG SPESIAL SOX', 10000 UNION ALL
  SELECT 'Makanan', 'NASI AYAM / MIE GORENG TELUR', 12000 UNION ALL
  SELECT 'Makanan', 'NASI AYAM SPESIAL SOX', 12000 UNION ALL
  SELECT 'Makanan', 'NASI GORENG TELUR', 12000 UNION ALL
  SELECT 'Makanan', 'NASI GORENG KEJU / INDOMIE TELUR', 20000 UNION ALL
  SELECT 'Makanan', 'NASI GORENG TELUR KECAP', 20000 UNION ALL
  SELECT 'Makanan', 'NASI GORENG TELUR BAWANG', 20000 UNION ALL
  SELECT 'Makanan', 'NASI GORENG KORNET', 20000 UNION ALL
  SELECT 'Makanan', 'NASI SOTO AYAM', 20000 UNION ALL
  SELECT 'Makanan', 'NASI CHICKEN KATSU', 20000 UNION ALL
  SELECT 'Camilan', 'TAHU TEMPE CAMPUR', 8000 UNION ALL
  SELECT 'Camilan', 'TAHU TEMPE BAKAR', 8000 UNION ALL
  SELECT 'Camilan', 'ROTI BAKAR 1 TOPING', 12000 UNION ALL
  SELECT 'Camilan', 'ROTI BAKAR 2 TOPING', 12000 UNION ALL
  SELECT 'Camilan', 'PISANG GORENG GULA AREN', 15000 UNION ALL
  SELECT 'Camilan', 'CIRENG', 15000 UNION ALL
  SELECT 'Camilan', 'PLETER SPESIAL SOX', 20000 UNION ALL
  SELECT 'Camilan', 'SINGKONG KEJU', 20000 UNION ALL
  SELECT 'Minuman', 'ALL VARIAN MINUMAN SACHET', 5000 UNION ALL
  SELECT 'Minuman', 'KOPI HITAM', 5000 UNION ALL
  SELECT 'Minuman', 'KOPI SUSU', 5000 UNION ALL
  SELECT 'Minuman', 'KOPI SPESIAL SOX', 10000 UNION ALL
  SELECT 'Minuman', 'TEH', 5000 UNION ALL
  SELECT 'Minuman', 'TEH SUSU', 5000 UNION ALL
  SELECT 'Minuman', 'TEH TELER', 5000 UNION ALL
  SELECT 'Minuman', 'JERUK', 5000 UNION ALL
  SELECT 'Minuman', 'SUSU MILO', 5000 UNION ALL
  SELECT 'Minuman', 'SUSU SUSU', 5000 UNION ALL
  SELECT 'Minuman', 'MINT', 10000 UNION ALL
  SELECT 'Minuman', 'THAI TEA', 10000 UNION ALL
  SELECT 'Minuman', 'ES SEGAR SPESIAL SOX (THUM)', 10000 UNION ALL
  SELECT 'Minuman', 'AIR MINERAL', 10000 UNION ALL
  SELECT 'Tambahan', 'KERUPUK', 3000 UNION ALL
  SELECT 'Tambahan', 'NASI PUTIH', 5000 UNION ALL
  SELECT 'Tambahan', 'TELUR DADAR / CEPLOK', 5000 UNION ALL
  SELECT 'Tambahan', 'TELUR REBUS', 5000 UNION ALL
  SELECT 'Tambahan', 'ONCET', 5000
) v ON v.category_name = c.name
ON DUPLICATE KEY UPDATE
  price = VALUES(price),
  is_active = 1;
