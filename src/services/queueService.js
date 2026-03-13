/**
 * Queue Service
 * خدمة إدارة الطابور - إضافة، تحديث، إدارة الطابور
 */

const db = require('../../database/db');

/**
 * الحصول على آخر رقم طابور اليوم
 * @returns {Promise<number>}
 */
async function getLastQueueNumber() {
  const result = await db.get(
    `SELECT MAX(queue_number) as last_number 
     FROM queue 
     WHERE DATE(added_at) = DATE('now', 'localtime')`
  );
  return result?.last_number || 0;
}

/**
 * إضافة عميل جديد للطابور
 * @param {Object} queueData - بيانات العميل والخدمة
 * @returns {Promise<Object>}
 */
async function addToQueue(queueData) {
  let {
    customer_id = null,
    customer_name,
    customer_phone = '',
    service_id = null,
    service_name,
    employee_id = null,
    employee_name = null,
    notes = ''
  } = queueData;

  // تسجيل العميل تلقائياً في جدول العملاء إذا لم يكن موجوداً
  if (!customer_id && customer_name) {
    try {
      // ابحث عن عميل بنفس الاسم والهاتف أولاً
      let existing = null;
      if (customer_phone) {
        existing = db.get(
          `SELECT id FROM customers WHERE phone = ? LIMIT 1`,
          [customer_phone]
        );
      }
      if (!existing) {
        existing = db.get(
          `SELECT id FROM customers WHERE name = ? LIMIT 1`,
          [customer_name]
        );
      }

      if (existing) {
        customer_id = existing.id;
      } else {
        // أنشئ العميل الجديد
        const ins = db.run(
          `INSERT INTO customers (name, phone, created_at, updated_at)
           VALUES (?, ?, datetime('now','localtime'), datetime('now','localtime'))`,
          [customer_name, customer_phone || '']
        );
        customer_id = ins.lastInsertRowid;
      }
    } catch (e) {
      // لا توقف إضافة الطابور بسبب فشل تسجيل العميل
      console.error('Auto-register customer error:', e.message);
    }
  }

  // منع إضافة عميل يُخدَّم حالياً على كرسي
  if (customer_id) {
    const alreadyInService = db.get(
      `SELECT id FROM queue WHERE customer_id = ? AND status = 'in_service' LIMIT 1`,
      [customer_id]
    );
    if (alreadyInService) {
      throw new Error('هذا العميل جالس حالياً على كرسي قيد الخدمة');
    }
  }

  // منع إضافة عميل منتظر بالفعل (بالمعرّف)
  if (customer_id) {
    const alreadyWaiting = db.get(
      `SELECT id FROM queue WHERE customer_id = ? AND status = 'waiting' LIMIT 1`,
      [customer_id]
    );
    if (alreadyWaiting) {
      throw new Error('هذا العميل موجود بالفعل في قائمة الانتظار');
    }
  }

  // منع تكرار نفس الاسم في الانتظار أو قيد الخدمة حتى بدون customer_id
  if (customer_name && customer_name.trim()) {
    const nameLower = customer_name.trim().toLowerCase();
    const dupByName = db.get(
      `SELECT id FROM queue WHERE LOWER(TRIM(customer_name)) = ? AND status IN ('waiting','in_service') LIMIT 1`,
      [nameLower]
    );
    if (dupByName) {
      throw new Error(`"${customer_name.trim()}" موجود بالفعل في الطابور أو قيد الخدمة`);
    }
  }

  // الحصول على رقم الطابور التالي
  const lastNumber = await getLastQueueNumber();
  const queueNumber = lastNumber + 1;

  // إذا لم يُدخَل اسم، توليد اسم تلقائي "زائر {رقم}"
  if (!customer_name || !customer_name.trim()) {
    customer_name = `زائر ${queueNumber}`;
  }

  const result = await db.run(
    `INSERT INTO queue (
      customer_id, customer_name, customer_phone,
      service_id, service_name,
      employee_id, employee_name,
      status, queue_number, notes, added_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))`,
    // localtime تصحيح فارق التوقيت: SQLite datetime('now') يرجع UTC، نستخدم
    [
      customer_id,
      customer_name,
      customer_phone,
      service_id,
      service_name,
      employee_id,
      employee_name,
      'waiting',
      queueNumber,
      notes
    ]
  );

  // إرجاع السجل المُضاف
  const newQueue = await db.get(
    'SELECT * FROM queue WHERE id = ?',
    [result.lastInsertRowid]
  );

  return newQueue;
}

