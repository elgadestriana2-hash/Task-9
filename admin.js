const express = require('express');
const bcrypt = require('bcrypt');
const { pool } = require('../config/db');
const { requireAdmin } = require('../middleware/adminAuth');
const { cancelOrder } = require('../services/orderService');
const {
  cleanText,
  parsePositiveInteger,
  parseNonNegativeInteger,
  parseMoney,
  parseDate
} = require('../utils/validation');

const router = express.Router();

router.get('/login', (req, res) => {
  if (req.session.adminUser) return res.redirect('/admin');
  return res.render('admin/login', { title: 'Login Admin' });
});

router.post('/login', async (req, res, next) => {
  try {
    const username = cleanText(req.body.username, 50);
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const [rows] = await pool.execute(
      `SELECT id, name, username, password_hash FROM users WHERE username = ?`,
      [username]
    );
    if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) {
      req.flash('error', 'Username atau password salah');
      return res.redirect('/admin/login');
    }
    req.session.adminUser = {
      id: rows[0].id,
      name: rows[0].name,
      username: rows[0].username
    };
    return res.redirect('/admin');
  } catch (error) {
    next(error);
  }
});

router.post('/logout', requireAdmin, (req, res) => {
  req.session.adminUser = null;
  req.flash('success', 'Berhasil logout');
  res.redirect('/admin/login');
});

router.use(requireAdmin);

router.get('/', async (req, res, next) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [[todayOrders]] = await pool.execute(
      `SELECT COUNT(*) AS count,
              COALESCE(SUM(CASE WHEN status = 'completed' THEN total ELSE 0 END), 0) AS revenue
       FROM orders
       WHERE DATE(created_at) = ?`,
      [today]
    );
    const [lowStock] = await pool.query(
      `SELECT id, name, stock FROM menus
       WHERE is_active = 1 AND stock <= 5
       ORDER BY stock, name LIMIT 10`
    );
    const [[pendingQris]] = await pool.execute(
      `SELECT COUNT(*) AS count
       FROM orders
       WHERE payment_method = 'qris' AND payment_status = 'paid'`
    );
    res.render('admin/dashboard', {
      title: 'Dashboard',
      todayOrders,
      lowStock,
      pendingQris
    });
  } catch (error) {
    next(error);
  }
});

router.get('/orders', async (req, res, next) => {
  try {
    const status = ['new', 'processing', 'completed', 'cancelled'].includes(
      req.query.status
    )
      ? req.query.status
      : null;
    const sql = status
      ? `SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC`
      : `SELECT * FROM orders ORDER BY created_at DESC`;
    const [orders] = status
      ? await pool.execute(sql, [status])
      : await pool.query(sql);

    const itemsByOrder = new Map();
    if (orders.length) {
      const placeholders = orders.map(() => '?').join(',');
      const [items] = await pool.execute(
        `SELECT oi.order_id, oi.menu_name, oi.quantity,
                c.name AS category_name
         FROM order_items oi
         JOIN menus m ON m.id = oi.menu_id
         JOIN categories c ON c.id = m.category_id
         WHERE oi.order_id IN (${placeholders})
         ORDER BY oi.order_id, oi.id`,
        orders.map((order) => order.id)
      );
      items.forEach((item) => {
        if (!itemsByOrder.has(item.order_id)) {
          itemsByOrder.set(item.order_id, []);
        }
        itemsByOrder.get(item.order_id).push(item);
      });
    }

    res.render('admin/orders', {
      title: 'Pesanan Masuk',
      orders,
      status,
      itemsByOrder
    });
  } catch (error) {
    next(error);
  }
});

router.post('/orders/:id/status', async (req, res, next) => {
  try {
    const orderId = parsePositiveInteger(req.params.id);
    const status = req.body.status;
    if (!orderId || !['new', 'processing', 'completed', 'cancelled'].includes(status)) {
      req.flash('error', 'Status pesanan tidak valid');
      return res.redirect('/admin/orders');
    }
    if (status === 'cancelled') {
      await cancelOrder(orderId);
    } else {
      const [rows] = await pool.execute(
        `SELECT status FROM orders WHERE id = ?`,
        [orderId]
      );
      if (!rows.length || rows[0].status === 'cancelled') {
        req.flash('error', 'Pesanan dibatalkan tidak dapat diubah');
        return res.redirect('/admin/orders');
      }
      await pool.execute(
        `UPDATE orders SET status = ? WHERE id = ?`,
        [status, orderId]
      );
    }
    req.flash('success', 'Status pesanan diperbarui');
    return res.redirect('/admin/orders');
  } catch (error) {
    req.flash('error', error.message);
    return res.redirect('/admin/orders');
  }
});

