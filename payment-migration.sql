-- Jalankan sekali pada database aplikasi yang sudah ada.
USE warmindo_payu;

ALTER TABLE orders
  ADD COLUMN payment_method ENUM('cash', 'qris') NOT NULL DEFAULT 'cash'
    AFTER status,
  ADD COLUMN payment_status ENUM('unpaid', 'pending', 'paid') NOT NULL DEFAULT 'unpaid'
    AFTER payment_method,
  ADD COLUMN payment_confirmed_at TIMESTAMP NULL
    AFTER payment_status,
  ADD INDEX idx_orders_payment_status (payment_status);
