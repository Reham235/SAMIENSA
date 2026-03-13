/**
 * Appointments Service
 * خدمة إدارة المواعيد - إنشاء، تحديث، إلغاء المواعيد
 */

const db = require('../../database/db');

/**
 * إضافة موعد جديد
 * @param {Object} appointmentData - بيانات الموعد
 * @returns {Promise<Object>}
 */
async function createAppointment(appointmentData) {
  const {
    customer_id = null,
    customer_name,
    customer_phone = '',
    appointment_date,
    appointment_time,
    service_id = null,
    service_name,
    duration_minutes = 30,
    notes = '',
    reminder_enabled = true,
    employee_id = null
  } = appointmentData;

  const result = await db.run(
    `INSERT INTO appointments (
      customer_id, customer_name, customer_phone,
      appointment_date, appointment_time,
      service_id, service_name, duration_minutes,
      status, notes, reminder_sent, employee_id, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
    [
      customer_id,
      customer_name,
      customer_phone,
      appointment_date,
      appointment_time,
      service_id,
      service_name,
      duration_minutes,
      'scheduled',
      notes,
      reminder_enabled ? 0 : 1,
      employee_id
    ]
  );

  return await db.get('SELECT * FROM appointments WHERE id = ?', [result.lastInsertRowid]);
}

/**
 * تحديث موعد موجود
 * @param {number} appointmentId - معرف الموعد
 * @param {Object} updateData - البيانات المحدثة
 * @returns {Promise<Object>}
 */
async function updateAppointment(appointmentId, updateData) {
  const {
    customer_name,
    customer_phone,
    appointment_date,
    appointment_time,
    service_name,
    duration_minutes,
    notes,
    status,
    employee_id = null
  } = updateData;

  await db.run(
    `UPDATE appointments SET
      customer_name = ?,
      customer_phone = ?,
      appointment_date = ?,
      appointment_time = ?,
      service_name = ?,
      duration_minutes = ?,
      notes = ?,
      status = ?,
      employee_id = ?,
      updated_at = datetime('now')
    WHERE id = ?`,
    [
      customer_name,
      customer_phone,
      appointment_date,
      appointment_time,
      service_name,
      duration_minutes,
      notes,
      status,
      employee_id,
      appointmentId
    ]
  );

  return await db.get('SELECT * FROM appointments WHERE id = ?', [appointmentId]);
}

/**
 * الحصول على موعد بالمعرف
 * @param {number} appointmentId - معرف الموعد
 * @returns {Promise<Object>}
 */
async function getAppointmentById(appointmentId) {
  return await db.get('SELECT * FROM appointments WHERE id = ?', [appointmentId]);
}

/**
 * الحصول على جميع المواعيد
 * @param {Object} filters - فلاتر البحث
 * @returns {Promise<Array>}
 */
async function getAppointments(filters = {}) {
  let query = 'SELECT * FROM appointments WHERE 1=1';
  const params = [];

  // فلترة حسب التاريخ
  if (filters.date) {
    query += ' AND appointment_date = ?';
    params.push(filters.date);
  }

  // فلترة حسب نطاق تاريخ
  if (filters.startDate && filters.endDate) {
    query += ' AND appointment_date BETWEEN ? AND ?';
    params.push(filters.startDate, filters.endDate);
  }

  // فلترة حسب الحالة
  if (filters.status) {
    query += ' AND status = ?';
    params.push(filters.status);
  }

  // فلترة حسب العميل
  if (filters.customerId) {
    query += ' AND customer_id = ?';
    params.push(filters.customerId);
  }

  // البحث بالاسم أو الهاتف
  if (filters.search) {
    query += ' AND (customer_name LIKE ? OR customer_phone LIKE ?)';
    params.push(`%${filters.search}%`, `%${filters.search}%`);
  }

  query += ' ORDER BY appointment_date ASC, appointment_time ASC';

  return await db.all(query, params);
}

/**
 * الحصول على مواعيد يوم معين
 * @param {string} date - التاريخ (YYYY-MM-DD)
 * @returns {Promise<Array>}
 */
async function getAppointmentsByDate(date) {
  return await db.all(
    `SELECT * FROM appointments 
     WHERE appointment_date = ?
     ORDER BY appointment_time ASC`,
    [date]
  );
}

/**
 * الحصول على مواعيد شهر معين
 * @param {number} year - السنة
 * @param {number} month - الشهر (1-12)
 * @returns {Promise<Array>}
 */
async function getAppointmentsByMonth(year, month) {
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const endDate = `${year}-${String(month).padStart(2, '0')}-31`;

  return await db.all(
    `SELECT * FROM appointments 
     WHERE appointment_date BETWEEN ? AND ?
     ORDER BY appointment_date ASC, appointment_time ASC`,
    [startDate, endDate]
  );
}

/**
 * الحصول على المواعيد القادمة
 * @param {number} days - عدد الأيام القادمة
 * @returns {Promise<Array>}
 */
async function getUpcomingAppointments(days = 7) {
  return await db.all(
    `SELECT * FROM appointments 
     WHERE appointment_date >= DATE('now')
     AND appointment_date <= DATE('now', '+${days} days')
     AND status IN ('scheduled', 'confirmed')
     ORDER BY appointment_date ASC, appointment_time ASC`
  );
}

/**
 * تغيير حالة الموعد
 * @param {number} appointmentId - معرف الموعد
 * @param {string} status - الحالة الجديدة
 * @returns {Promise<Object>}
 */
async function updateAppointmentStatus(appointmentId, status) {
  await db.run(
    `UPDATE appointments 
     SET status = ?, updated_at = datetime('now')
     WHERE id = ?`,
    [status, appointmentId]
  );

  return await db.get('SELECT * FROM appointments WHERE id = ?', [appointmentId]);
}

/**
 * إلغاء موعد
 * @param {number} appointmentId - معرف الموعد
 * @returns {Promise<Object>}
 */
async function cancelAppointment(appointmentId) {
  return await updateAppointmentStatus(appointmentId, 'cancelled');
}

/**
 * تأكيد موعد
 * @param {number} appointmentId - معرف الموعد
 * @returns {Promise<Object>}
 */
async function confirmAppointment(appointmentId) {
  return await updateAppointmentStatus(appointmentId, 'confirmed');
}

/**
 * إكمال موعد
 * @param {number} appointmentId - معرف الموعد
 * @returns {Promise<Object>}
 */
async function completeAppointment(appointmentId) {
  return await updateAppointmentStatus(appointmentId, 'completed');
}

/**
 * تحديد موعد كـ "لم يحضر"
 * @param {number} appointmentId - معرف الموعد
 * @returns {Promise<Object>}
 */
async function markAsNoShow(appointmentId) {
  return await updateAppointmentStatus(appointmentId, 'no_show');
}

/**
 * حذف موعد
 * @param {number} appointmentId - معرف الموعد
 * @returns {Promise<void>}
 */
async function deleteAppointment(appointmentId) {
  await db.run('DELETE FROM appointments WHERE id = ?', [appointmentId]);
}

/**
 * التحقق من توفر موعد
 * @param {string} date - التاريخ
 * @param {string} time - الوقت
 * @param {number} duration - المدة بالدقائق
 * @param {number} excludeId - معرف الموعد المستبعد (للتحديث)
 * @returns {Promise<boolean>}
 */
async function checkAvailability(date, time, duration = 30, excludeId = null) {
  let query = `
    SELECT COUNT(*) as count FROM appointments
    WHERE appointment_date = ?
    AND status NOT IN ('cancelled', 'no_show', 'completed')
  `;
  const params = [date];

  if (excludeId) {
    query += ' AND id != ?';
    params.push(excludeId);
  }

  // التحقق من تداخل الأوقات
  // الموعد الجديد يتداخل إذا كان:
  // 1. يبدأ قبل موعد موجود وينتهي بعد بدايته
  // 2. يبدأ بعد بداية موعد موجود وقبل نهايته
  query += `
    AND (
      (appointment_time <= ? AND 
       time(appointment_time, '+' || duration_minutes || ' minutes') > ?)
      OR
      (appointment_time < time(?, '+' || ? || ' minutes') AND 
       appointment_time >= ?)
    )
  `;
  params.push(time, time, time, duration, time);

  const result = await db.get(query, params);
  return result.count === 0;
}

/**
 * الحصول على إحصائيات المواعيد
 * @param {string} startDate - تاريخ البداية
 * @param {string} endDate - تاريخ النهاية
 * @returns {Promise<Object>}
 */
async function getAppointmentStats(startDate, endDate) {
  const stats = await db.get(
    `SELECT 
      COUNT(*) as total,
      COUNT(CASE WHEN status = 'scheduled' THEN 1 END) as scheduled,
      COUNT(CASE WHEN status = 'confirmed' THEN 1 END) as confirmed,
      COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed,
      COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled,
      COUNT(CASE WHEN status = 'no_show' THEN 1 END) as no_show
    FROM appointments
    WHERE appointment_date BETWEEN ? AND ?`,
    [startDate, endDate]
  );

  return {
    total: stats.total || 0,
    scheduled: stats.scheduled || 0,
    confirmed: stats.confirmed || 0,
    completed: stats.completed || 0,
    cancelled: stats.cancelled || 0,
    noShow: stats.no_show || 0
  };
}

/**
 * الحصول على المواعيد التي تحتاج تذكير
 * @returns {Promise<Array>}
 */
async function getAppointmentsNeedingReminder() {
  // المواعيد التي لم يتم إرسال تذكير لها والموعد غداً أو اليوم
  return await db.all(
    `SELECT * FROM appointments
     WHERE reminder_sent = 0
     AND status IN ('scheduled', 'confirmed')
     AND appointment_date BETWEEN DATE('now') AND DATE('now', '+1 day')
     ORDER BY appointment_date ASC, appointment_time ASC`
  );
}

/**
 * تحديد تذكير كمرسل
 * @param {number} appointmentId - معرف الموعد
 * @returns {Promise<void>}
 */
async function markReminderSent(appointmentId) {
  await db.run(
    'UPDATE appointments SET reminder_sent = 1 WHERE id = ?',
    [appointmentId]
  );
}

/**
 * البحث في المواعيد
 * @param {string} searchTerm - كلمة البحث
 * @returns {Promise<Array>}
 */
async function searchAppointments(searchTerm) {
  return await db.all(
    `SELECT * FROM appointments
     WHERE customer_name LIKE ? 
     OR customer_phone LIKE ?
     OR service_name LIKE ?
     OR notes LIKE ?
     ORDER BY appointment_date DESC, appointment_time DESC
     LIMIT 50`,
    [`%${searchTerm}%`, `%${searchTerm}%`, `%${searchTerm}%`, `%${searchTerm}%`]
  );
}

module.exports = {
  createAppointment,
  updateAppointment,
  getAppointmentById,
  getAppointments,
  getAppointmentsByDate,
  getAppointmentsByMonth,
  getUpcomingAppointments,
  updateAppointmentStatus,
  cancelAppointment,
  confirmAppointment,
  completeAppointment,
  markAsNoShow,
  deleteAppointment,
  checkAvailability,
  getAppointmentStats,
  getAppointmentsNeedingReminder,
  markReminderSent,
  searchAppointments
};