router.get('/categories', async (req, res, next) => {
  try {
    const [categories] = await pool.query(
      `SELECT * FROM categories ORDER BY name`
    );
    res.render('admin/categories', { title: 'Kategori', categories });
  } catch (error) {
    next(error);
  }
});

router.post('/categories', async (req, res, next) => {
  try {
    const name = cleanText(req.body.name, 100);
    if (!name) {
      req.flash('error', 'Nama kategori wajib diisi');
      return res.redirect('/admin/categories');
    }
    await pool.execute(
      `INSERT INTO categories (name) VALUES (?)`,
      [name]
    );
    req.flash('success', 'Kategori ditambahkan');
    return res.redirect('/admin/categories');
  } catch (error) {
    req.flash('error', 'Kategori gagal ditambahkan');
    return res.redirect('/admin/categories');
  }
});

router.post('/categories/:id', async (req, res, next) => {
  try {
    const id = parsePositiveInteger(req.params.id);
    const name = cleanText(req.body.name, 100);
    if (!id || !name) {
      req.flash('error', 'Nama kategori wajib diisi');
      return res.redirect('/admin/categories');
    }
    await pool.execute(
      `UPDATE categories SET name = ? WHERE id = ?`,
      [name, id]
    );
    req.flash('success', 'Kategori diperbarui');
    return res.redirect('/admin/categories');
  } catch (error) {
    req.flash('error', 'Kategori gagal diperbarui');
    return res.redirect('/admin/categories');
  }
});

router.post('/categories/:id/toggle', async (req, res, next) => {
  try {
    const id = parsePositiveInteger(req.params.id);
    if (!id) return res.redirect('/admin/categories');
    await pool.execute(
      `UPDATE categories SET is_active = NOT is_active WHERE id = ?`,
      [id]
    );
    req.flash('success', 'Status kategori diperbarui');
    return res.redirect('/admin/categories');
  } catch (error) {
    next(error);
  }
});

router.get('/menus', async (req, res, next) => {
  try {
    const [menus] = await pool.query(
      `SELECT m.*, c.name AS category_name
       FROM menus m JOIN categories c ON c.id = m.category_id
       ORDER BY c.name, m.name`
    );
    const [categories] = await pool.query(
      `SELECT id, name FROM categories WHERE is_active = 1 ORDER BY name`
    );
    res.render('admin/menus', { title: 'Menu', menus, categories });
  } catch (error) {
    next(error);
  }
});

