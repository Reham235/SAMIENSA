const { app } = require('electron');
const Database = require('better-sqlite3');
const path = require('path');
const os = require('os');
app.whenReady().then(() => {
    const dbPath = path.join(os.homedir(), 'AppData', 'Roaming', 'doctor-salon', 'database', 'doctor-salon.db');
    console.log('Testing DB at:', dbPath);
    try {
        const db = new Database(dbPath, { readonly: false });
        console.log('DB open success');
        const res = db.prepare(`INSERT INTO service_categories (name_ar, name_en, display_order) VALUES (?, ?, ?)`).run('تجربة', '', 99);
        console.log('Result:', res);
    } catch (e) {
        console.error('ERROR:', e.message);
    }
    app.quit();
});
