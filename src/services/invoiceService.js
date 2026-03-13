/**
 * Invoice Service
 * خدمة إدارة الفواتير - إنشاء، حساب، حفظ الفواتير
 */

const db = require('../../database/db');
const employeeService = require('./employeeService');

/**
 * توليد رقم فاتورة فريد - synchronous مع حماية من التعارض
 * Format: INV-YYYYMMDD-XXX
 */
function generateInvoiceNumber() {
  const today = new Date();
  const year  = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day   = String(today.getDate()).padStart(2, '0');
  const dateStr = `${year}${month}${day}`;
  const prefix  = `INV-${dateStr}-`;

  // عدّ كل الفواتير التي تبدأ بنفس البادئة اليوم (أكثر موثوقية من آخر رقم)
  const row = db.get(
    `SELECT COUNT(*) as cnt FROM invoices WHERE invoice_number LIKE ?`,
    [`${prefix}%`]
  );
  const count = (row && row.cnt) ? parseInt(row.cnt) : 0;

  // ابدأ من count+1 وتأكد أن الرقم غير موجود
  let sequence = count + 1;
  let candidate;
  do {
    candidate = `${prefix}${String(sequence).padStart(3, '0')}`;
    const exists = db.get('SELECT id FROM invoices WHERE invoice_number = ?', [candidate]);
    if (!exists) break;
    sequence++;
  } while (true);

  return candidate;
}

/**
 * حساب الخصم
 * @param {number} subtotal - الإجمالي الفرعي
 * @param {string} discountType - نوع الخصم: 'percentage' أو 'fixed'
 * @param {number} discountValue - قيمة الخصم
 * @returns {number} - مبلغ الخصم
 */
function calculateDiscount(subtotal, discountType, discountValue) {
  if (!discountValue || discountValue <= 0) {
    return 0;
  }
  
  if (discountType === 'percentage') {
    // خصم نسبي
    const discount = (subtotal * discountValue) / 100;
    return Math.round(discount * 100) / 100; // تقريب لرقمين عشريين
  } else if (discountType === 'fixed') {
    // خصم ثابت
    return Math.min(discountValue, subtotal); // لا يتجاوز الإجمالي
  }
  
  return 0;
}

/**
 * حساب الإجمالي الفرعي من قائمة الأصناف
 * @param {Array} items - قائمة الأصناف
 * @returns {number} - الإجمالي الفرعي
 */
function calculateSubtotal(items) {
  if (!items || items.length === 0) {
    return 0;
  }
  
  const subtotal = items.reduce((total, item) => {
    const quantity = item.quantity || 1;
    const price = item.unit_price || item.price || 0;
    return total + (quantity * price);
  }, 0);
  
  return Math.round(subtotal * 100) / 100;
}

/**
 * حساب الإجمالي النهائي
 * @param {number} subtotal - الإجمالي الفرعي
 * @param {number} discountAmount - مبلغ الخصم
 * @returns {number} - الإجمالي النهائي
 */
function calculateTotal(subtotal, discountAmount) {
  const total = subtotal - (discountAmount || 0);
  return Math.max(0, Math.round(total * 100) / 100);
}

/**
 * التحقق من صحة بيانات الفاتورة
 * @param {Object} invoiceData - بيانات الفاتورة
 * @returns {Object} - {valid: boolean, errors: Array}
 */
