-- Ganti nomor pesanan setelah menjalankan tes.
SET @order_number = 'WP-YYYYMMDD-123456';

SELECT id, order_number, customer_name, status,
       payment_method, payment_status, payment_confirmed_at,
       total, created_at
FROM orders
WHERE order_number = @order_number;

SELECT oi.order_id, oi.menu_id, oi.menu_name, oi.unit_price,
       oi.quantity, oi.subtotal, oi.notes
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
WHERE o.order_number = @order_number;

SELECT m.id, m.name, m.stock
FROM menus m
JOIN order_items oi ON oi.menu_id = m.id
JOIN orders o ON o.id = oi.order_id
WHERE o.order_number = @order_number
GROUP BY m.id, m.name, m.stock;
