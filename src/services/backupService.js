const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const db = require('../../database/db');
const settingsService = require('./settingsService');

let scheduledTask = null;

/**
 * Create a backup of the database
 */
async function createBackup(customPath = null) {
  try {
    const backupPath = customPath || settingsService.getSetting('backup_path');
    
    if (!backupPath || backupPath === '') {
      throw new Error('Backup path not configured');
    }

    // Ensure backup directory exists
    if (!fs.existsSync(backupPath)) {
      fs.mkdirSync(backupPath, { recursive: true });
    }

    // Create backup filename with timestamp
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
    const filename = `DOCTOR_SALON_BACKUP_${timestamp}.json`;
    const fullPath = path.join(backupPath, filename);

    // Get all data from database
    const backup = {
      backup_date: new Date().toISOString(),
      version: '1.1.0',
      settings: db.query('SELECT * FROM settings'),
      customers: db.query('SELECT * FROM customers'),
      service_categories: db.query('SELECT * FROM service_categories'),
      services: db.query('SELECT * FROM services'),
      drinks: db.query('SELECT * FROM drinks'),
      products: db.query('SELECT * FROM products'),
      employees: db.query('SELECT * FROM employees'),
      invoices: db.query('SELECT * FROM invoices'),
      invoice_items: db.query('SELECT * FROM invoice_items'),
      employee_commissions: db.query('SELECT * FROM employee_commissions'),
      appointments: db.query('SELECT * FROM appointments'),
      queue: db.query('SELECT * FROM queue'),
      stock_movements: db.query('SELECT * FROM stock_movements'),
      customer_payments: db.query('SELECT * FROM customer_payments')
    };

    // Write to file
    fs.writeFileSync(fullPath, JSON.stringify(backup, null, 2), 'utf8');

    // Update last backup date
    settingsService.setSetting('last_backup_date', new Date().toISOString());

    // Clean old backups (keep last 10)
    cleanOldBackups(backupPath);

    console.log('Backup created successfully:', fullPath);
    return { success: true, path: fullPath, filename };
  } catch (error) {
    console.error('Backup creation error:', error);
    throw error;
  }
}

/**
 * Restore database from backup file
 */
