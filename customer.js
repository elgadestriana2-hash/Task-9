const express = require('express');
const { pool } = require('../config/db');
const { createOrder } = require('../services/orderService');
const {
  cleanText,
  parsePositiveInteger,
  parseNonNegativeInteger
} = require('../utils/validation');

const router = express.Router();

function cart(req) {
  if (!req.session.cart) req.session.cart = [];
  return req.session.cart;
}

async function loadCart(req) {
  const items = cart(req);
  if (!items.length) return [];
  const ids = items.map((item) => item.menu_id);
  const placeholders = ids.map(() => '?').join(',');
  const [rows] = await pool.execute(
    `SELECT id, name, price, stock, image_url, is_active
     FROM menus
     WHERE id IN (${placeholders})`,
    ids
  );
  const menuMap = new Map(rows.map((row) => [row.id, row]));
  return items
    .map((item) => {
      const menu = menuMap.get(item.menu_id);
      if (!menu || !menu.is_active) return null;
      return {
        ...item,
        menu,
        quantity: Math.min(item.quantity, menu.stock),
        subtotal: Number(menu.price) * Math.min(item.quantity, menu.stock)
      };
    })
    .filter(Boolean);
}

router.get('/', async (req, res, next) => {
  try {
    const search = cleanText(req.query.q, 100);
    const categoryId = parsePositiveInteger(req.query.category);
    const params = [];
    let where = 'WHERE m.is_active = 1 AND c.is_active = 1';
    if (search) {
      where += ' AND (m.name LIKE ? OR m.description LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }
    if (categoryId) {
      where += ' AND m.category_id = ?';
      params.push(categoryId);
    }
    const [categories] = await pool.query(
      `SELECT id, name FROM categories WHERE is_active = 1 ORDER BY name`
    );
    const [menus] = await pool.query(
      `SELECT m.id, m.name, m.description, m.price, m.stock, m.image_url,
              c.id AS category_id, c.name AS category_name
       FROM menus m
       JOIN categories c ON c.id = m.category_id
       ${where}
       ORDER BY c.name, m.name`,
      params
    );
    res.render('customer/home', {
      title: 'Beranda',
      categories,
      menus,
      search,
      categoryId
    });
  } catch (error) {
    next(error);
  }
});

router.post('/cart/add', async (req, res, next) => {
  try {
    const menuId = parsePositiveInteger(req.body.menu_id);
    const quantity = parsePositiveInteger(req.body.quantity) || 1;
    if (!menuId) {
      req.flash('error', 'Menu tidak valid');
      return res.redirect('/');
    }
    const [rows] = await pool.execute(
      `SELECT id, stock, is_active FROM menus WHERE id = ?`,
      [menuId]
    );
    if (!rows.length || !rows[0].is_active || rows[0].stock < 1) {
      req.flash('error', 'Menu sedang habis');
      return res.redirect('/');
    }
    const items = cart(req);
    const existing = items.find((item) => item.menu_id === menuId);
    const nextQuantity = Math.min(
      (existing ? existing.quantity : 0) + quantity,
      rows[0].stock
    );
    if (existing) existing.quantity = nextQuantity;
    else items.push({ menu_id: menuId, quantity: nextQuantity, notes: '' });
    const cartCount = items.reduce((sum, item) => sum + item.quantity, 0);
    if (req.xhr || req.get('x-requested-with') === 'XMLHttpRequest') {
      return res.json({
        success: true,
        cartCount,
        message: 'Menu ditambahkan. Pilih menu lain atau buka keranjang.'
      });
    }
    req.flash('success', 'Menu ditambahkan. Pilih menu lain atau buka keranjang.');
    return res.redirect(req.get('referer') || '/');
  } catch (error) {
    next(error);
  }
});

router.get('/cart', async (req, res, next) => {
  try {
    const items = await loadCart(req);
    const total = items.reduce((sum, item) => sum + item.subtotal, 0);
    res.render('customer/cart', { title: 'Keranjang', items, total });
  } catch (error) {
    next(error);
  }
});

router.post('/cart/update', async (req, res, next) => {
  try {
    const menuId = parsePositiveInteger(req.body.menu_id);
    const quantity = parseNonNegativeInteger(req.body.quantity);
    const notes = cleanText(req.body.notes, 255);
    if (!menuId || quantity === null) {
      req.flash('error', 'Jumlah tidak valid');
      return res.redirect('/cart');
    }
    const items = cart(req);
    const item = items.find((entry) => entry.menu_id === menuId);
    if (!item) return res.redirect('/cart');
    if (quantity === 0) {
      req.session.cart = items.filter((entry) => entry.menu_id !== menuId);
    } else {
      item.quantity = quantity;
      item.notes = notes;
    }
    req.flash('success', 'Keranjang diperbarui');
    return res.redirect('/cart');
  } catch (error) {
    next(error);
  }
});

router.get('/checkout', async (req, res, next) => {
  try {
    const items = await loadCart(req);
    if (!items.length) {
      req.flash('error', 'Keranjang masih kosong');
      return res.redirect('/');
    }
    const total = items.reduce((sum, item) => sum + item.subtotal, 0);
    res.render('customer/checkout', { title: 'Checkout', items, total });
  } catch (error) {
    next(error);
  }
});

router.post('/checkout', async (req, res, next) => {
  try {
    const items = await loadCart(req);
    if (!items.length) {
      req.flash('error', 'Keranjang masih kosong');
      return res.redirect('/');
    }
    const customerName = cleanText(req.body.customer_name, 100);
    const fulfillmentType = req.body.fulfillment_type;
    const tableNumber = cleanText(req.body.table_number, 20);
    const notes = cleanText(req.body.notes, 255);
    const paymentMethod = req.body.payment_method;
    if (
      customerName.length < 2 ||
      !['dine_in', 'takeaway'].includes(fulfillmentType) ||
      !['cash', 'qris'].includes(paymentMethod) ||
      (fulfillmentType === 'dine_in' && !tableNumber)
    ) {
      req.flash('error', 'Lengkapi nama dan nomor meja/bawa pulang');
      return res.redirect('/checkout');
    }

    const order = await createOrder({
      customer_name: customerName,
      fulfillment_type: fulfillmentType,
      table_number: fulfillmentType === 'dine_in' ? tableNumber : null,
      notes: notes || null,
      payment_method: paymentMethod,
      items: items.map((item) => ({
        menu_id: item.menu_id,
        quantity: item.quantity,
        notes: item.notes || null
      }))
    });
    req.session.cart = [];
    req.flash('success', 'Pesanan berhasil disimpan');
    return res.redirect(`/orders/${order.order_number}`);
  } catch (error) {
    req.flash('error', error.message || 'Pesanan gagal disimpan');
    return res.redirect('/checkout');
  }
});

router.get('/orders/:number', async (req, res, next) => {
  try {
    const orderNumber = cleanText(req.params.number, 30);
    const [orders] = await pool.execute(
      `SELECT id, order_number, customer_name, fulfillment_type, table_number,
              status, payment_method, payment_status, payment_confirmed_at,
              total, created_at
       FROM orders WHERE order_number = ?`,
      [orderNumber]
    );
    if (!orders.length) {
      req.flash('error', 'Pesanan tidak ditemukan');
      return res.redirect('/');
    }
    const [items] = await pool.execute(
      `SELECT menu_name, unit_price, quantity, notes, subtotal
       FROM order_items WHERE order_id = ? ORDER BY id`,
      [orders[0].id]
    );
    res.render('customer/order-status', {
      title: `Pesanan ${orderNumber}`,
      order: orders[0],
      items
    });

  } catch (error) {
    next(error);
  }
});

router.post('/orders/:number/payment-confirm', async (req, res, next) => {
  try {
    const orderNumber = cleanText(req.params.number, 30);
    const [result] = await pool.execute(
      `UPDATE orders
       SET payment_status = 'paid', payment_confirmed_at = CURRENT_TIMESTAMP
       WHERE order_number = ? AND payment_method = 'qris'
         AND payment_status = 'pending'`,
      [orderNumber]
    );
    if (result.affectedRows !== 1) {
      req.flash('error', 'Pembayaran QRIS tidak dapat dikonfirmasi');
      return res.redirect(`/orders/${orderNumber}`);
    }
    req.flash('success', 'Pembayaran QRIS berhasil dikonfirmasi');
    return res.redirect(`/orders/${orderNumber}`);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