/**
 * الحصول على قائمة الطابور الحالية
 * @param {string} status - الحالة: 'waiting', 'in_service', 'completed', 'all'
 * @returns {Promise<Array>}
 */
async function getQueueList(status = 'all') {
  if (status !== 'all') {
    return db.query(
      `SELECT * FROM queue
       WHERE DATE(added_at) = DATE('now', 'localtime')
       AND status = ?
       ORDER BY queue_number ASC`,
      [status]
    );
  }
  return db.query(
    `SELECT * FROM queue
     WHERE DATE(added_at) = DATE('now', 'localtime')
     ORDER BY queue_number ASC`
  );
}

/**
 * الحصول على العميل الحالي - أول عميل قيد الخدمة (للتوافق مع الكود القديم)
 * @returns {Promise<Object|null>}
 */
async function getCurrentCustomer() {
  return await db.get(
    `SELECT * FROM queue 
     WHERE status = 'in_service' 
     AND DATE(added_at) = DATE('now', 'localtime')
     ORDER BY started_at DESC
     LIMIT 1`
  );
}

/**
 * الحصول على جميع العملاء قيد الخدمة (نظام الكراسي المتعددة)
 * @returns {Promise<Array>}
 */
async function getInServiceCustomers() {
  return db.query(
    `SELECT * FROM queue 
     WHERE status = 'in_service' 
     AND DATE(added_at) = DATE('now', 'localtime')
     ORDER BY chair_id ASC, started_at ASC`
  );
}

/**
 * الحصول على العملاء في الانتظار
 * @returns {Promise<Array>}
 */
async function getWaitingCustomers() {
  return await db.query(
    `SELECT * FROM queue 
     WHERE status = 'waiting' 
     AND DATE(added_at) = DATE('now', 'localtime')
     ORDER BY queue_number ASC`
  );
}

/**
 * استدعاء العميل التالي في الطابور وتعيينه لكرسي محدد
 * إذا كان للكرسي حلاق مخصص، يُفضَّل أولاً من طلب ذلك الحلاق
 * @param {number|null} chairId - رقم الكرسي
 * @param {number|null} preferredEmployeeId - معرّف الحلاق المرتبط بالكرسي
 * @returns {Promise<Object|null>}
 */
async function callNextCustomer(chairId = null, preferredEmployeeId = null) {
  // إذا حُدد كرسي، تحقق من أنه غير مشغول
  if (chairId) {
    const chairOccupied = await db.get(
      `SELECT id FROM queue 
       WHERE chair_id = ? AND status = 'in_service'
       AND DATE(added_at) = DATE('now', 'localtime')`,
      [chairId]
    );
    if (chairOccupied) {
      throw new Error(`الكرسي رقم ${chairId} مشغول حالياً. يجب إنهاء الخدمة أولاً.`);
    }
  }

  let nextCustomer = null;

  // إذا توفّر حلاق مخصص للكرسي، ابحث أولاً عمّن طلب هذا الحلاق
  if (preferredEmployeeId) {
    nextCustomer = await db.get(
      `SELECT * FROM queue 
       WHERE status = 'waiting' 
       AND employee_id = ?
       AND DATE(added_at) = DATE('now', 'localtime')
       ORDER BY queue_number ASC
       LIMIT 1`,
      [preferredEmployeeId]
    );
  }

  // إن لم يوجد أحد يطلب هذا الحلاق تحديداً، خذ أول شخص في الانتظار (بدون تفضيل حلاق)
  if (!nextCustomer) {
    nextCustomer = await db.get(
      `SELECT * FROM queue 
       WHERE status = 'waiting' 
       AND DATE(added_at) = DATE('now', 'localtime')
       ORDER BY queue_number ASC
       LIMIT 1`
    );
  }

  if (!nextCustomer) return null;

  await db.run(
    `UPDATE queue 
     SET status = 'in_service', started_at = datetime('now', 'localtime'), chair_id = ?
     WHERE id = ?`,
    [chairId, nextCustomer.id]
  );

  return db.get('SELECT * FROM queue WHERE id = ?', [nextCustomer.id]);
}

