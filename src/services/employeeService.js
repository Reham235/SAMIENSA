/**
 * Employee Service
 * خدمة إدارة الموظفين والعمولات
 */

const db = require('../../database/db');

// ==================== CRUD الموظفين ====================

/**
 * جلب كل الموظفين
 */
function getAllEmployees(activeOnly = false) {
  const sql = activeOnly
    ? 'SELECT * FROM employees WHERE is_active = 1 ORDER BY display_order ASC, id ASC'
    : 'SELECT * FROM employees ORDER BY display_order ASC, id ASC';
  return db.query(sql);
}

/**
 * جلب موظف بالمعرف
 */
function getEmployeeById(id) {
  return db.get('SELECT * FROM employees WHERE id = ?', [id]);
}

/**
 * إضافة موظف جديد
 */
function createEmployee(data) {
  const role = data.role || 'barber';
  // managers take full amount, assistants get daily/weekly allowance, barbers get configurable commission %
  const commissionValue = role === 'manager' ? 100 : (role === 'assistant' ? 0 : (parseFloat(data.commission_value) || 50));
  const dailyAllowance = role === 'assistant' ? (parseFloat(data.daily_allowance) || 0) : 0;
  const weeklyAllowance = role === 'assistant' ? (parseFloat(data.weekly_allowance) || 0) : 0;
  const result = db.run(
    `INSERT INTO employees (name, phone, role, commission_type, commission_value, base_salary, daily_allowance, weekly_allowance, is_active, created_at, updated_at)
     VALUES (?, ?, ?, 'percentage', ?, 0, ?, ?, 1, datetime('now'), datetime('now'))`,
    [
      data.name,
      data.phone || null,
      role,
      commissionValue,
      dailyAllowance,
      weeklyAllowance
    ]
  );
  return { ...result, id: result.lastInsertRowid };
}

/**
 * تعديل موظف
 */
function updateEmployee(id, data) {
  const role = data.role || 'barber';
  const commissionValue = role === 'manager' ? 100 : (role === 'assistant' ? 0 : (parseFloat(data.commission_value) || 50));
  const dailyAllowance = role === 'assistant' ? (parseFloat(data.daily_allowance) || 0) : 0;
  const weeklyAllowance = role === 'assistant' ? (parseFloat(data.weekly_allowance) || 0) : 0;
  return db.run(
    `UPDATE employees SET
       name = ?, phone = ?, role = ?,
       commission_type = 'percentage', commission_value = ?,
       daily_allowance = ?, weekly_allowance = ?,
       base_salary = 0, updated_at = datetime('now')
     WHERE id = ?`,
    [
      data.name,
      data.phone || null,
      role,
      commissionValue,
      dailyAllowance,
      weeklyAllowance,
      id
    ]
  );
}

/**
 * حذف موظف (soft delete - يغيّر is_active)
 */
function deleteEmployee(id) {
  return db.run('DELETE FROM employees WHERE id = ?', [id]);
}

/**
 * تفعيل / تعطيل موظف
 */
function toggleEmployeeActive(id, isActive) {
  return db.run(
    `UPDATE employees SET is_active = ?, updated_at = datetime('now') WHERE id = ?`,
    [isActive ? 1 : 0, id]
  );
}

// ==================== تقارير الموظفين ====================

/**
 * حساب عمولة خدمة واحدة
 * @param {Object} employee - بيانات الموظف
 * @param {number} servicePrice - سعر الخدمة
 */
function calculateCommission(employee, servicePrice) {
  if (!employee || !servicePrice) return 0;
  if (employee.commission_type === 'percentage') {
    return Math.round(servicePrice * (employee.commission_value / 100) * 100) / 100;
  } else {
    // fixed per service
    return employee.commission_value || 0;
  }
}

/**
 * تقرير الموظف في فترة زمنية
 * @param {number} employeeId
 * @param {string} startDate - YYYY-MM-DD
 * @param {string} endDate   - YYYY-MM-DD
 */
