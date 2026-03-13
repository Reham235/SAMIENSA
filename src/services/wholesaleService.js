/**
 * Wholesale Service
 * خدمة نظام البيع بالجملة
 */

const db = require('../../database/db');

// ═══════════════════════════════════════════════
// رقم الفاتورة
// ═══════════════════════════════════════════════

function generateInvoiceNumber() {
  const today = new Date();
  const year  = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day   = String(today.getDate()).padStart(2, '0');
  const dateStr = `${year}${month}${day}`;
  const prefix  = `WHL-${dateStr}-`;

  const row = db.get(
    `SELECT COUNT(*) as cnt FROM wholesale_invoices WHERE invoice_number LIKE ?`,
    [`${prefix}%`]
  );
  const count = (row && row.cnt) ? parseInt(row.cnt) : 0;

  let sequence = count + 1;
  let candidate;
  do {
    candidate = `${prefix}${String(sequence).padStart(3, '0')}`;
    const exists = db.get('SELECT id FROM wholesale_invoices WHERE invoice_number = ?', [candidate]);
    if (!exists) break;
    sequence++;
  } while (true);

  return candidate;
}

// ═══════════════════════════════════════════════
// عملاء الجملة
// ═══════════════════════════════════════════════

function getClients(search) {
  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    return db.query(
      `SELECT * FROM wholesale_clients WHERE name LIKE ? OR phone LIKE ? OR salon_name LIKE ? ORDER BY name ASC`,
      [term, term, term]
    );
  }
  return db.query('SELECT * FROM wholesale_clients ORDER BY name ASC');
}

function getClientById(id) {
  return db.get('SELECT * FROM wholesale_clients WHERE id = ?', [id]);
}

function saveClient(data) {
  if (data.id) {
    db.run(
      `UPDATE wholesale_clients SET name=?, phone=?, salon_name=?, address=?, notes=?, updated_at=datetime('now') WHERE id=?`,
      [data.name, data.phone || null, data.salon_name || null, data.address || null, data.notes || null, data.id]
    );
    return { success: true, id: data.id };
  } else {
    const result = db.run(
      `INSERT INTO wholesale_clients (name, phone, salon_name, address, notes) VALUES (?, ?, ?, ?, ?)`,
      [data.name, data.phone || null, data.salon_name || null, data.address || null, data.notes || null]
    );
    return { success: true, id: result.lastInsertRowid };
  }
}

function deleteClient(id) {
  // لا نحذف العميل إذا عنده فواتير
  const hasInvoices = db.get('SELECT id FROM wholesale_invoices WHERE client_id = ? LIMIT 1', [id]);
  if (hasInvoices) {
    return { success: false, error: 'لا يمكن حذف العميل لوجود فواتير مرتبطة به' };
  }
  db.run('DELETE FROM wholesale_clients WHERE id = ?', [id]);
  return { success: true };
}

// ═══════════════════════════════════════════════
// فواتير الجملة
// ═══════════════════════════════════════════════

function saveWholesaleInvoice(invoiceData) {
  const invoiceNumber = generateInvoiceNumber();

  const subtotal = invoiceData.items.reduce((sum, item) => sum + item.subtotal, 0);
  const total    = Math.round(subtotal * 100) / 100;
  const paid     = invoiceData.paid || 0;
  const balance  = Math.round((total - paid) * 100) / 100;
  const status   = balance > 0 ? 'pending' : 'completed';

  db.run('BEGIN TRANSACTION');
  try {
    const invoiceResult = db.run(
      `INSERT INTO wholesale_invoices (
        invoice_number, client_id, client_name, client_phone, salon_name,
        subtotal, total, paid, balance,
        payment_method, payment_method_2, paid_amount_1, paid_amount_2,
        notes, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        invoiceNumber,
        invoiceData.client_id || null,
        invoiceData.client_name || null,
        invoiceData.client_phone || null,
        invoiceData.salon_name || null,
        subtotal,
        total,
        paid,
        balance,
        invoiceData.payment_method,
        invoiceData.payment_method_2 || null,
        invoiceData.paid_amount_1 || paid,
        invoiceData.paid_amount_2 || 0,
        invoiceData.notes || null,
        status
      ]
    );

    const invoiceId = invoiceResult.lastInsertRowid;

    for (const item of invoiceData.items) {
      const quantity    = item.quantity || 1;
      const unitPrice   = Math.round(item.cost_price * (1 + item.profit_percent / 100) * 100) / 100;
      const itemSubtotal = Math.round(unitPrice * quantity * 100) / 100;

      db.run(
        `INSERT INTO wholesale_invoice_items (
          invoice_id, product_id, product_name_ar, product_name_en,
          quantity, cost_price, profit_percent, unit_price, subtotal
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invoiceId,
          item.product_id,
          item.product_name_ar,
          item.product_name_en || '',
          quantity,
          item.cost_price,
          item.profit_percent,
          unitPrice,
          itemSubtotal
        ]
      );

      // خصم المخزون
      db.run(
        'UPDATE products SET stock = stock - ?, updated_at = datetime(\'now\') WHERE id = ?',
        [quantity, item.product_id]
      );
      db.run(
        `INSERT INTO stock_movements (product_id, movement_type, quantity, reference_type, reference_id, notes)
         VALUES (?, 'out', ?, 'wholesale_invoice', ?, ?)`,
        [item.product_id, quantity, invoiceId, `بيع جملة - ${invoiceNumber}`]
      );
    }

    // تحديث إجمالي مشتريات العميل
    if (invoiceData.client_id) {
      db.run(
        `UPDATE wholesale_clients SET total_purchases = total_purchases + ?, updated_at = datetime('now') WHERE id = ?`,
        [total, invoiceData.client_id]
      );
    }

    db.run('COMMIT');
    return { success: true, invoiceId, invoiceNumber, total, balance };
  } catch (error) {
    db.run('ROLLBACK');
    throw error;
  }
}