/**
 * تعيين عميل محدد من قائمة الانتظار لكرسي محدد
 * @param {number} queueId - معرف العميل في الطابور
 * @param {number|null} chairId - رقم الكرسي
 * @returns {Promise<Object|null>}
 */
async function assignToChair(queueId, chairId = null) {
  if (chairId) {
    const chairOccupied = await db.get(
      `SELECT id FROM queue 
       WHERE chair_id = ? AND status = 'in_service'
       AND DATE(added_at) = DATE('now', 'localtime')`,
      [chairId]
    );
    if (chairOccupied) {
      throw new Error(`الكرسي رقم ${chairId} مشغول حالياً.`);
    }
  }

  await db.run(
    `UPDATE queue 
     SET status = 'in_service', started_at = datetime('now', 'localtime'), chair_id = ?
     WHERE id = ? AND status = 'waiting'`,
    [chairId, queueId]
  );

  return db.get('SELECT * FROM queue WHERE id = ?', [queueId]);
}

/**
 * إنهاء خدمة العميل الحالي
 * @param {number} queueId - معرف العميل في الطابور
 * @returns {Promise<Object>}
 */
async function completeService(queueId) {
  await db.run(
    `UPDATE queue 
     SET status = 'completed', completed_at = datetime('now', 'localtime')
     WHERE id = ?`,
    [queueId]
  );

  return db.get('SELECT * FROM queue WHERE id = ?', [queueId]);
}

/**
 * تحديث بيانات عميل في الطابور (الخدمة، الحلاق، الملاحظات)
 * @param {number} queueId
 * @param {Object} data
 */
async function updateQueueEntry(queueId, data) {
  const {
    service_id = null,
    service_name = null,
    employee_id = null,
    employee_name = null,
    notes = null
  } = data;

  await db.run(
    `UPDATE queue
     SET service_id    = COALESCE(?, service_id),
         service_name  = COALESCE(?, service_name),
         employee_id   = ?,
         employee_name = ?,
         notes         = COALESCE(?, notes)
     WHERE id = ?`,
    [service_id, service_name, employee_id, employee_name, notes, queueId]
  );

  return db.get('SELECT * FROM queue WHERE id = ?', [queueId]);
}

/**
 * تخطي عميل مؤقتاً
 * @param {number} queueId - معرف العميل
 * @returns {Promise<Object>}
 */
async function skipCustomer(queueId) {
  // نحرك العميل لآخر الطابور بإعطائه رقماً جديداً (بدلاً من إخفائه)
  const lastNumber = await getLastQueueNumber();
  await db.run(
    `UPDATE queue 
     SET queue_number = ?,
         status = 'waiting'
     WHERE id = ? AND status = 'waiting'`,
    [lastNumber + 1, queueId]
  );

  return db.get('SELECT * FROM queue WHERE id = ?', [queueId]);
}

/**
 * إلغاء/حذف من الطابور
 * @param {number} queueId - معرف العميل
 * @returns {Promise<void>}
 */
async function removeFromQueue(queueId) {
  await db.run(
    `UPDATE queue 
     SET status = 'cancelled'
     WHERE id = ?`,
    [queueId]
  );
}

/**
 * الحصول على إحصائيات الطابور لليوم
 * @returns {Promise<Object>}
 */