function validateInvoice(invoiceData) {
  const errors = [];
  
  // التحقق من وجود أصناف
  if (!invoiceData.items || invoiceData.items.length === 0) {
    errors.push('يجب إضافة صنف واحد على الأقل');
  }
  
  // التحقق من الأصناف
  if (invoiceData.items) {
    invoiceData.items.forEach((item, index) => {
      if (!item.item_type) {
        errors.push(`الصنف رقم ${index + 1}: نوع الصنف مطلوب`);
      }
      if (!item.item_id) {
        errors.push(`الصنف رقم ${index + 1}: معرف الصنف مطلوب`);
      }
      if (!item.unit_price || item.unit_price <= 0) {
        errors.push(`الصنف رقم ${index + 1}: السعر غير صحيح`);
      }
      if (!item.quantity || item.quantity <= 0) {
        errors.push(`الصنف رقم ${index + 1}: الكمية غير صحيحة`);
      }
    });
  }
  
  // التحقق من طريقة الدفع
  if (!invoiceData.payment_method) {
    errors.push('طريقة الدفع مطلوبة');
  }
  
  // التحقق من المبلغ المدفوع
  const total = invoiceData.total || 0;
  const paid = invoiceData.paid || 0;
  
  if (paid < 0) {
    errors.push('المبلغ المدفوع لا يمكن أن يكون سالباً');
  }
  
  // التحقق من المبلغ المدفوع في حالة الدفع المقسم
  if (invoiceData.payment_method_2) {
    const paid1 = invoiceData.paid_amount_1 || 0;
    const paid2 = invoiceData.paid_amount_2 || 0;
    
    if (paid1 < 0 || paid2 < 0) {
      errors.push('مبالغ الدفع لا يمكن أن تكون سالبة');
    }
    
    if (paid1 + paid2 !== paid) {
      errors.push('مجموع مبالغ الدفع لا يساوي المبلغ المدفوع');
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * التحقق من توفر المخزون للمنتجات
 * @param {Array} items - قائمة الأصناف
 * @returns {Promise<Object>} - {available: boolean, errors: Array}
 */
async function checkStockAvailability(items) {
  const errors = [];
  
  // فلترة المنتجات فقط
  const products = items.filter(item => item.item_type === 'product');
  
  for (const item of products) {
    const product = await db.get(
      'SELECT id, name_ar, stock FROM products WHERE id = ?',
      [item.item_id]
    );
    
    if (!product) {
      errors.push(`المنتج ${item.item_name_ar} غير موجود`);
      continue;
    }
    
    const requiredQuantity = item.quantity || 1;
    if (product.stock < requiredQuantity) {
      errors.push(`${product.name_ar}: المخزون غير كافٍ (متوفر: ${product.stock}, مطلوب: ${requiredQuantity})`);
    }
  }
  
  return {
    available: errors.length === 0,
    errors
  };
}

/**
 * حفظ الفاتورة (Transaction)
 * @param {Object} invoiceData - بيانات الفاتورة
 * @returns {Promise<Object>} - {success: boolean, invoiceId: number, invoiceNumber: string, error: string}
 */
async function saveInvoice(invoiceData) {
  try {
    // 1. التحقق من صحة البيانات
    const validation = validateInvoice(invoiceData);
    if (!validation.valid) {
      return {
        success: false,
        error: validation.errors.join('\n')
      };
    }
    
    // 2. التحقق من توفر المخزون
    const stockCheck = await checkStockAvailability(invoiceData.items);
    if (!stockCheck.available) {
      return {
        success: false,
        error: stockCheck.errors.join('\n')
      };
    }
    
    // 3. توليد رقم الفاتورة (synchronous)
    const invoiceNumber = generateInvoiceNumber();
    
    // 4. حساب الإجماليات
    const subtotal = calculateSubtotal(invoiceData.items);
    const discountAmount = calculateDiscount(
      subtotal,
      invoiceData.discount_type,
      invoiceData.discount_value
    );
    const total = calculateTotal(subtotal, discountAmount);
    
    // 5. حساب الرصيد/العودة
    const paid = invoiceData.paid || 0;
    const balance = total - paid; // موجب = رصيد متبقي، سالب = عودة
    
    // 6. تحديد حالة الفاتورة
    const status = balance > 0 ? 'pending' : 'completed';
    
    // بدء Transaction
    await db.run('BEGIN TRANSACTION');
    
    try {
      // 7. حفظ الفاتورة في جدول invoices
      const createdAt = invoiceData.created_at
        ? new Date(invoiceData.created_at).toISOString().replace('T', ' ').slice(0, 19)
        : null;

      const invoiceResult = await db.run(
        `INSERT INTO invoices (
          invoice_number, customer_id, customer_name, customer_phone,
          subtotal, discount_type, discount_value, discount_amount,
          total, paid, balance, payment_method, payment_method_2,
          paid_amount_1, paid_amount_2, notes, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
        [
          invoiceNumber,
          invoiceData.customer_id || null,
          invoiceData.customer_name || null,
          invoiceData.customer_phone || null,
          subtotal,
          invoiceData.discount_type || null,
          invoiceData.discount_value || 0,
          discountAmount,
          total,
          paid,
          balance,
          invoiceData.payment_method,
          invoiceData.payment_method_2 || null,
          invoiceData.paid_amount_1 || paid,
          invoiceData.paid_amount_2 || 0,
          invoiceData.notes || null,
          status,
          createdAt
        ]
      );
      
      const invoiceId = invoiceResult.lastInsertRowid;
      
      // 8. حفظ أصناف الفاتورة في جدول invoice_items
      for (const item of invoiceData.items) {
        const quantity = item.quantity || 1;
        const unitPrice = item.unit_price || item.price || 0;
        const itemSubtotal = quantity * unitPrice;

        // حساب العمولة لبنود الخدمات فقط
        let commissionAmount = 0;
        let employeeObj = null;
        if (item.item_type === 'service' && item.employee_id) {
          employeeObj = employeeService.getEmployeeById(item.employee_id);
          if (employeeObj) {
            commissionAmount = employeeService.calculateCommission(employeeObj, unitPrice) * quantity;
          }
        }

        const itemResult = await db.run(
          `INSERT INTO invoice_items (
            invoice_id, item_type, item_id, item_name_ar, item_name_en,
            quantity, unit_price, subtotal, notes,
            employee_id, employee_name, commission_amount
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            invoiceId,
            item.item_type,
            item.item_id,
            item.item_name_ar,
            item.item_name_en,
            quantity,
            unitPrice,
            itemSubtotal,
            item.notes || null,
            item.employee_id || null,
            item.employee_name || null,
            commissionAmount
          ]
        );

        const invoiceItemId = itemResult.lastInsertRowid;

        // سجّل العمولة في جدول employee_commissions إن وُجدت
        if (item.item_type === 'service' && item.employee_id && commissionAmount > 0 && employeeObj) {
          await db.run(
            `INSERT INTO employee_commissions (
              employee_id, invoice_id, invoice_item_id,
              service_name, service_price,
              commission_type, commission_value, commission_amount,
              commission_date, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, DATE('now'), datetime('now'))`,
            [
              item.employee_id,
              invoiceId,
              invoiceItemId,
              item.item_name_ar,
              unitPrice * quantity,
              employeeObj.commission_type,
              employeeObj.commission_value,
              commissionAmount
            ]
          );
        }
        
        // 9. تحديث المخزون للمنتجات
        if (item.item_type === 'product') {
          // خصم الكمية من المخزون
          await db.run(
            'UPDATE products SET stock = stock - ?, updated_at = datetime(\'now\') WHERE id = ?',
            [quantity, item.item_id]
          );
          
          // تسجيل حركة المخزون
          await db.run(
            `INSERT INTO stock_movements (
              product_id, movement_type, quantity, reference_type, reference_id, notes
            ) VALUES (?, ?, ?, ?, ?, ?)`,
            [
              item.item_id,
              'out',
              quantity,
              'invoice',
              invoiceId,
              `بيع - فاتورة ${invoiceNumber}`
            ]
          );
        }
      }
      
      // 10. تحديث إحصائيات العميل
      if (invoiceData.customer_id) {
        await db.run(
          `UPDATE customers SET 
            total_spent = total_spent + ?,
            total_visits = total_visits + 1,
            updated_at = datetime('now')
          WHERE id = ?`,
          [total, invoiceData.customer_id]
        );
      }
      
      // إتمام Transaction
      await db.run('COMMIT');
      
      return {
        success: true,
        invoiceId,
        invoiceNumber,
        total,
        balance
      };
      
    } catch (error) {
      // التراجع عن Transaction في حالة الخطأ
      await db.run('ROLLBACK');
      throw error;
    }
    
  } catch (error) {
    console.error('Error saving invoice:', error);
    return {
      success: false,
      error: error.message || 'حدث خطأ أثناء حفظ الفاتورة'
    };
  }
}

/**
 * تحديث الفاتورة (Transaction)
 * @param {number} invoiceId - معرف الفاتورة
 * @param {Object} invoiceData - بيانات الفاتورة المحدثة
 * @returns {Promise<Object>}
 */
async function updateInvoice(invoiceId, invoiceData) {
  try {
    const validation = validateInvoice(invoiceData);
    if (!validation.valid) {
      return { success: false, error: validation.errors.join('\n') };
    }

    const oldInvoice = await getInvoiceById(invoiceId);
    if (!oldInvoice) {
      return { success: false, error: 'الفاتورة غير موجودة' };
    }
    
    if (oldInvoice.status === 'cancelled') {
        return { success: false, error: 'لا يمكن تعديل فاتورة ملغاة' };
    }
    
    // التحقق من المخزون الصافي (Delta)
    const productDelta = {};
    for (const item of oldInvoice.items) {
      if (item.item_type === 'product') {
        productDelta[item.item_id] = -(item.quantity || 1); 
      }
    }
    for (const item of invoiceData.items) {
      if (item.item_type === 'product') {
        productDelta[item.item_id] = (productDelta[item.item_id] || 0) + (item.quantity || 1);
      }
    }

    const errors = [];
    for (const productId in productDelta) {
      const delta = productDelta[productId];
      if (delta > 0) { // نحتاج كمية إضافية
        const product = await db.get('SELECT id, name_ar, stock FROM products WHERE id = ?', [productId]);
        if (!product) {
          errors.push(`المنتج معرف ${productId} غير موجود`);
        } else if (product.stock < delta) {
          errors.push(`${product.name_ar}: المخزون غير كافٍ (متوفر: ${product.stock}, مطلوب إضافي: ${delta})`);
        }
      }
    }
    if (errors.length > 0) {
      return { success: false, error: errors.join('\n') };
    }

    const subtotal = calculateSubtotal(invoiceData.items);
    const discountAmount = calculateDiscount(
      subtotal,
      invoiceData.discount_type,
      invoiceData.discount_value
    );
    const total = calculateTotal(subtotal, discountAmount);
    const paid = invoiceData.paid || 0;
    const balance = total - paid;
    const status = balance > 0 ? 'pending' : 'completed';

    await db.run('BEGIN TRANSACTION');
    try {
      // 1. استرجاع المخزون القديم
      const oldProducts = oldInvoice.items.filter(item => item.item_type === 'product');
      for (const item of oldProducts) {
        await db.run('UPDATE products SET stock = stock + ?, updated_at = datetime(\'now\') WHERE id = ?', [item.quantity, item.item_id]);
      }
      
      // 2. استرجاع بيانات العميل
      if (oldInvoice.customer_id) {
        await db.run(`UPDATE customers SET 
            total_spent = MAX(0, total_spent - ?),
            total_visits = CASE WHEN total_visits > 0 THEN total_visits - 1 ELSE 0 END,
            updated_at = datetime('now')
          WHERE id = ?`, [oldInvoice.total, oldInvoice.customer_id]);
      }

      // 3. مسح السجلات المرتبطة
      await db.run('DELETE FROM invoice_items WHERE invoice_id = ?', [invoiceId]);
      await db.run('DELETE FROM employee_commissions WHERE invoice_id = ?', [invoiceId]);
      
      const createdAt = invoiceData.created_at || oldInvoice.created_at;

      // 4. تحديث الفاتورة
      await db.run(
        `UPDATE invoices SET
          customer_id = ?, customer_name = ?, customer_phone = ?,
          subtotal = ?, discount_type = ?, discount_value = ?, discount_amount = ?,
          total = ?, paid = ?, balance = ?, payment_method = ?, payment_method_2 = ?,
          paid_amount_1 = ?, paid_amount_2 = ?, notes = ?, status = ?, updated_at = datetime('now'), created_at = ?
         WHERE id = ?`,
        [
          invoiceData.customer_id || null,
          invoiceData.customer_name || null,
          invoiceData.customer_phone || null,
          subtotal,
          invoiceData.discount_type || null,
          invoiceData.discount_value || 0,
          discountAmount,
          total,
          paid,
          balance,
          invoiceData.payment_method,
          invoiceData.payment_method_2 || null,
          invoiceData.paid_amount_1 || paid,
          invoiceData.paid_amount_2 || 0,
          invoiceData.notes || null,
          status,
          createdAt,
          invoiceId
        ]
      );
      
      // 5. إضافة الأصناف الجديدة واحتساب العمولات والمخزون
      for (const item of invoiceData.items) {
        const quantity = item.quantity || 1;
        const unitPrice = item.unit_price || item.price || 0;
        const itemSubtotal = quantity * unitPrice;

        let commissionAmount = 0;
        let employeeObj = null;
        if (item.item_type === 'service' && item.employee_id) {
          employeeObj = employeeService.getEmployeeById(item.employee_id);
          if (employeeObj) {
            commissionAmount = employeeService.calculateCommission(employeeObj, unitPrice) * quantity;
          }
        }

        const itemResult = await db.run(
          `INSERT INTO invoice_items (
            invoice_id, item_type, item_id, item_name_ar, item_name_en,
            quantity, unit_price, subtotal, notes,
            employee_id, employee_name, commission_amount
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            invoiceId, item.item_type, item.item_id, item.item_name_ar, item.item_name_en,
            quantity, unitPrice, itemSubtotal, item.notes || null,
            item.employee_id || null, item.employee_name || null, commissionAmount
          ]
        );
        const invoiceItemId = itemResult.lastInsertRowid;

        if (item.item_type === 'service' && item.employee_id && commissionAmount > 0 && employeeObj) {
          await db.run(
            `INSERT INTO employee_commissions (
              employee_id, invoice_id, invoice_item_id,
              service_name, service_price,
              commission_type, commission_value, commission_amount,
              commission_date, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, DATE('now'), datetime('now'))`,
            [
              item.employee_id, invoiceId, invoiceItemId, item.item_name_ar,
              unitPrice * quantity, employeeObj.commission_type, employeeObj.commission_value, commissionAmount
            ]
          );
        }
        
        if (item.item_type === 'product') {
          await db.run('UPDATE products SET stock = stock - ?, updated_at = datetime(\'now\') WHERE id = ?', [quantity, item.item_id]);
          await db.run(
            `INSERT INTO stock_movements (product_id, movement_type, quantity, reference_type, reference_id, notes)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [item.item_id, 'out', quantity, 'invoice_update', invoiceId, `تعديل فاتورة ${oldInvoice.invoice_number}`]
          );
        }
      }

      // 6. تحديث بيانات العميل 
      if (invoiceData.customer_id) {
        await db.run(`UPDATE customers SET 
            total_spent = total_spent + ?,
            total_visits = total_visits + 1,
            updated_at = datetime('now')
          WHERE id = ?`, [total, invoiceData.customer_id]);
      }

      await db.run('COMMIT');
      
      return {
        success: true,
        invoiceId,
        invoiceNumber: oldInvoice.invoice_number,
        total,
        balance
      };
    } catch (error) {
      await db.run('ROLLBACK');
      throw error;
    }
  } catch (error) {
    console.error('Error updating invoice:', error);
    return { success: false, error: error.message || 'حدث خطأ أثناء تحديث الفاتورة' };
  }
}

/**
 * الحصول على فاتورة بالمعرف
 * @param {number} invoiceId - معرف الفاتورة
 * @returns {Promise<Object>} - بيانات الفاتورة مع الأصناف
 */
async function getInvoiceById(invoiceId) {
  try {
    // الحصول على بيانات الفاتورة
    const invoice = await db.get(
      'SELECT * FROM invoices WHERE id = ?',
      [invoiceId]
    );
    
    if (!invoice) {
      return null;
    }
    
    // الحصول على أصناف الفاتورة
    const items = await db.query(
      'SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id',
      [invoiceId]
    );
    
    return {
      ...invoice,
      items
    };
    
  } catch (error) {
    console.error('Error getting invoice:', error);
    return null;
  }
}

/**
 * الحصول على فاتورة برقم الفاتورة
 * @param {string} invoiceNumber - رقم الفاتورة
 * @returns {Promise<Object>} - بيانات الفاتورة مع الأصناف
 */
async function getInvoiceByNumber(invoiceNumber) {
  try {
    const invoice = await db.get(
      'SELECT * FROM invoices WHERE invoice_number = ?',
      [invoiceNumber]
    );
    
    if (!invoice) {
      return null;
    }
    
    return await getInvoiceById(invoice.id);
    
  } catch (error) {
    console.error('Error getting invoice by number:', error);
    return null;
  }
}

/**
 * تحديث حالة الفاتورة
 * @param {number} invoiceId - معرف الفاتورة
 * @param {string} status - الحالة الجديدة
 * @returns {Promise<boolean>} - نجحت العملية أم لا
 */
async function updateInvoiceStatus(invoiceId, status) {
  try {
    await db.run(
      'UPDATE invoices SET status = ?, updated_at = datetime(\'now\') WHERE id = ?',
      [status, invoiceId]
    );
    return true;
  } catch (error) {
    console.error('Error updating invoice status:', error);
    return false;
  }
}

/**
 * إلغاء فاتورة (استرجاع المخزون)
 * @param {number} invoiceId - معرف الفاتورة
 * @returns {Promise<Object>} - {success: boolean, error: string}
 */
async function cancelInvoice(invoiceId) {
  try {
    // الحصول على الفاتورة
    const invoice = await getInvoiceById(invoiceId);
    
    if (!invoice) {
      return {
        success: false,
        error: 'الفاتورة غير موجودة'
      };
    }
    
    if (invoice.status === 'cancelled') {
      return {
        success: false,
        error: 'الفاتورة ملغاة مسبقاً'
      };
    }
    
    await db.run('BEGIN TRANSACTION');
    
    try {
      // استرجاع المخزون للمنتجات
      const products = invoice.items.filter(item => item.item_type === 'product');
      
      for (const item of products) {
        // إضافة الكمية للمخزون
        await db.run(
          'UPDATE products SET stock = stock + ?, updated_at = datetime(\'now\') WHERE id = ?',
          [item.quantity, item.item_id]
        );
        
        // تسجيل حركة المخزون
        await db.run(
          `INSERT INTO stock_movements (
            product_id, movement_type, quantity, reference_type, reference_id, notes
          ) VALUES (?, ?, ?, ?, ?, ?)`,
          [
            item.item_id,
            'in',
            item.quantity,
            'invoice_cancel',
            invoiceId,
            `إلغاء فاتورة ${invoice.invoice_number}`
          ]
        );
      }
      
      // تحديث إحصائيات العميل
      if (invoice.customer_id) {
        await db.run(
          `UPDATE customers SET 
            total_spent = total_spent - ?,
            total_visits = CASE WHEN total_visits > 0 THEN total_visits - 1 ELSE 0 END,
            updated_at = datetime('now')
          WHERE id = ?`,
          [invoice.total, invoice.customer_id]
        );
      }
      
      // تحديث حالة الفاتورة
      await db.run(
        'UPDATE invoices SET status = ?, updated_at = datetime(\'now\') WHERE id = ?',
        ['cancelled', invoiceId]
      );
      
      await db.run('COMMIT');
      
      return {
        success: true
      };
      
    } catch (error) {
      await db.run('ROLLBACK');
      throw error;
    }
    
  } catch (error) {
    console.error('Error cancelling invoice:', error);
    return {
      success: false,
      error: error.message || 'حدث خطأ أثناء إلغاء الفاتورة'
    };
  }
}

async function deleteInvoice(invoiceId) {
  try {
    // Get basic invoice info directly (sync, no complex join)
    const invoice = db.get('SELECT id, status, total, customer_id FROM invoices WHERE id = ?', [invoiceId]);

    if (!invoice) {
      return { success: false, error: 'الفاتورة غير موجودة' };
    }

    // If not already cancelled, restore product stock and fix customer stats
    if (invoice.status !== 'cancelled') {
      const productItems = db.query(
        'SELECT item_id, quantity FROM invoice_items WHERE invoice_id = ? AND item_type = ?',
        [invoiceId, 'product']
      );
      for (const item of productItems) {
        db.run('UPDATE products SET stock = stock + ?, updated_at = datetime(\'now\') WHERE id = ?',
          [item.quantity, item.item_id]);
      }

      if (invoice.customer_id) {
        db.run(
          `UPDATE customers SET
            total_spent = MAX(0, total_spent - ?),
            total_visits = CASE WHEN total_visits > 0 THEN total_visits - 1 ELSE 0 END,
            updated_at = datetime('now')
          WHERE id = ?`,
          [invoice.total, invoice.customer_id]
        );
      }
    }

    // Delete all related records then the invoice itself
    db.run('DELETE FROM employee_commissions WHERE invoice_id = ?', [invoiceId]);
    db.run('DELETE FROM customer_payments WHERE invoice_id = ?', [invoiceId]);
    db.run('DELETE FROM invoice_items WHERE invoice_id = ?', [invoiceId]);
    db.run('DELETE FROM invoices WHERE id = ?', [invoiceId]);

    return { success: true };
  } catch (error) {
    console.error('Error deleting invoice:', error);
    return { success: false, error: error.message || 'حدث خطأ أثناء حذف الفاتورة' };
  }
}

async function deleteCustomerWithAllInvoices(customerId) {
  try {
    // Get all invoices for this customer
    const invoices = db.query(
      'SELECT id FROM invoices WHERE customer_id = ?',
      [customerId]
    );

    // Delete each invoice fully (employee commissions, payments, items, invoice row)
    for (const inv of invoices) {
      db.run('DELETE FROM employee_commissions WHERE invoice_id = ?', [inv.id]);
      db.run('DELETE FROM customer_payments WHERE invoice_id = ?', [inv.id]);
      db.run('DELETE FROM invoice_items WHERE invoice_id = ?', [inv.id]);
      db.run('DELETE FROM invoices WHERE id = ?', [inv.id]);
    }

    // Delete any payments tied only to this customer (with no invoice)
    db.run('DELETE FROM customer_payments WHERE customer_id = ? AND invoice_id IS NULL', [customerId]);

    // Delete customer's appointments
    db.run('DELETE FROM appointments WHERE customer_id = ?', [customerId]);

    // Delete customer's queue records
    db.run('DELETE FROM queue WHERE customer_id = ?', [customerId]);

    // Finally delete the customer
    db.run('DELETE FROM customers WHERE id = ?', [customerId]);

    return { success: true };
  } catch (error) {
    console.error('Error deleting customer with invoices:', error);
    return { success: false, error: error.message };
  }
}

module.exports = {
  generateInvoiceNumber,
  calculateDiscount,
  calculateSubtotal,
  calculateTotal,
  validateInvoice,
  checkStockAvailability,
  saveInvoice,
  updateInvoice,
  getInvoiceById,
  getInvoiceByNumber,
  updateInvoiceStatus,
  cancelInvoice,
  deleteInvoice,
  deleteCustomerWithAllInvoices
};