async function restoreBackup(filePath) {
  try {
    // Read backup file
    const backupData = JSON.parse(fs.readFileSync(filePath, 'utf8'));

    // Verify backup structure
    if (!backupData.backup_date || !backupData.version) {
      throw new Error('Invalid backup file format');
    }

    // Start transaction
    const database = db.getDatabase();
    const restore = database.transaction(() => {
      // Clear existing data (in reverse order of dependencies)
      database.exec('DELETE FROM customer_payments');
      database.exec('DELETE FROM stock_movements');
      database.exec('DELETE FROM queue');
      database.exec('DELETE FROM appointments');
      database.exec('DELETE FROM employee_commissions');
      database.exec('DELETE FROM invoice_items');
      database.exec('DELETE FROM invoices');
      database.exec('DELETE FROM employees');
      database.exec('DELETE FROM products');
      database.exec('DELETE FROM drinks');
      database.exec('DELETE FROM services');
      database.exec('DELETE FROM service_categories');
      database.exec('DELETE FROM customers');
      database.exec('DELETE FROM settings');

      // Restore settings
      if (backupData.settings) {
        const stmt = database.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)');
        backupData.settings.forEach(row => {
          stmt.run(row.key, row.value, row.updated_at);
        });
      }

      // Restore customers
      if (backupData.customers) {
        const stmt = database.prepare(`
          INSERT INTO customers (id, name, phone, email, address, notes, loyalty_points, total_visits, total_spent, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        backupData.customers.forEach(row => {
          stmt.run(row.id, row.name, row.phone, row.email, row.address, row.notes, row.loyalty_points, row.total_visits, row.total_spent, row.created_at, row.updated_at);
        });
      }

      // Restore service categories
      if (backupData.service_categories) {
        const stmt = database.prepare(`
          INSERT INTO service_categories (id, name_ar, name_en, display_order, is_active, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `);
        backupData.service_categories.forEach(row => {
          stmt.run(row.id, row.name_ar, row.name_en, row.display_order, row.is_active, row.created_at);
        });
      }

      // Restore services
      if (backupData.services) {
        const stmt = database.prepare(`
          INSERT INTO services (id, category_id, name_ar, name_en, price, duration_minutes, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        backupData.services.forEach(row => {
          stmt.run(row.id, row.category_id, row.name_ar, row.name_en, row.price, row.duration_minutes, row.is_active, row.created_at, row.updated_at);
        });
      }

      // Restore drinks
      if (backupData.drinks) {
        const stmt = database.prepare(`
          INSERT INTO drinks (id, name_ar, name_en, price, is_complimentary_first, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        backupData.drinks.forEach(row => {
          stmt.run(row.id, row.name_ar, row.name_en, row.price, row.is_complimentary_first, row.is_active, row.created_at, row.updated_at);
        });
      }

      // Restore employees
      if (backupData.employees) {
        const stmt = database.prepare(`
          INSERT INTO employees (id, name, phone, role, commission_type, commission_value, base_salary, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        backupData.employees.forEach(row => {
          stmt.run(row.id, row.name, row.phone, row.role, row.commission_type, row.commission_value, row.base_salary, row.is_active, row.created_at, row.updated_at);
        });
      }

      // Restore products
      if (backupData.products) {
        const stmt = database.prepare(`
          INSERT INTO products (id, name_ar, name_en, description, price, cost, stock, min_stock, category, barcode, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        backupData.products.forEach(row => {
          stmt.run(row.id, row.name_ar, row.name_en, row.description, row.price, row.cost, row.stock, row.min_stock, row.category, row.barcode, row.is_active, row.created_at, row.updated_at);
        });
      }

      // Restore invoices
      if (backupData.invoices) {
        const stmt = database.prepare(`
          INSERT INTO invoices (id, invoice_number, customer_id, customer_name, customer_phone, subtotal, discount_type, discount_value, discount_amount, total, paid, balance, payment_method, payment_method_2, paid_amount_1, paid_amount_2, notes, status, created_by, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        backupData.invoices.forEach(row => {
          stmt.run(row.id, row.invoice_number, row.customer_id, row.customer_name, row.customer_phone, row.subtotal, row.discount_type, row.discount_value, row.discount_amount, row.total, row.paid, row.balance, row.payment_method, row.payment_method_2, row.paid_amount_1, row.paid_amount_2, row.notes, row.status, row.created_by, row.created_at, row.updated_at);
        });
      }

      // Restore invoice items
      if (backupData.invoice_items) {
        const stmt = database.prepare(`
          INSERT INTO invoice_items (id, invoice_id, item_type, item_id, item_name_ar, item_name_en, quantity, unit_price, subtotal, notes, employee_id, employee_name, commission_amount)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        backupData.invoice_items.forEach(row => {
          stmt.run(row.id, row.invoice_id, row.item_type, row.item_id, row.item_name_ar, row.item_name_en, row.quantity, row.unit_price, row.subtotal, row.notes, row.employee_id || null, row.employee_name || null, row.commission_amount || 0);
        });
      }

      // Restore employee commissions
      if (backupData.employee_commissions) {
        const stmt = database.prepare(`
          INSERT INTO employee_commissions (id, employee_id, invoice_id, invoice_item_id, service_name, service_price, commission_type, commission_value, commission_amount, commission_date, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        backupData.employee_commissions.forEach(row => {
          stmt.run(row.id, row.employee_id, row.invoice_id, row.invoice_item_id, row.service_name, row.service_price, row.commission_type, row.commission_value, row.commission_amount, row.commission_date, row.created_at);
        });
      }

      // Restore appointments
      if (backupData.appointments) {
        const stmt = database.prepare(`
          INSERT INTO appointments (id, customer_id, customer_name, customer_phone, appointment_date, appointment_time, service_id, service_name, duration_minutes, status, notes, reminder_sent, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        backupData.appointments.forEach(row => {
          stmt.run(row.id, row.customer_id, row.customer_name, row.customer_phone, row.appointment_date, row.appointment_time, row.service_id, row.service_name, row.duration_minutes, row.status, row.notes, row.reminder_sent, row.created_at, row.updated_at);
        });
      }

      // Restore queue
      if (backupData.queue) {
        const stmt = database.prepare(`
          INSERT INTO queue (id, customer_id, customer_name, customer_phone, service_id, service_name, status, queue_number, added_at, started_at, completed_at, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        backupData.queue.forEach(row => {
          stmt.run(row.id, row.customer_id, row.customer_name, row.customer_phone, row.service_id, row.service_name, row.status, row.queue_number, row.added_at, row.started_at, row.completed_at, row.notes);
        });
      }

      // Restore stock movements
      if (backupData.stock_movements) {
        const stmt = database.prepare(`
          INSERT INTO stock_movements (id, product_id, movement_type, quantity, reference_type, reference_id, notes, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        backupData.stock_movements.forEach(row => {
          stmt.run(row.id, row.product_id, row.movement_type, row.quantity, row.reference_type, row.reference_id, row.notes, row.created_at);
        });
      }

      // Restore customer payments
      if (backupData.customer_payments) {
        const stmt = database.prepare(`
          INSERT INTO customer_payments (id, customer_id, invoice_id, amount, payment_method, notes, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        backupData.customer_payments.forEach(row => {
          stmt.run(row.id, row.customer_id, row.invoice_id, row.amount, row.payment_method, row.notes, row.created_at);
        });
      }
    });

    restore();
    console.log('Backup restored successfully');
    return { success: true, backup_date: backupData.backup_date };
  } catch (error) {
    console.error('Backup restore error:', error);
    throw error;
  }
}

/**
 * Schedule automatic backups
 */
function scheduleBackup(interval) {
  // Stop existing schedule
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }

  if (!interval || interval === 'none') {
    console.log('Backup scheduling disabled');
    return;
  }

  // Determine cron pattern
  let cronPattern;
  switch (interval) {
    case 'minute':
      cronPattern = '* * * * *'; // Every minute (for testing)
      break;
    case 'hour':
      cronPattern = '0 * * * *'; // Every hour
      break;
    case 'day':
      cronPattern = '0 2 * * *'; // Every day at 2 AM
      break;
    case 'week':
      cronPattern = '0 2 * * 0'; // Every Sunday at 2 AM
      break;
    case 'month':
      cronPattern = '0 2 1 * *'; // First day of month at 2 AM
      break;
    default:
      console.error('Invalid backup interval:', interval);
      return;
  }

  // Schedule the task
  scheduledTask = cron.schedule(cronPattern, async () => {
    try {
      console.log('Running scheduled backup...');
      await createBackup();
      console.log('Scheduled backup completed');
    } catch (error) {
      console.error('Scheduled backup failed:', error);
    }
  });

  console.log(`Backup scheduled: ${interval} (${cronPattern})`);
  settingsService.setSetting('backup_interval', interval);
}

/**
 * Initialize backup scheduler from settings
 */
function initializeScheduler() {
  const backupEnabled = settingsService.getSetting('backup_enabled', '1') === '1';
  const backupInterval = settingsService.getSetting('backup_interval', 'day');

  if (backupEnabled) {
    scheduleBackup(backupInterval);
  }
}

/**
 * Clean old backups (keep only the last 10)
 */
function cleanOldBackups(backupPath) {
  try {
    const files = fs.readdirSync(backupPath)
      .filter(file => file.startsWith('DOCTOR_SALON_BACKUP_') && file.endsWith('.json'))
      .map(file => ({
        name: file,
        path: path.join(backupPath, file),
        time: fs.statSync(path.join(backupPath, file)).mtime.getTime()
      }))
      .sort((a, b) => b.time - a.time);

    // Keep only last 10, delete the rest
    if (files.length > 10) {
      files.slice(10).forEach(file => {
        fs.unlinkSync(file.path);
        console.log('Deleted old backup:', file.name);
      });
    }
  } catch (error) {
    console.error('Error cleaning old backups:', error);
  }
}

/**
 * Get last backup info
 */
function getLastBackupInfo() {
  const lastBackupDate = settingsService.getSetting('last_backup_date');
  const backupPath = settingsService.getSetting('backup_path');
  const backupInterval = settingsService.getSetting('backup_interval', 'day');

  return {
    lastBackupDate,
    backupPath,
    backupInterval
  };
}

/**
 * Create an emergency backup when the app crashes or closes unexpectedly.
 * Saves to the configured backup path OR falls back to the app userData folder.
 * This function is fully synchronous so it works reliably during a crash.
 */
function createEmergencyBackup() {
  try {
    // Try configured backup path first, fall back to app userData
    let backupPath = null;
    try {
      backupPath = settingsService.getSetting('backup_path');
    } catch (e) { /* ignore */ }

    if (!backupPath || backupPath === '') {
      // Fall back: save next to the database
      const { app } = require('electron');
      backupPath = path.join(app.getPath('userData'), 'emergency-backups');
    }

    if (!fs.existsSync(backupPath)) {
      fs.mkdirSync(backupPath, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
    const filename = `EMERGENCY_BACKUP_${timestamp}.json`;
    const fullPath = path.join(backupPath, filename);

    const backup = {
      backup_date: new Date().toISOString(),
      backup_type: 'emergency',
      version: '1.1.0',
      settings:            db.query('SELECT * FROM settings'),
      customers:           db.query('SELECT * FROM customers'),
      service_categories:  db.query('SELECT * FROM service_categories'),
      services:            db.query('SELECT * FROM services'),
      drinks:              db.query('SELECT * FROM drinks'),
      products:            db.query('SELECT * FROM products'),
      employees:           db.query('SELECT * FROM employees'),
      invoices:            db.query('SELECT * FROM invoices'),
      invoice_items:       db.query('SELECT * FROM invoice_items'),
      employee_commissions:db.query('SELECT * FROM employee_commissions'),
      appointments:        db.query('SELECT * FROM appointments'),
      queue:               db.query('SELECT * FROM queue'),
      stock_movements:     db.query('SELECT * FROM stock_movements'),
      customer_payments:   db.query('SELECT * FROM customer_payments')
    };

    fs.writeFileSync(fullPath, JSON.stringify(backup, null, 2), 'utf8');
    console.log('[Emergency Backup] Saved to:', fullPath);

    // Keep only last 5 emergency backups
    try {
      const files = fs.readdirSync(backupPath)
        .filter(f => f.startsWith('EMERGENCY_BACKUP_') && f.endsWith('.json'))
        .map(f => ({ name: f, path: path.join(backupPath, f), time: fs.statSync(path.join(backupPath, f)).mtime.getTime() }))
        .sort((a, b) => b.time - a.time);
      if (files.length > 5) {
        files.slice(5).forEach(f => { try { fs.unlinkSync(f.path); } catch (e) {} });
      }
    } catch (e) { /* ignore cleanup errors */ }

    return fullPath;
  } catch (error) {
    console.error('[Emergency Backup] Failed:', error);
    return null;
  }
}

module.exports = {
  createBackup,
  restoreBackup,
  scheduleBackup,
  initializeScheduler,
  getLastBackupInfo,
  createEmergencyBackup
};
