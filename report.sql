-- Laporan penjualan per tanggal
-- Ubah tanggal awal dan akhir sesuai kebutuhan.
SELECT
  DATE(created_at) AS tanggal,
  COUNT(*) AS jumlah_pesanan,
  SUM(total) AS pendapatan
FROM orders
WHERE status = 'completed'
  AND created_at >= '2026-01-01 00:00:00'
  AND created_at < '2027-01-01 00:00:00'
GROUP BY DATE(created_at)
ORDER BY tanggal DESC;

-- Detail item terjual pada rentang tanggal
SELECT
  DATE(o.created_at) AS tanggal,
  oi.menu_name AS menu,
  SUM(oi.quantity) AS jumlah_terjual,
  SUM(oi.subtotal) AS pendapatan
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
WHERE o.status = 'completed'
  AND o.created_at >= '2026-01-01 00:00:00'
  AND o.created_at < '2027-01-01 00:00:00'
GROUP BY DATE(o.created_at), oi.menu_id, oi.menu_name
ORDER BY tanggal DESC, pendapatan DESC;
