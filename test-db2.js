const { app } = require('electron');
const Database = require('better-sqlite3');
const path = require('path');
const os = require('os');
app.whenReady().then(() => {
    const dbPath = path.join(os.homedir(), 'AppData', 'Roaming', 'doctor-salon', 'database', 'doctor-salon.db');
    console.log('Testing DB at:', dbPath);
    try {
        const db = new Database(dbPath, { readonly: false });
        const maxOrder = db.prepare('SELECT MAX(display_order) as max FROM service_categories').get();
        console.log('MAX ORDER:', maxOrder);
        if (!maxOrder) {
            console.log('No max order returned');
        } else {
            console.log('maxOrder.max:', maxOrder.max);
        }
    } catch (e) {
        console.error('ERROR:', e.message);
    }
    app.quit();
});