router.post('/menus', async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const categoryId = parsePositiveInteger(req.body.category_id);
    const name = cleanText(req.body.name, 150);
    const description = cleanText(req.body.description, 1000);
    const price = parseMoney(req.body.price);
    const stock = parseNonNegativeInteger(req.body.stock);
    const imageUrl = cleanText(req.body.image_url, 500);
    if (!categoryId || !name || price === null || stock === null) {
      req.flash('error', 'Data menu belum lengkap');
      return res.redirect('/admin/menus');
    }
    await connection.beginTransaction();
    const [menuResult] = await connection.execute(
      `INSERT INTO menus
         (category_id, name, description, price, stock, image_url)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [categoryId, name, description || null, price, stock, imageUrl || null]
    );
    if (stock > 0) {
      await connection.execute(
        `INSERT INTO stock_movements
           (menu_id, movement_type, quantity, stock_before, stock_after, note, created_by)
         VALUES (?, 'in', ?, 0, ?, ?, ?)`,
        [menuResult.insertId, stock, stock, 'Stok awal menu', req.session.adminUser.id]
      );
    }
    await connection.commit();
    req.flash('success', 'Menu ditambahkan');
    return res.redirect('/admin/menus');
  } catch (error) {
    await connection.rollback();
    req.flash('error', 'Menu gagal ditambahkan');
    return res.redirect('/admin/menus');
  } finally {
    connection.release();
  }
});

router.post('/menus/:id', async (req, res, next) => {
  try {
    const id = parsePositiveInteger(req.params.id);
    const categoryId = parsePositiveInteger(req.body.category_id);
    const name = cleanText(req.body.name, 150);
    const description = cleanText(req.body.description, 1000);
    const price = parseMoney(req.body.price);
    const imageUrl = cleanText(req.body.image_url, 500);
    if (!id || !categoryId || !name || price === null) {
      req.flash('error', 'Data menu belum lengkap');
      return res.redirect('/admin/menus');
    }
    await pool.execute(
      `UPDATE menus
       SET category_id = ?, name = ?, description = ?, price = ?, image_url = ?
       WHERE id = ?`,
      [categoryId, name, description || null, price, imageUrl || null, id]
    );
    req.flash('success', 'Menu diperbarui');
    return res.redirect('/admin/menus');
  } catch (error) {
    next(error);
  }
});

router.post('/menus/:id/toggle', async (req, res, next) => {
  try {
    const id = parsePositiveInteger(req.params.id);
    if (!id) return res.redirect('/admin/menus');
    await pool.execute(
      `UPDATE menus SET is_active = NOT is_active WHERE id = ?`,
      [id]
    );
    req.flash('success', 'Status menu diperbarui');
    return res.redirect('/admin/menus');
  } catch (error) {
    next(error);
  }
});

router.get('/stock', async (req, res, next) => {
  try {
    const [menus] = await pool.query(
      `SELECT id, name, stock FROM menus ORDER BY name`
    );
    const [movements] = await pool.query(
      `SELECT sm.*, m.name AS menu_name
       FROM stock_movements sm JOIN menus m ON m.id = sm.menu_id
       ORDER BY sm.created_at DESC LIMIT 100`
    );
    res.render('admin/stock', {
      title: 'Stok',
      menus,
      movements
    });
  } catch (error) {
    next(error);
  }
});

router.post('/stock/:id/movement', async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const menuId = parsePositiveInteger(req.params.id);
    const movementType = req.body.movement_type;
    const value = parseNonNegativeInteger(req.body.quantity);
    const note = cleanText(req.body.note, 255);
    if (
      !menuId ||
      value === null ||
      !['in', 'out', 'correction'].includes(movementType)
    ) {
      req.flash('error', 'Data stok tidak valid');
      return res.redirect('/admin/stock');
    }
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT stock FROM menus WHERE id = ? FOR UPDATE`,
      [menuId]
    );
    if (!rows.length) throw new Error('Menu tidak ditemukan');
    const before = rows[0].stock;
    let after = before;
    let quantity = value;
    if (movementType === 'in') after = before + value;
    if (movementType === 'out') {
      if (value > before) throw new Error('Stok keluar melebihi stok tersedia');
      after = before - value;
      quantity = -value;
    }
    if (movementType === 'correction') {
      after = value;
      quantity = after - before;
    }
    await connection.execute(
      `UPDATE menus SET stock = ? WHERE id = ?`,
      [after, menuId]
    );
    await connection.execute(
      `INSERT INTO stock_movements
         (menu_id, movement_type, quantity, stock_before, stock_after, note, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [menuId, movementType, quantity, before, after, note || null, req.session.adminUser.id]
    );
    await connection.commit();
    req.flash('success', 'Stok diperbarui');
    return res.redirect('/admin/stock');
  } catch (error) {
    await connection.rollback();
    req.flash('error', error.message);
    return res.redirect('/admin/stock');
  } finally {
    connection.release();
  }
});

router.get('/reports', async (req, res, next) => {
  try {
    const from = parseDate(req.query.from) || new Date().toISOString().slice(0, 10);
    const to = parseDate(req.query.to) || from;
    const [rows] = await pool.execute(
      `SELECT DATE(created_at) AS report_date,
              COUNT(*) AS order_count,
              COALESCE(SUM(total), 0) AS revenue
       FROM orders
       WHERE status = 'completed'
         AND created_at >= ?
         AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
       GROUP BY DATE(created_at)
       ORDER BY report_date DESC`,
      [from, to]
    );
    res.render('admin/reports', {
      title: 'Laporan Penjualan',
      rows,
      from,
      to
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
