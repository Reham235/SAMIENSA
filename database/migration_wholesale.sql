-- Wholesale System Migration
-- جداول نظام البيع بالجملة

-- سجل عملاء الجملة (أصحاب الصالونات الأخرى)
CREATE TABLE IF NOT EXISTS wholesale_clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT,
    salon_name TEXT,
    address TEXT,
    notes TEXT,
    total_purchases REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_wholesale_clients_name ON wholesale_clients(name);
CREATE INDEX IF NOT EXISTS idx_wholesale_clients_phone ON wholesale_clients(phone);

-- فواتير الجملة
CREATE TABLE IF NOT EXISTS wholesale_invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_number TEXT UNIQUE NOT NULL,
    client_id INTEGER,
    client_name TEXT,
    client_phone TEXT,
    salon_name TEXT,
    subtotal REAL NOT NULL,
    total REAL NOT NULL,
    paid REAL DEFAULT 0,
    balance REAL DEFAULT 0,
    payment_method TEXT NOT NULL,
    payment_method_2 TEXT,
    paid_amount_1 REAL DEFAULT 0,
    paid_amount_2 REAL DEFAULT 0,
    notes TEXT,
    status TEXT DEFAULT 'completed',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (client_id) REFERENCES wholesale_clients(id)
);

CREATE INDEX IF NOT EXISTS idx_wholesale_invoices_number ON wholesale_invoices(invoice_number);
CREATE INDEX IF NOT EXISTS idx_wholesale_invoices_client ON wholesale_invoices(client_id);
CREATE INDEX IF NOT EXISTS idx_wholesale_invoices_date ON wholesale_invoices(created_at);
CREATE INDEX IF NOT EXISTS idx_wholesale_invoices_status ON wholesale_invoices(status);

-- بنود فواتير الجملة
CREATE TABLE IF NOT EXISTS wholesale_invoice_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    product_name_ar TEXT NOT NULL,
    product_name_en TEXT,
    quantity INTEGER DEFAULT 1,
    cost_price REAL NOT NULL,
    profit_percent REAL NOT NULL DEFAULT 10,
    unit_price REAL NOT NULL,
    subtotal REAL NOT NULL,
    FOREIGN KEY (invoice_id) REFERENCES wholesale_invoices(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_wholesale_items_invoice ON wholesale_invoice_items(invoice_id);
