const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

let db = null;

/**
 * Get database path
 */
function getDatabasePath() {
  const userDataPath = app.getPath('userData');
  const dbDir = path.join(userDataPath, 'database');
  
  // Create directory if it doesn't exist
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  
  return path.join(dbDir, 'doctor-salon.db');
}

/**
 * Initialize database connection and schema
 */
function initDatabase() {
  try {
    const dbPath = getDatabasePath();
    console.log('Initializing database at:', dbPath);
    
    // Open database connection (no verbose logging for performance)
    db = new Database(dbPath);

    // ── Performance pragmas ────────────────────────────────────────────────
    db.pragma('journal_mode = WAL');        // Write-Ahead Logging – faster writes
    db.pragma('synchronous = NORMAL');      // Safe + faster (FULL is overkill with WAL)
    db.pragma('cache_size = -16000');       // 16 MB page cache
    db.pragma('temp_store = MEMORY');       // Keep temp tables in RAM
    db.pragma('mmap_size = 268435456');     // 256 MB memory-mapped I/O
    db.pragma('wal_autocheckpoint = 1000'); // Checkpoint every 1000 pages
    // ──────────────────────────────────────────────────────────────────────

    // Read and execute schema
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');
    
    // Execute schema (split by semicolon and execute each statement)
    const statements = schema
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0);
    
    statements.forEach(statement => {
      try {
        db.exec(statement);
      } catch (error) {
        console.error('Error executing statement:', error.message);
      }
    });
    
    console.log('Database initialized successfully');

    // ── Wholesale system migration ─────────────────────────────────────────
    try {
      const wholesaleMigrationPath = path.join(__dirname, 'migration_wholesale.sql');
      const wholesaleSql = fs.readFileSync(wholesaleMigrationPath, 'utf8');
      const wholesaleStatements = wholesaleSql
        .split(';')
        .map(s => s.trim())
        .filter(s => s.length > 0);
      wholesaleStatements.forEach(stmt => {
        try { db.exec(stmt); } catch(e) {}
      });
    } catch(e) {
      console.error('Wholesale migration error:', e.message);
    }
    // ──────────────────────────────────────────────────────────────────────

    // ── Suppliers & Purchase Orders migration ──────────────────────────────
    try {
      const suppliersMigrationPath = path.join(__dirname, 'migration_suppliers.sql');
      const suppliersSql = fs.readFileSync(suppliersMigrationPath, 'utf8');
      const suppliersStatements = suppliersSql
        .split(';')
        .map(s => s.trim())
        .filter(s => s.length > 0);
      suppliersStatements.forEach(stmt => {
        try { db.exec(stmt); } catch(e) {}
      });
    } catch(e) {
      console.error('Suppliers migration error:', e.message);
    }
    // Add supplier/purchase_order columns to stock_movements if missing
    try { db.exec(`ALTER TABLE stock_movements ADD COLUMN purchase_order_id INTEGER`); } catch(e) {}
    try { db.exec(`ALTER TABLE stock_movements ADD COLUMN supplier_id INTEGER`); } catch(e) {}
    try { db.exec(`ALTER TABLE stock_movements ADD COLUMN supplier_name TEXT`); } catch(e) {}
    // ──────────────────────────────────────────────────────────────────────

    // ── Migrations for existing databases ──────────────────────────────────
    db.exec(`CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amount REAL NOT NULL,
      category TEXT NOT NULL DEFAULT 'other',
      description TEXT,
      paid_to TEXT,
      date TEXT NOT NULL DEFAULT (DATE('now')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category)`);
    // Add employee_id to appointments if missing
    try { db.exec(`ALTER TABLE appointments ADD COLUMN employee_id INTEGER REFERENCES employees(id)`); } catch(e) {}
    // Add birth_date to customers if missing
    try { db.exec(`ALTER TABLE customers ADD COLUMN birth_date TEXT`); } catch(e) {}
    // Add allowance columns to employees if missing
    try { db.exec(`ALTER TABLE employees ADD COLUMN daily_allowance REAL DEFAULT 0`); } catch(e) {}
    try { db.exec(`ALTER TABLE employees ADD COLUMN weekly_allowance REAL DEFAULT 0`); } catch(e) {}
    // Add display_order column to employees if missing
    try { db.exec(`ALTER TABLE employees ADD COLUMN display_order INTEGER DEFAULT 0`); } catch(e) {}
    // Initialize display_order for existing employees (set to id so first-run order is by insertion order)
    try { db.exec(`UPDATE employees SET display_order = id WHERE display_order = 0 OR display_order IS NULL`); } catch(e) {}
    // Add employee_id to invoices if missing (for DayClose employee revenue breakdown)
    try { db.exec(`ALTER TABLE invoices ADD COLUMN employee_id INTEGER REFERENCES employees(id)`); } catch(e) {}
    // Add employee fields to queue if missing
    try { db.exec(`ALTER TABLE queue ADD COLUMN employee_id INTEGER REFERENCES employees(id)`); } catch(e) {}
    try { db.exec(`ALTER TABLE queue ADD COLUMN employee_name TEXT`); } catch(e) {}
    // Add chair_id to queue if missing (multi-chair support: 5 royal + 1 children)
    try { db.exec(`ALTER TABLE queue ADD COLUMN chair_id INTEGER`); } catch(e) {}
    // Employee payments table (for assistant daily/weekly payments)
    db.exec(`CREATE TABLE IF NOT EXISTS employee_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      payment_type TEXT NOT NULL DEFAULT 'daily',
      payment_date TEXT NOT NULL DEFAULT (DATE('now')),
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (employee_id) REFERENCES employees(id)
    )`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_emp_payments_employee ON employee_payments(employee_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_emp_payments_date ON employee_payments(payment_date)`);
    // Employee loans table (سلف الموظف)
    db.exec(`CREATE TABLE IF NOT EXISTS employee_loans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      loan_date TEXT NOT NULL DEFAULT (DATE('now')),
      reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (employee_id) REFERENCES employees(id)
    )`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_emp_loans_employee ON employee_loans(employee_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_emp_loans_date ON employee_loans(loan_date)`);

    // Migration: Remove UNIQUE + NOT NULL from customers.phone
    // (allows multiple customers with no phone or same phone)
    try {
      const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='customers'").get();
      if (row && row.sql && /phone\s+TEXT\s+UNIQUE/i.test(row.sql)) {
        console.log('Migrating customers table: removing phone UNIQUE constraint...');
        db.exec(`
          PRAGMA foreign_keys = OFF;
          CREATE TABLE customers_v2 (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            phone TEXT,
            email TEXT,
            address TEXT,
            notes TEXT,
            loyalty_points INTEGER DEFAULT 0,
            total_visits INTEGER DEFAULT 0,
            total_spent REAL DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
          );
          INSERT INTO customers_v2 (id, name, phone, email, address, notes, loyalty_points, total_visits, total_spent, created_at, updated_at)
            SELECT id, name, phone, email, address, notes, loyalty_points, total_visits, total_spent, created_at, updated_at FROM customers;
          DROP TABLE customers;
          ALTER TABLE customers_v2 RENAME TO customers;
          CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
          CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name);
          PRAGMA foreign_keys = ON;
        `);
        console.log('Customers table migration complete.');
      }
    } catch(e) {
      console.error('Migration: customers phone constraint removal failed:', e.message);
    }
    // ── Fix: remove duplicate seed rows that accumulated due to missing IDs ──
    // Each app start used to INSERT OR IGNORE without an explicit id (no conflict
    // could occur), so we may have many copies of the same default service/drink/
    // product.  Keep only the row with the minimum id for each name_ar and delete
    // the rest.  User-added rows are unaffected because their names differ.
    try {
      db.exec(`
        DELETE FROM services
        WHERE id NOT IN (
          SELECT MIN(id) FROM services GROUP BY name_ar, category_id
        )
        AND name_ar IN ('حلاقة عادية', 'حلاقة + تهذيب', 'حلاقة أطفال');
      `);
    } catch(e) {}
    try {
      db.exec(`
        DELETE FROM drinks
        WHERE id NOT IN (
          SELECT MIN(id) FROM drinks GROUP BY name_ar
        )
        AND name_ar IN ('قهوة', 'شاي', 'عصير');
      `);
    } catch(e) {}
    try {
      db.exec(`
        DELETE FROM products
        WHERE id NOT IN (
          SELECT MIN(id) FROM products GROUP BY name_ar
        )
        AND name_ar IN ('كريم شعر', 'زيت شعر', 'ماكينة حلاقة');
      `);
    } catch(e) {}
    // ──────────────────────────────────────────────────────────────────────

    return true;
  } catch (error) {
    console.error('Database initialization error:', error);
    throw error;
  }
}