async function getTodayStats() {
  const stats = await db.get(
    `SELECT 
      COUNT(*) as total_customers,
      COUNT(CASE WHEN status = 'waiting' THEN 1 END) as waiting_count,
      COUNT(CASE WHEN status = 'in_service' THEN 1 END) as in_service_count,
      COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_count,
      COUNT(CASE WHEN status = 'skipped' THEN 1 END) as skipped_count,
      AVG(
        CASE 
          WHEN completed_at IS NOT NULL AND started_at IS NOT NULL 
          THEN (julianday(completed_at) - julianday(started_at)) * 24 * 60
        END
      ) as avg_service_time_minutes,
      AVG(
        CASE 
          WHEN started_at IS NOT NULL 
          THEN (julianday(started_at) - julianday(added_at)) * 24 * 60
        END
      ) as avg_wait_time_minutes
    FROM queue
    WHERE DATE(added_at) = DATE('now', 'localtime')`
  );

  return {
    totalCustomers: stats.total_customers || 0,
    waitingCount: stats.waiting_count || 0,
    inServiceCount: stats.in_service_count || 0,
    completedCount: stats.completed_count || 0,
    skippedCount: stats.skipped_count || 0,
    avgServiceTime: Math.round(stats.avg_service_time_minutes || 0),
    avgWaitTime: Math.round(stats.avg_wait_time_minutes || 0)
  };
}

/**
 * الحصول على تفاصيل عميل في الطابور
 * @param {number} queueId - معرف العميل
 * @returns {Promise<Object>}
 */
async function getQueueDetails(queueId) {
  return db.get('SELECT * FROM queue WHERE id = ?', [queueId]);
}

/**
 * حساب الوقت المتوقع للانتظار
 * @param {number} queueNumber - رقم الطابور
 * @returns {Promise<number>} - الوقت بالدقائق
 */
async function calculateEstimatedWaitTime(queueNumber) {
  // الحصول على متوسط وقت الخدمة
  const stats = await getTodayStats();
  const avgServiceTime = stats.avgServiceTime || 20; // افتراضي 20 دقيقة

  // عدد العملاء قبل هذا العميل
  const waitingBefore = await db.get(
    `SELECT COUNT(*) as count FROM queue 
     WHERE queue_number < ? 
     AND status IN ('waiting', 'in_service')
     AND DATE(added_at) = DATE('now', 'localtime')`,
    [queueNumber]
  );

  const customersAhead = waitingBefore.count || 0;
  return Math.round(customersAhead * avgServiceTime);
}

/**
 * تأجيل عميل مؤقتاً (غائب أو انصرف مؤقتاً)
 * @param {number} queueId
 * @returns {Promise<Object>}
 */
async function postponeCustomer(queueId) {
  await db.run(
    `UPDATE queue SET status = 'postponed' WHERE id = ? AND status = 'waiting'`,
    [queueId]
  );
  return db.get('SELECT * FROM queue WHERE id = ?', [queueId]);
}

/**
 * استعادة عميل مؤجل وإعادته لآخر الطابور
 * @param {number} queueId
 * @returns {Promise<Object>}
 */
async function restorePostponed(queueId) {
  const lastNumber = await getLastQueueNumber();
  await db.run(
    `UPDATE queue SET status = 'waiting', queue_number = ? WHERE id = ? AND status = 'postponed'`,
    [lastNumber + 1, queueId]
  );
  return db.get('SELECT * FROM queue WHERE id = ?', [queueId]);
}

/**
 * الحصول على قائمة المؤجلين اليوم
 * @returns {Promise<Array>}
 */
async function getPostponedList() {
  return db.query(
    `SELECT * FROM queue
     WHERE DATE(added_at) = DATE('now', 'localtime')
     AND status = 'postponed'
     ORDER BY queue_number ASC`
  );
}

/**
 * إعادة تعيين الطابور (مسح الطابور اليومي)
 * @returns {Promise<void>}
 */
async function resetQueue() {
  // حذف سجلات اليوم فقط
  await db.run(
    `DELETE FROM queue WHERE DATE(added_at) = DATE('now', 'localtime')`
  );
}

module.exports = {
  addToQueue,
  updateQueueEntry,
  getQueueList,
  getCurrentCustomer,
  getInServiceCustomers,
  getWaitingCustomers,
  callNextCustomer,
  assignToChair,
  completeService,
  skipCustomer,
  postponeCustomer,
  restorePostponed,
  getPostponedList,
  removeFromQueue,
  getTodayStats,
  getQueueDetails,
  calculateEstimatedWaitTime,
  resetQueue,
  getLastQueueNumber
};
