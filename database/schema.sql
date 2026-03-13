-- DOCTOR SALON Database Schema
-- SQLite Database for POS System

-- Settings table
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Customers table
CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT UNIQUE NOT NULL,
    email TEXT,
    address TEXT,
    notes TEXT,
    loyalty_points INTEGER DEFAULT 0,
    total_visits INTEGER DEFAULT 0,
    total_spent REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name);

-- Service Categories (Haircut types)
CREATE TABLE IF NOT EXISTS service_categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    display_order INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Services (Haircuts)
CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL,
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    price REAL NOT NULL,
    duration_minutes INTEGER DEFAULT 30,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES service_categories(id)
);

CREATE INDEX IF NOT EXISTS idx_services_category ON services(category_id);
CREATE INDEX IF NOT EXISTS idx_services_active ON services(is_active);

-- Drinks table
CREATE TABLE IF NOT EXISTS drinks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    price REAL NOT NULL,
    is_complimentary_first INTEGER DEFAULT 0, -- Deprecated: use first_time_discount_percent
    first_time_discount_percent INTEGER DEFAULT 0, -- خصم للمرة الأولى بالنسبة المئوية (0-100)
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Products table (Cosmetics/Retail items)
CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    cost REAL DEFAULT 0,
    stock INTEGER DEFAULT 0,
    min_stock INTEGER DEFAULT 5,
    category TEXT DEFAULT 'general',
    barcode TEXT,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_products_stock ON products(stock);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
CREATE INDEX IF NOT EXISTS idx_products_active ON products(is_active);

-- Invoices table
CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_number TEXT UNIQUE NOT NULL,
    customer_id INTEGER,
    customer_name TEXT,
    customer_phone TEXT,
    subtotal REAL NOT NULL,
    discount_type TEXT,
    discount_value REAL DEFAULT 0,
    discount_amount REAL DEFAULT 0,
    total REAL NOT NULL,
    paid REAL DEFAULT 0,
    balance REAL DEFAULT 0,
    payment_method TEXT NOT NULL,
    payment_method_2 TEXT,
    paid_amount_1 REAL DEFAULT 0,
    paid_amount_2 REAL DEFAULT 0,
    notes TEXT,
    status TEXT DEFAULT 'completed',
    created_by TEXT,
    employee_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id)
);

CREATE INDEX IF NOT EXISTS idx_invoices_number ON invoices(invoice_number);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(created_at);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);

-- Invoice Items table
CREATE TABLE IF NOT EXISTS invoice_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL,
    item_type TEXT NOT NULL,
    item_id INTEGER NOT NULL,
    item_name_ar TEXT NOT NULL,
    item_name_en TEXT NOT NULL,
    quantity INTEGER DEFAULT 1,
    unit_price REAL NOT NULL,
    subtotal REAL NOT NULL,
    notes TEXT,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_type ON invoice_items(item_type);

-- Appointments table
CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    appointment_date DATE NOT NULL,
    appointment_time TIME NOT NULL,
    service_id INTEGER,
    service_name TEXT,
    duration_minutes INTEGER DEFAULT 30,
    status TEXT DEFAULT 'scheduled',
    notes TEXT,
    reminder_sent INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (service_id) REFERENCES services(id)
);

CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(appointment_date);
CREATE INDEX IF NOT EXISTS idx_appointments_customer ON appointments(customer_id);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status);

-- Queue table
CREATE TABLE IF NOT EXISTS queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER,
    customer_name TEXT NOT NULL,
    customer_phone TEXT,
    service_id INTEGER,
    service_name TEXT,
    status TEXT DEFAULT 'waiting',
    queue_number INTEGER,
    added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    started_at DATETIME,
    completed_at DATETIME,
    notes TEXT,
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (service_id) REFERENCES services(id)
);

CREATE INDEX IF NOT EXISTS idx_queue_status ON queue(status);
CREATE INDEX IF NOT EXISTS idx_queue_added ON queue(added_at);

-- Stock movements table (for inventory tracking)
CREATE TABLE IF NOT EXISTS stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    movement_type TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    reference_type TEXT,
    reference_id INTEGER,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_date ON stock_movements(created_at);

-- Customer payments table (for balance tracking)
CREATE TABLE IF NOT EXISTS customer_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL,
    invoice_id INTEGER,
    amount REAL NOT NULL,
    payment_method TEXT NOT NULL,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (invoice_id) REFERENCES invoices(id)
);