/**
 * Get database instance
 */
function getDatabase() {
  if (!db) {
    throw new Error('Database not initialized');
  }
  return db;
}

/**
 * Execute a SELECT query and return all rows
 */
function query(sql, params = []) {
  try {
    const stmt = db.prepare(sql);
    return stmt.all(params);
  } catch (error) {
    console.error('Query error:', error);
    throw error;
  }
}

/**
 * Execute a SELECT query and return first row
 */
function get(sql, params = []) {
  try {
    const stmt = db.prepare(sql);
    return stmt.get(params);
  } catch (error) {
    console.error('Get error:', error);
    throw error;
  }
}

/**
 * Execute INSERT, UPDATE, DELETE
 */
function run(sql, params = []) {
  try {
    const stmt = db.prepare(sql);
    return stmt.run(params);
  } catch (error) {
    console.error('Run error:', error);
    throw error;
  }
}

/**
 * Execute multiple statements in a transaction
 */
function transaction(callback) {
  const trans = db.transaction(callback);
  return trans();
}

/**
 * Close database connection
 */
function closeDatabase() {
  if (db) {
    db.close();
    db = null;
    console.log('Database connection closed');
  }
}

module.exports = {
  initDatabase,
  getDatabase,
  query,
  get,
  run,
  transaction,
  closeDatabase,
  getDatabasePath
};
