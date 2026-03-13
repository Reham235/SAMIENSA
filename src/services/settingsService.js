const db = require('../../database/db');

/**
 * Get a setting value by key
 */
function getSetting(key, defaultValue = null) {
  try {
    const result = db.get('SELECT value FROM settings WHERE key = ?', [key]);
    return result ? result.value : defaultValue;
  } catch (error) {
    console.error('Error getting setting:', error);
    return defaultValue;
  }
}

/**
 * Set a setting value
 */
function setSetting(key, value) {
  try {
    const exists = db.get('SELECT key FROM settings WHERE key = ?', [key]);
    
    if (exists) {
      db.run(
        'UPDATE settings SET value = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?',
        [String(value), key]
      );
    } else {
      db.run(
        'INSERT INTO settings (key, value) VALUES (?, ?)',
        [key, String(value)]
      );
    }
    
    return true;
  } catch (error) {
    console.error('Error setting setting:', error);
    throw error;
  }
}

/**
 * Get all settings as an object
 */
function getAllSettings() {
  try {
    const rows = db.query('SELECT key, value FROM settings');
    const settings = {};
    rows.forEach(row => {
      settings[row.key] = row.value;
    });
    return settings;
  } catch (error) {
    console.error('Error getting all settings:', error);
    throw error;
  }
}

/**
 * Delete a setting
 */
function deleteSetting(key) {
  try {
    db.run('DELETE FROM settings WHERE key = ?', [key]);
    return true;
  } catch (error) {
    console.error('Error deleting setting:', error);
    throw error;
  }
}

/**
 * Get salon info for receipts
 */
function getSalonInfo() {
  const settings = getAllSettings();
  return {
    nameAr: settings.salon_name_ar !== undefined && settings.salon_name_ar !== null ? settings.salon_name_ar : 'دكتور صالون',
    nameEn: settings.salon_name_en !== undefined && settings.salon_name_en !== null ? settings.salon_name_en : 'DOCTOR SALON',
    address: settings.salon_address || '',
    phone: settings.salon_phone || '',
    logo: settings.salon_logo || '',
    currencySymbol: settings.currency_symbol || 'جنيه',
    currencyCode: settings.currency_code || 'EGP'
  };
}

module.exports = {
  getSetting,
  setSetting,
  getAllSettings,
  deleteSetting,
  getSalonInfo
};