function getEmployeeReport(employeeId, startDate, endDate) {
  const employee = getEmployeeById(employeeId);
  if (!employee) return null;

  // إجمالي المبيعات المنسوبة للموظف
  const summary = db.get(
    `SELECT
       COUNT(ec.id)                             AS total_services,
       COALESCE(SUM(ec.service_price), 0)       AS total_sales
     FROM employee_commissions ec
     WHERE ec.employee_id = ?
       AND ec.commission_date BETWEEN ? AND ?`,
    [employeeId, startDate, endDate]
  );

  // تفاصيل الفواتير (خدمات فقط — المشروبات والمنتجات مستثناة)
  const invoices = db.query(
    `SELECT
       i.invoice_number,
       i.customer_name,
       DATE(i.created_at) AS invoice_date,
       GROUP_CONCAT(ec.service_name, ' + ') AS service_name,
       SUM(ec.service_price) AS service_price,
       SUM(ec.commission_amount) AS employee_share
     FROM employee_commissions ec
     JOIN invoices i ON i.id = ec.invoice_id
     WHERE ec.employee_id = ?
       AND ec.commission_date BETWEEN ? AND ?
     GROUP BY i.id
     ORDER BY i.created_at DESC`,
    [employeeId, startDate, endDate]
  );

  const totalSales = summary?.total_sales || 0;
  const commissionPct = employee.commission_value || 50;
  const employeeShare = totalSales * (commissionPct / 100);

  // For assistants: load payment history
  let payments = [];
  let totalPaid = 0;
  if (employee.role === 'assistant') {
    payments = db.query(
      `SELECT * FROM employee_payments WHERE employee_id = ? AND payment_date BETWEEN ? AND ? ORDER BY payment_date DESC`,
      [employeeId, startDate, endDate]
    );
    totalPaid = payments.reduce((s, p) => s + (p.amount || 0), 0);
  }

  // Loans for ALL roles
  const loans = db.query(
    `SELECT * FROM employee_loans WHERE employee_id = ? AND loan_date BETWEEN ? AND ? ORDER BY loan_date DESC`,
    [employeeId, startDate, endDate]
  );
  const totalLoans = loans.reduce((s, l) => s + (l.amount || 0), 0);

  return {
    employee,
    period: { startDate, endDate },
    totalServices: summary?.total_services || 0,
    totalSales,
    employeeShare,
    commissionPct,
    invoices,
    payments,
    totalPaid,
    loans,
    totalLoans
  };
}

/**
 * تقرير عام لكل الموظفين في فترة زمنية (خدمات فقط)
 */
function getAllEmployeesReport(startDate, endDate) {
  return db.query(
    `SELECT
       e.id,
       e.name,
       e.role,
       e.commission_value,
       e.daily_allowance,
       e.weekly_allowance,
       COUNT(ec.id)                                                      AS total_services,
       COALESCE(SUM(ec.service_price), 0)                               AS total_sales,
       COALESCE(SUM(ec.commission_amount), 0)                           AS employee_share
     FROM employees e
     LEFT JOIN employee_commissions ec
       ON ec.employee_id = e.id
       AND ec.commission_date BETWEEN ? AND ?
     WHERE e.is_active = 1
     GROUP BY e.id
     ORDER BY total_sales DESC`,
    [startDate, endDate]
  );
}

/**
 * تسجيل سلفة لموظف
 */
function addEmployeeLoan(employeeId, amount, loanDate, reason) {
  const result = db.run(
    `INSERT INTO employee_loans (employee_id, amount, loan_date, reason, created_at)
     VALUES (?, ?, ?, ?, datetime('now'))`,
    [employeeId, amount, loanDate || new Date().toISOString().slice(0, 10), reason || null]
  );
  return { ...result, id: result.lastInsertRowid };
}

/**
 * جلب سجل السلف لموظف
 */
function getEmployeeLoans(employeeId, startDate, endDate) {
  const sql = startDate && endDate
    ? `SELECT * FROM employee_loans WHERE employee_id = ? AND loan_date BETWEEN ? AND ? ORDER BY loan_date DESC, created_at DESC`
    : `SELECT * FROM employee_loans WHERE employee_id = ? ORDER BY loan_date DESC, created_at DESC LIMIT 50`;
  const params = startDate && endDate ? [employeeId, startDate, endDate] : [employeeId];
  return db.query(sql, params);
}

/**
 * تسجيل دفعة للمساعد (يومية أو أسبوعية)
 */
function addEmployeePayment(employeeId, amount, paymentType, paymentDate, notes) {
  const result = db.run(
    `INSERT INTO employee_payments (employee_id, amount, payment_type, payment_date, notes, created_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))`,
    [employeeId, amount, paymentType || 'daily', paymentDate || new Date().toISOString().slice(0, 10), notes || null]
  );
  return { ...result, id: result.lastInsertRowid };
}

/**
 * جلب سجل الدفعات للمساعد
 */
function getEmployeePayments(employeeId, startDate, endDate) {
  const sql = startDate && endDate
    ? `SELECT * FROM employee_payments WHERE employee_id = ? AND payment_date BETWEEN ? AND ? ORDER BY payment_date DESC, created_at DESC`
    : `SELECT * FROM employee_payments WHERE employee_id = ? ORDER BY payment_date DESC, created_at DESC LIMIT 50`;
  const params = startDate && endDate ? [employeeId, startDate, endDate] : [employeeId];
  return db.query(sql, params);
}

/**
 * تحديث ترتيب موظف
 */
function updateEmployeeOrder(employeeId, newOrder) {
  return db.run('UPDATE employees SET display_order = ? WHERE id = ?', [newOrder, employeeId]);
}

/**
 * إعادة ترتيب جميع الموظفين دفعة واحدة
 * يقبل مصفوفة من {id, display_order}
 */
function reorderEmployees(orderedList) {
  for (const item of orderedList) {
    db.run('UPDATE employees SET display_order = ? WHERE id = ?', [item.display_order, item.id]);
  }
  return true;
}

module.exports = {
  getAllEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  toggleEmployeeActive,
  calculateCommission,
  getEmployeeReport,
  getAllEmployeesReport,
  addEmployeePayment,
  getEmployeePayments,
  addEmployeeLoan,
  getEmployeeLoans,
  updateEmployeeOrder,
  reorderEmployees
};