CREATE INDEX IF NOT EXISTS idx_customer_payments_customer ON customer_payments(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_payments_invoice ON customer_payments(invoice_id);

-- Employees table
CREATE TABLE IF NOT EXISTS employees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT,
    role TEXT DEFAULT 'barber',
    commission_type TEXT NOT NULL DEFAULT 'percentage',
    commission_value REAL NOT NULL DEFAULT 0,
    base_salary REAL NOT NULL DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_employees_active ON employees(is_active);

-- Employee commissions table (تسجيل العمولات لكل بند خدمة)
CREATE TABLE IF NOT EXISTS employee_commissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    invoice_id INTEGER NOT NULL,
    invoice_item_id INTEGER NOT NULL,
    service_name TEXT NOT NULL,
    service_price REAL NOT NULL,
    commission_type TEXT NOT NULL,
    commission_value REAL NOT NULL,
    commission_amount REAL NOT NULL,
    commission_date DATE NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (employee_id) REFERENCES employees(id),
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
    FOREIGN KEY (invoice_item_id) REFERENCES invoice_items(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_emp_commissions_employee ON employee_commissions(employee_id);
CREATE INDEX IF NOT EXISTS idx_emp_commissions_invoice ON employee_commissions(invoice_id);
CREATE INDEX IF NOT EXISTS idx_emp_commissions_date ON employee_commissions(commission_date);

-- Migration: Add employee columns to invoice_items (silently ignored if already exist)
ALTER TABLE invoice_items ADD COLUMN employee_id INTEGER REFERENCES employees(id);
ALTER TABLE invoice_items ADD COLUMN employee_name TEXT;
ALTER TABLE invoice_items ADD COLUMN commission_amount REAL DEFAULT 0;

-- Insert default settings
INSERT OR IGNORE INTO settings (key, value) VALUES 
    ('salon_name_ar', 'دكتور صالون'),
    ('salon_name_en', 'DOCTOR SALON'),
    ('salon_address', ''),
    ('salon_phone', ''),
    ('currency_symbol', 'جنيه'),
    ('currency_code', 'EGP'),
    ('tax_enabled', '0'),
    ('tax_rate', '0'),
    ('default_language', 'ar'),
    ('printer_name', ''),
    ('printer_paper_width', '80'),
    ('printer_copies', '1'),
    ('backup_enabled', '1'),
    ('backup_interval', 'day'),
    ('backup_path', ''),
    ('last_backup_date', ''),
    ('invoice_prefix', 'INV'),
    ('sound_enabled', '1'),
    ('low_stock_alert', '1');

-- Insert default service categories
INSERT OR IGNORE INTO service_categories (id, name_ar, name_en, display_order) VALUES 
    (1, 'شبابي', 'Adult', 1),
    (2, 'أطفالي', 'Kids', 2);

-- Insert sample services
INSERT OR IGNORE INTO services (id, category_id, name_ar, name_en, price) VALUES 
    (1, 1, 'حلاقة عادية', 'Regular Haircut', 50),
    (2, 1, 'حلاقة + تهذيب', 'Haircut + Trim', 70),
    (3, 2, 'حلاقة أطفال', 'Kids Haircut', 40);

-- Insert sample drinks
INSERT OR IGNORE INTO drinks (id, name_ar, name_en, price, is_complimentary_first) VALUES 
    (1, 'قهوة', 'Coffee', 15, 1),
    (2, 'شاي', 'Tea', 10, 1),
    (3, 'عصير', 'Juice', 20, 0);

-- Insert sample products
INSERT OR IGNORE INTO products (id, name_ar, name_en, price, stock, min_stock, category) VALUES 
    (1, 'كريم شعر', 'Hair Cream', 80, 10, 5, 'hair_care'),
    (2, 'زيت شعر', 'Hair Oil', 100, 8, 5, 'hair_care'),
    (3, 'ماكينة حلاقة', 'Hair Trimmer', 250, 3, 2, 'tools');

-- Expenses table
CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    amount REAL NOT NULL,
    category TEXT NOT NULL DEFAULT 'other',
    description TEXT,
    paid_to TEXT,
    date TEXT NOT NULL DEFAULT (DATE('now')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