function getWholesaleInvoices(filters = {}) {
  let sql = `
    SELECT wi.*, wc.salon_name as client_salon_name
    FROM wholesale_invoices wi
    LEFT JOIN wholesale_clients wc ON wi.client_id = wc.id
    WHERE 1=1
  `;
  const params = [];

  if (filters.startDate) {
    sql += ' AND date(wi.created_at) >= date(?)';
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    sql += ' AND date(wi.created_at) <= date(?)';
    params.push(filters.endDate);
  }
  if (filters.clientName) {
    sql += ' AND wi.client_name LIKE ?';
    params.push(`%${filters.clientName}%`);
  }
  if (filters.status && filters.status !== 'all') {
    sql += ' AND wi.status = ?';
    params.push(filters.status);
  }

  sql += ' ORDER BY wi.created_at DESC';
  return db.query(sql, params);
}

function getWholesaleInvoiceById(id) {
  const invoice = db.get('SELECT * FROM wholesale_invoices WHERE id = ?', [id]);
  if (!invoice) return null;
  invoice.items = db.query('SELECT * FROM wholesale_invoice_items WHERE invoice_id = ?', [id]);
  return invoice;
}

function cancelWholesaleInvoice(id) {
  const invoice = getWholesaleInvoiceById(id);
  if (!invoice) return { success: false, error: 'الفاتورة غير موجودة' };
  if (invoice.status === 'cancelled') return { success: false, error: 'الفاتورة ملغاة مسبقاً' };

  db.run('BEGIN TRANSACTION');
  try {
    // إرجاع المخزون
    for (const item of invoice.items) {
      db.run('UPDATE products SET stock = stock + ?, updated_at = datetime(\'now\') WHERE id = ?', [item.quantity, item.product_id]);
      db.run(
        `INSERT INTO stock_movements (product_id, movement_type, quantity, reference_type, reference_id, notes)
         VALUES (?, 'in', ?, 'wholesale_cancel', ?, ?)`,
        [item.product_id, item.quantity, id, `إلغاء فاتورة جملة - ${invoice.invoice_number}`]
      );
    }

    // إرجاع إجمالي المشتريات
    if (invoice.client_id) {
      db.run(
        `UPDATE wholesale_clients SET total_purchases = MAX(0, total_purchases - ?), updated_at = datetime('now') WHERE id = ?`,
        [invoice.total, invoice.client_id]
      );
    }

    db.run(`UPDATE wholesale_invoices SET status='cancelled', updated_at=datetime('now') WHERE id=?`, [id]);
    db.run('COMMIT');
    return { success: true };
  } catch (error) {
    db.run('ROLLBACK');
    return { success: false, error: error.message };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// حذف فاتورة جملة نهائياً مع عكس المخزون
// ─────────────────────────────────────────────────────────────────────────────
function deleteWholesaleInvoice(id) {
  const invoice = getWholesaleInvoiceById(id);
  if (!invoice) return { success: false, error: 'الفاتورة غير موجودة' };

  db.run('BEGIN TRANSACTION');
  try {
    // إذا لم تكن ملغاة → أعد الكميات للمخزون
    if (invoice.status !== 'cancelled') {
      for (const item of invoice.items) {
        db.run(
          `UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?`,
          [item.quantity, item.product_id]
        );
        db.run(
          `INSERT INTO stock_movements (product_id, movement_type, quantity, reference_type, reference_id, notes)
           VALUES (?, 'in', ?, 'wholesale_delete', ?, ?)`,
          [item.product_id, item.quantity, id, `حذف فاتورة جملة - ${invoice.invoice_number}`]
        );
      }
      // عكس إجمالي مشتريات العميل
      if (invoice.client_id) {
        db.run(
          `UPDATE wholesale_clients SET total_purchases = MAX(0, total_purchases - ?), updated_at = datetime('now') WHERE id = ?`,
          [invoice.total, invoice.client_id]
        );
      }
    }

    db.run('DELETE FROM wholesale_invoice_items WHERE invoice_id = ?', [id]);
    db.run('DELETE FROM wholesale_invoices WHERE id = ?', [id]);
    db.run('COMMIT');
    return { success: true };
  } catch (error) {
    db.run('ROLLBACK');
    return { success: false, error: error.message };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// تعديل فاتورة جملة مع تصحيح الحسابات والمخزون
// ─────────────────────────────────────────────────────────────────────────────
function editWholesaleInvoice(id, updatedData) {
  const original = getWholesaleInvoiceById(id);
  if (!original) return { success: false, error: 'الفاتورة غير موجودة' };
  if (original.status === 'cancelled') return { success: false, error: 'لا يمكن تعديل فاتورة ملغاة' };

  db.run('BEGIN TRANSACTION');
  try {
    // ── عكس أثر المخزون للبنود الأصلية ────────────────────────────────────
    for (const oldItem of original.items) {
      db.run(
        `UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?`,
        [oldItem.quantity, oldItem.product_id]
      );
    }

    // ── حذف البنود القديمة ──────────────────────────────────────────────────
    db.run('DELETE FROM wholesale_invoice_items WHERE invoice_id = ?', [id]);

    // ── إدراج البنود الجديدة وتحديث المخزون ─────────────────────────────────
    const newSubtotal = updatedData.items.reduce((s, item) => s + (item.subtotal || 0), 0);
    for (const item of updatedData.items) {
      const quantity   = item.quantity || 1;
      const unitPrice  = Math.round(item.cost_price * (1 + item.profit_percent / 100) * 100) / 100;
      const itemSubtotal = Math.round(unitPrice * quantity * 100) / 100;

      db.run(
        `INSERT INTO wholesale_invoice_items
          (invoice_id, product_id, product_name_ar, product_name_en, quantity, cost_price, profit_percent, unit_price, subtotal)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, item.product_id, item.product_name_ar, item.product_name_en || '', quantity,
         item.cost_price, item.profit_percent, unitPrice, itemSubtotal]
      );

      db.run(
        `UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ?`,
        [quantity, item.product_id]
      );
      db.run(
        `INSERT INTO stock_movements (product_id, movement_type, quantity, reference_type, reference_id, notes)
         VALUES (?, 'out', ?, 'wholesale_invoice', ?, ?)`,
        [item.product_id, quantity, id, `تعديل فاتورة جملة - ${original.invoice_number}`]
      );
    }

    // ── تحديث إجمالي مشتريات العميل ────────────────────────────────────────
    const totalDiff = newSubtotal - original.total;
    if (original.client_id && totalDiff !== 0) {
      db.run(
        `UPDATE wholesale_clients SET total_purchases = MAX(0, total_purchases + ?), updated_at = datetime('now') WHERE id = ?`,
        [totalDiff, original.client_id]
      );
    }

    // ── تحديث رأس الفاتورة ──────────────────────────────────────────────────
    const newPaid    = updatedData.paid ?? original.paid;
    const newBalance = Math.round((newSubtotal - newPaid) * 100) / 100;
    const newStatus  = newBalance > 0 ? 'pending' : 'completed';

    db.run(
      `UPDATE wholesale_invoices SET
        client_id = ?, client_name = ?, client_phone = ?, salon_name = ?,
        subtotal = ?, total = ?, paid = ?, balance = ?, status = ?,
        notes = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [
        updatedData.client_id ?? original.client_id,
        updatedData.client_name ?? original.client_name,
        updatedData.client_phone ?? original.client_phone,
        updatedData.salon_name ?? original.salon_name,
        newSubtotal, newSubtotal, newPaid, newBalance, newStatus,
        updatedData.notes ?? original.notes,
        id
      ]
    );

    db.run('COMMIT');
    return { success: true, invoiceId: id };
  } catch (error) {
    db.run('ROLLBACK');
    return { success: false, error: error.message };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// حذف فاتورة شراء مع عكس المخزون
// ─────────────────────────────────────────────────────────────────────────────
function deletePurchaseOrder(id) {
  const orderRow = db.get('SELECT * FROM purchase_orders WHERE id = ?', [id]);
  if (!orderRow) return { success: false, error: 'الفاتورة غير موجودة' };

  const items = db.query('SELECT * FROM purchase_order_items WHERE order_id = ?', [id]);

  db.run('BEGIN TRANSACTION');
  try {
    // عكس الكميات عن المخزون
    for (const item of items) {
      db.run(
        `UPDATE products SET stock = MAX(0, stock - ?), updated_at = datetime('now') WHERE id = ?`,
        [item.quantity, item.product_id]
      );
      db.run(
        `INSERT INTO stock_movements (product_id, movement_type, quantity, reference_type, reference_id, notes)
         VALUES (?, 'out', ?, 'purchase_delete', ?, ?)`,
        [item.product_id, item.quantity, id, `حذف فاتورة شراء - ${orderRow.order_number}`]
      );
    }

    db.run('DELETE FROM purchase_order_items WHERE order_id = ?', [id]);
    db.run('DELETE FROM supplier_payments WHERE purchase_order_id = ?', [id]);
    db.run('DELETE FROM stock_movements WHERE purchase_order_id = ? AND movement_type = ?', [id, 'in']);
    db.run('DELETE FROM purchase_orders WHERE id = ?', [id]);
    db.run('COMMIT');
    return { success: true };
  } catch (error) {
    db.run('ROLLBACK');
    return { success: false, error: error.message };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// تعديل فاتورة شراء مع تصحيح الحسابات والمخزون
// ─────────────────────────────────────────────────────────────────────────────
function editPurchaseOrder(id, updatedData) {
  const orderRow = db.get('SELECT * FROM purchase_orders WHERE id = ?', [id]);
  if (!orderRow) return { success: false, error: 'الفاتورة غير موجودة' };

  const originalItems = db.query('SELECT * FROM purchase_order_items WHERE order_id = ?', [id]);

  db.run('BEGIN TRANSACTION');
  try {
    // ── عكس المخزون القديم ─────────────────────────────────────────────────
    for (const oldItem of originalItems) {
      db.run(
        `UPDATE products SET stock = MAX(0, stock - ?), updated_at = datetime('now') WHERE id = ?`,
        [oldItem.quantity, oldItem.product_id]
      );
    }

    // ── حذف البنود القديمة ─────────────────────────────────────────────────
    db.run('DELETE FROM purchase_order_items WHERE order_id = ?', [id]);

    // ── إدراج البنود الجديدة وتحديث المخزون والسعر ─────────────────────────
    let newTotal = 0;
    for (const item of updatedData.items) {
      const lineCost = (item.quantity || 0) * (item.unit_cost || 0);
      newTotal += lineCost;

      db.run(
        `INSERT INTO purchase_order_items (order_id, product_id, product_name_ar, product_name_en, quantity, unit_cost, total_cost)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, item.product_id, item.product_name_ar, item.product_name_en || '', item.quantity, item.unit_cost, lineCost]
      );

      // تحديث سعر الشراء والمخزون
      db.run(
        `UPDATE products SET stock = stock + ?, cost = ?, updated_at = datetime('now') WHERE id = ?`,
        [item.quantity, item.unit_cost, item.product_id]
      );
      db.run(
        `INSERT INTO stock_movements (product_id, movement_type, quantity, reference_type, reference_id, purchase_order_id, supplier_id, supplier_name, notes)
         VALUES (?, 'in', ?, 'purchase_order', ?, ?, ?, ?, ?)`,
        [item.product_id, item.quantity, id, id, orderRow.supplier_id, orderRow.supplier_name, `تعديل فاتورة شراء - ${orderRow.order_number}`]
      );
    }

    // ── الدفعات الحالية ─────────────────────────────────────────────────────
    const paymentsRes = db.query('SELECT SUM(amount) as total_paid FROM supplier_payments WHERE purchase_order_id = ?', [id]);
    const currentPaid = (paymentsRes && paymentsRes[0] && paymentsRes[0].total_paid) ? paymentsRes[0].total_paid : 0;
    const newRemaining = Math.max(0, newTotal - currentPaid);
    const newStatus = currentPaid === 0 ? 'unpaid' : newRemaining <= 0 ? 'paid' : 'partial';

    db.run(
      `UPDATE purchase_orders SET total_amount = ?, remaining_amount = ?, status = ?,
        notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [newTotal, newRemaining, newStatus, updatedData.notes ?? orderRow.notes, id]
    );

    db.run('COMMIT');
    return { success: true };
  } catch (error) {
    db.run('ROLLBACK');
    return { success: false, error: error.message };
  }
}

module.exports = {
  generateInvoiceNumber,
  getClients,
  getClientById,
  saveClient,
  deleteClient,
  saveWholesaleInvoice,
  getWholesaleInvoices,
  getWholesaleInvoiceById,
  cancelWholesaleInvoice,
  deleteWholesaleInvoice,
  editWholesaleInvoice,
  deletePurchaseOrder,
  editPurchaseOrder
};
