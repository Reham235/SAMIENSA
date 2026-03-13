const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

// Developer activation password hash (computed once at startup)
const DEV_PASSWORD_HASH = sha256('KHAled_2000');

// Database services
const db = require('./database/db');
const backupService = require('./src/services/backupService');
const invoiceService = require('./src/services/invoiceService');
const queueService = require('./src/services/queueService');
const appointmentsService = require('./src/services/appointmentsService');
const employeeService = require('./src/services/employeeService');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1024,
    minHeight: 600,
    backgroundColor: '#1A1A1A',
    show: false, // Don't show until ready-to-show fires (avoids white flash)
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      enableRemoteModule: false,
      backgroundThrottling: false,
      spellcheck: false,
      devTools: !app.isPackaged  // تعطيل DevTools نهائياً في الإنتاج
    },
    icon: path.join(__dirname, 'assets/icon.png'),
    frame: true,
    autoHideMenuBar: true
  });

  // شريط القائمة العلوي – قائمة المساعدة فقط
  const menu = Menu.buildFromTemplate([
    {
      label: 'مساعدة',
      submenu: [
        {
          label: '👨‍💻  معلومات المطور',
          enabled: false,
        },
        { type: 'separator' },
        {
          label: '  خالد محمد الغريب',
          icon: undefined,
          enabled: false,
        },
        { type: 'separator' },
        {
          label: '📞  01060241230',
          enabled: false,
        },
        {
          label: '📞  01019948857',
          enabled: false,
        },
        { type: 'separator' },
        {
          label: 'تواصل معنا',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'المساعدة والدعم الفني',
              message: 'المطوّر: خالد محمد الغريب',
              detail:
                'للاستفسار والدعم الفني:\n\n' +
                '📞  01060241230\n' +
                '📞  01019948857\n\n' +
                'يسعدنا مساعدتك في أي وقت.',
              buttons: ['حسناً'],
              defaultId: 0,
              noLink: true,
            });
          },
        },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);

  // Show window only when the renderer is fully ready (faster perceived startup)
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Load the app
  const isDevMode = !app.isPackaged && process.argv.includes('--dev');
  if (isDevMode) {
    // Development mode (only with --dev flag)
    mainWindow.loadURL('http://localhost:3000');
  } else {
    // Production mode - load from built renderer-dist
    mainWindow.loadFile(path.join(__dirname, 'renderer-dist/index.html'));

    // حظر فتح DevTools بأي طريقة في وضع الإنتاج
    mainWindow.webContents.on('devtools-opened', () => {
      mainWindow.webContents.closeDevTools();
    });

    // حظر اختصارات لوحة المفاتيح الخاصة بالـ DevTools
    mainWindow.webContents.on('before-input-event', (event, input) => {
      const isF12 = input.key === 'F12';
      const isInspect = (input.control || input.meta) && input.shift &&
                        (input.key === 'I' || input.key === 'i' || input.key === 'J' || input.key === 'j');
      const isReload = (input.control || input.meta) && (input.key === 'R' || input.key === 'r');
      if (isF12 || isInspect || isReload) {
        event.preventDefault();
      }
    });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// App ready
app.whenReady().then(() => {
  // Initialize database
  db.initDatabase();
  
  // Start backup scheduler
  backupService.initializeScheduler();
  
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// ── Emergency backup on graceful quit ──────────────────────────────────────
app.on('before-quit', () => {
  try {
    backupService.createEmergencyBackup();
  } catch (e) {
    console.error('[before-quit] Emergency backup error:', e);
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// ── Emergency backup on crash / unexpected close ────────────────────────────
function handleCrashBackup(signal) {
  console.log(`[${signal}] Unexpected exit – saving emergency backup...`);
  try {
    backupService.createEmergencyBackup();
  } catch (e) {
    console.error('[crash backup] Error:', e);
  }
}

process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err);
  handleCrashBackup('uncaughtException');
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
  // Do not exit – just log; Electron handles these gracefully
});

process.on('SIGTERM', () => { handleCrashBackup('SIGTERM'); process.exit(0); });
process.on('SIGINT',  () => { handleCrashBackup('SIGINT');  process.exit(0); });

// IPC Handlers

// Database operations
ipcMain.handle('db:query', async (event, sql, params) => {
  try {
    return { success: true, data: db.query(sql, params) };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db:get', async (event, sql, params) => {
  try {
    return { success: true, data: db.get(sql, params) };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db:run', async (event, sql, params) => {
  try {
    const result = db.run(sql, params);
    return { success: true, data: result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// File operations
ipcMain.handle('dialog:selectFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });
  return result.filePaths[0] || null;
});

ipcMain.handle('dialog:selectFile', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Backup Files', extensions: ['json'] }]
  });
  return result.filePaths[0] || null;
});

ipcMain.handle('file:read', async (event, filePath) => {
  try {
    const data = fs.readFileSync(filePath, 'utf8');
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('file:write', async (event, filePath, data) => {
  try {
    fs.writeFileSync(filePath, data, 'utf8');
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Backup operations
ipcMain.handle('backup:create', async (event, folderPath) => {
  try {
    const result = await backupService.createBackup(folderPath);
    return { success: true, data: result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('backup:restore', async (event, filePath) => {
  try {
    const result = await backupService.restoreBackup(filePath);
    return { success: true, data: result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('backup:schedule', async (event, interval) => {
  try {
    backupService.scheduleBackup(interval);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('backup:getLastBackup', async () => {
  try {
    const lastBackup = backupService.getLastBackupInfo();
    return { success: true, data: lastBackup };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Printer operations
ipcMain.handle('printer:print', async (event, data) => {
  try {
    const printerService = require('./src/services/printerService');
    const invoiceService = require('./src/services/invoiceService');
    let invoiceData = data;
    // If called with { invoiceId }, load the full invoice from DB first
    if (data && data.invoiceId !== undefined) {
      invoiceData = await invoiceService.getInvoiceById(data.invoiceId);
      if (!invoiceData) {
        throw new Error('Invoice not found: ' + data.invoiceId);
      }
    }
    await printerService.printInvoice(invoiceData);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('printer:test', async () => {
  try {
    const printerService = require('./src/services/printerService');
    await printerService.testPrint();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('printer:list', async () => {
  try {
    const printerService = require('./src/services/printerService');
    const printers = await printerService.listPrinters();
    return { success: true, data: printers };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('printer:printDaily', async (event, reportData) => {
  try {
    const printerService = require('./src/services/printerService');
    await printerService.printDailyReport(reportData);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('printer:printCustomerRecord', async (event, customerId) => {
  try {
    const printerService = require('./src/services/printerService');
    const customer = db.get('SELECT * FROM customers WHERE id = ?', [customerId]);
    if (!customer) return { success: false, error: 'العميل غير موجود' };
    const invoices = db.query(
      'SELECT * FROM invoices WHERE customer_id = ? ORDER BY created_at DESC',
      [customerId]
    );
    await printerService.printCustomerRecord(customer, invoices);
    return { success: true };
  } catch (error) {
    console.error('Print customer record error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('printer:printCustomersList', async (event) => {
  try {
    const printerService = require('./src/services/printerService');
    const customers = db.query(
      `SELECT c.*, (SELECT COUNT(*) FROM invoices WHERE customer_id = c.id) as invoice_count
       FROM customers c ORDER BY c.name`
    );
    await printerService.printCustomersList(customers);
    return { success: true };
  } catch (error) {
    console.error('Print customers list error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('printer:printReport', async (event, data) => {
  try {
    const printerService = require('./src/services/printerService');
    await printerService.printReport(data);
    return { success: true };
  } catch (error) {
    console.error('Print report error:', error);
    return { success: false, error: error.message };
  }
});

// Print Queue Ticket
ipcMain.handle('printer:getQueueTicketHtml', async (event, data) => {
  try {
    const printerService = require('./src/services/printerService');
    const html = await printerService.getQueueTicketHtml(data);
    return { success: true, html };
  } catch (error) {
    console.error('Get queue ticket HTML error:', error);
    return { success: false, error: error.message };
  }
});

// Print Preview
ipcMain.handle('printer:getPreviewHtml', async (event, type, data) => {
  try {
    const printerService = require('./src/services/printerService');
    const invoiceService = require('./src/services/invoiceService');
    const settingsService = require('./src/services/settingsService');
    
    let html = '';
    const paperWidth = parseInt(settingsService.getSetting('printer_paper_width', '80'));
    const salonInfo = settingsService.getSalonInfo();
    const isArabic = settingsService.getSetting('default_language', 'ar') === 'ar';

    switch (type) {
      case 'invoice':
        let invoiceData = data;
        if (data && data.invoiceId !== undefined) {
          invoiceData = await invoiceService.getInvoiceById(data.invoiceId);
          if (!invoiceData) throw new Error('Invoice not found: ' + data.invoiceId);
        }
        html = printerService.buildReceiptHtml(invoiceData, salonInfo, isArabic, paperWidth);
        break;

      case 'customerRecord':
        const customer = db.get('SELECT * FROM customers WHERE id = ?', [data.customerId]);
        if (!customer) throw new Error('العميل غير موجود');
        const invoices = db.query('SELECT * FROM invoices WHERE customer_id = ? ORDER BY created_at DESC', [data.customerId]);
        html = printerService.buildCustomerRecordHtml(customer, invoices, salonInfo, paperWidth);
        break;

      case 'customersList':
        const customers = db.query('SELECT c.*, (SELECT COUNT(*) FROM invoices WHERE customer_id = c.id) as invoice_count FROM customers c ORDER BY c.name');
        html = printerService.buildCustomersListHtml(customers, salonInfo, paperWidth);
        break;

      case 'report':
        html = printerService.buildReportPrintHtml(data, salonInfo, paperWidth);
        break;

      case 'dailyReport':
        html = printerService.buildDailyReportHtml(data, salonInfo, isArabic, paperWidth);
        break;

      case 'queueTicket':
        html = await printerService.getQueueTicketHtml(data);
        break;

      case 'wholesaleInvoice': {
        const wsService = require('./src/services/wholesaleService');
        let wInvoice = data;
        if (data && data.invoiceId !== undefined) {
          wInvoice = wsService.getWholesaleInvoiceById(data.invoiceId);
          if (!wInvoice) throw new Error('فاتورة الجملة غير موجودة: ' + data.invoiceId);
        }
        html = printerService.buildWholesaleReceiptHtml(wInvoice, salonInfo, paperWidth);
        break;
      }

      default:
        throw new Error('Unknown template type: ' + type);
    }

    return { success: true, html };
  } catch (error) {
    console.error('Get preview HTML error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('printer:printQueueTicket', async (event, data) => {
  try {
    const printerService = require('./src/services/printerService');
    await printerService.printQueueTicket(data);
    return { success: true };
  } catch (error) {
    console.error('Print queue ticket error:', error);
    return { success: false, error: error.message };
  }
});

// Settings
ipcMain.handle('settings:get', async (event, key) => {
  try {
    const settingsService = require('./src/services/settingsService');
    const value = settingsService.getSetting(key);
    return { success: true, data: value };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('settings:set', async (event, key, value) => {
  try {
    const settingsService = require('./src/services/settingsService');
    settingsService.setSetting(key, value);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('settings:getAll', async () => {
  try {
    const settingsService = require('./src/services/settingsService');
    const settings = settingsService.getAllSettings();
    return { success: true, data: settings };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// ================== Invoice Handlers ==================

// Save invoice
ipcMain.handle('invoice:save', async (event, invoiceData) => {
  try {
    console.log('Saving invoice...');
    // Inject manual datetime if configured
    const settingsService = require('./src/services/settingsService');
    const dtMode = settingsService.getSetting('datetime_mode', 'auto');
    if (dtMode === 'manual') {
      const manualDt = settingsService.getSetting('manual_datetime', '');
      if (manualDt) {
        invoiceData.created_at = manualDt;
      }
    }
    const result = await invoiceService.saveInvoice(invoiceData);
    return result;
  } catch (error) {
    console.error('Error in invoice:save handler:', error);
    return { success: false, error: error.message };
  }
});

// Update invoice
ipcMain.handle('invoice:update', async (event, invoiceId, invoiceData) => {
  try {
    console.log('Updating invoice...', invoiceId);
    // Inject manual datetime if configured
    const settingsService = require('./src/services/settingsService');
    const dtMode = settingsService.getSetting('datetime_mode', 'auto');
    if (dtMode === 'manual') {
      const manualDt = settingsService.getSetting('manual_datetime', '');
      if (manualDt) {
        invoiceData.created_at = manualDt;
      }
    }
    const result = await invoiceService.updateInvoice(invoiceId, invoiceData);
    return result;
  } catch (error) {
    console.error('Error in invoice:update handler:', error);
    return { success: false, error: error.message };
  }
});

// Get invoice by ID
ipcMain.handle('invoice:getById', async (event, invoiceId) => {
  try {
    const invoice = await invoiceService.getInvoiceById(invoiceId);
    return invoice;
  } catch (error) {
    console.error('Error in invoice:getById handler:', error);
    return null;
  }
});

// Get invoice by number
ipcMain.handle('invoice:getByNumber', async (event, invoiceNumber) => {
  try {
    const invoice = await invoiceService.getInvoiceByNumber(invoiceNumber);
    return invoice;
  } catch (error) {
    console.error('Error in invoice:getByNumber handler:', error);
    return null;
  }
});

// Update invoice status
ipcMain.handle('invoice:updateStatus', async (event, invoiceId, status) => {
  try {
    const result = await invoiceService.updateInvoiceStatus(invoiceId, status);
    return { success: result };
  } catch (error) {
    console.error('Error in invoice:updateStatus handler:', error);
    return { success: false, error: error.message };
  }
});

// Cancel invoice
ipcMain.handle('invoice:cancel', async (event, invoiceId) => {
  try {
    console.log('Cancelling invoice:', invoiceId);
    const result = await invoiceService.cancelInvoice(invoiceId);
    return result;
  } catch (error) {
    console.error('Error in invoice:cancel handler:', error);
    return { success: false, error: error.message };
  }
});

// Delete invoice
ipcMain.handle('invoice:delete', async (event, invoiceId) => {
  try {
    const result = await invoiceService.deleteInvoice(invoiceId);
    return result;
  } catch (error) {
    console.error('Error in invoice:delete handler:', error);
    return { success: false, error: error.message };
  }
});

// Delete customer along with ALL their invoices, commissions, payments
ipcMain.handle('customer:deleteWithInvoices', async (event, customerId) => {
  try {
    const result = await invoiceService.deleteCustomerWithAllInvoices(customerId);
    return result;
  } catch (error) {
    console.error('Error in customer:deleteWithInvoices handler:', error);
    return { success: false, error: error.message };
  }
});

// Generate invoice number (for preview)
ipcMain.handle('invoice:generateNumber', async () => {
  try {
    const number = await invoiceService.generateInvoiceNumber();
    return number;
  } catch (error) {
    console.error('Error in invoice:generateNumber handler:', error);
    return null;
  }
});

// ======================================================

// ================== Appointments Handlers ==================

// Create appointment
ipcMain.handle('appointments:create', async (event, appointmentData) => {
  try {
    const result = await appointmentsService.createAppointment(appointmentData);
    return result;
  } catch (error) {
    console.error('Error in appointments:create handler:', error);
    return null;
  }
});

// Update appointment
ipcMain.handle('appointments:update', async (event, appointmentId, updateData) => {
  try {
    const result = await appointmentsService.updateAppointment(appointmentId, updateData);
    return result;
  } catch (error) {
    console.error('Error in appointments:update handler:', error);
    return null;
  }
});

// Get appointment by ID
ipcMain.handle('appointments:getById', async (event, appointmentId) => {
  try {
    const appointment = await appointmentsService.getAppointmentById(appointmentId);
    return appointment;
  } catch (error) {
    console.error('Error in appointments:getById handler:', error);
    return null;
  }
});

// Get all appointments with filters
ipcMain.handle('appointments:getAll', async (event, filters) => {
  try {
    const appointments = await appointmentsService.getAppointments(filters);
    return appointments;
  } catch (error) {
    console.error('Error in appointments:getAll handler:', error);
    return [];
  }
});

// Get appointments by date
ipcMain.handle('appointments:getByDate', async (event, date) => {
  try {
    const appointments = await appointmentsService.getAppointmentsByDate(date);
    return appointments;
  } catch (error) {
    console.error('Error in appointments:getByDate handler:', error);
    return [];
  }
});

// Get appointments by month
ipcMain.handle('appointments:getByMonth', async (event, year, month) => {
  try {
    const appointments = await appointmentsService.getAppointmentsByMonth(year, month);
    return appointments;
  } catch (error) {
    console.error('Error in appointments:getByMonth handler:', error);
    return [];
  }
});

// Get upcoming appointments
ipcMain.handle('appointments:getUpcoming', async (event, days) => {
  try {
    const appointments = await appointmentsService.getUpcomingAppointments(days);
    return appointments;
  } catch (error) {
    console.error('Error in appointments:getUpcoming handler:', error);
    return [];
  }
});

// Update appointment status
ipcMain.handle('appointments:updateStatus', async (event, appointmentId, status) => {
  try {
    const result = await appointmentsService.updateAppointmentStatus(appointmentId, status);
    return result;
  } catch (error) {
    console.error('Error in appointments:updateStatus handler:', error);
    return null;
  }
});

// Cancel appointment
ipcMain.handle('appointments:cancel', async (event, appointmentId) => {
  try {
    const result = await appointmentsService.cancelAppointment(appointmentId);
    return result;
  } catch (error) {
    console.error('Error in appointments:cancel handler:', error);
    return null;
  }
});

// Confirm appointment
ipcMain.handle('appointments:confirm', async (event, appointmentId) => {
  try {
    const result = await appointmentsService.confirmAppointment(appointmentId);
    return result;
  } catch (error) {
    console.error('Error in appointments:confirm handler:', error);
    return null;
  }
});

// Complete appointment
ipcMain.handle('appointments:complete', async (event, appointmentId) => {
  try {
    const result = await appointmentsService.completeAppointment(appointmentId);
    return result;
  } catch (error) {
    console.error('Error in appointments:complete handler:', error);
    return null;
  }
});

// Mark as no show
ipcMain.handle('appointments:markNoShow', async (event, appointmentId) => {
  try {
    const result = await appointmentsService.markAsNoShow(appointmentId);
    return result;
  } catch (error) {
    console.error('Error in appointments:markNoShow handler:', error);
    return null;
  }
});

// Delete appointment
ipcMain.handle('appointments:delete', async (event, appointmentId) => {
  try {
    await appointmentsService.deleteAppointment(appointmentId);
    return { success: true };
  } catch (error) {
    console.error('Error in appointments:delete handler:', error);
    return { success: false, error: error.message };
  }
});

// Check availability
ipcMain.handle('appointments:checkAvailability', async (event, date, time, duration, excludeId) => {
  try {
    const isAvailable = await appointmentsService.checkAvailability(date, time, duration, excludeId);
    return isAvailable;
  } catch (error) {
    console.error('Error in appointments:checkAvailability handler:', error);
    return false;
  }
});

// Get stats
ipcMain.handle('appointments:getStats', async (event, startDate, endDate) => {
  try {
    const stats = await appointmentsService.getAppointmentStats(startDate, endDate);
    return stats;
  } catch (error) {
    console.error('Error in appointments:getStats handler:', error);
    return {};
  }
});

// Search appointments
ipcMain.handle('appointments:search', async (event, searchTerm) => {
  try {
    const results = await appointmentsService.searchAppointments(searchTerm);
    return results;
  } catch (error) {
    console.error('Error in appointments:search handler:', error);
    return [];
  }
});

// ======================================================

// ================== Customers Handlers ==================

// Get all customers
ipcMain.handle('customers:getAll', async () => {
  try {
    const customers = db.query('SELECT * FROM customers ORDER BY name ASC');
    return customers || [];
  } catch (error) {
    console.error('Error in customers:getAll handler:', error);
    return [];
  }
});

// ======================================================

// ================== Services Handlers ==================

// Get all services
ipcMain.handle('services:getAll', async () => {
  try {
    const services = db.query('SELECT * FROM services WHERE is_active = 1 ORDER BY name_ar ASC');
    return services || [];
  } catch (error) {
    console.error('Error in services:getAll handler:', error);
    return [];
  }
});

// ======================================================

// ================== Queue Handlers ==================

// Add to queue
ipcMain.handle('queue:add', async (event, queueData) => {
  try {
    const result = await queueService.addToQueue(queueData);
    return result;
  } catch (error) {
    console.error('Error in queue:add handler:', error);
    return null;
  }
});

// Get queue list
ipcMain.handle('queue:getList', async (event, status = 'all') => {
  try {
    const list = await queueService.getQueueList(status);
    return list;
  } catch (error) {
    console.error('Error in queue:getList handler:', error);
    return [];
  }
});

// Get current customer
ipcMain.handle('queue:getCurrent', async () => {
  try {
    const current = await queueService.getCurrentCustomer();
    return current;
  } catch (error) {
    console.error('Error in queue:getCurrent handler:', error);
    return null;
  }
});

// Get waiting customers
ipcMain.handle('queue:getWaiting', async () => {
  try {
    const waiting = await queueService.getWaitingCustomers();
    return waiting;
  } catch (error) {
    console.error('Error in queue:getWaiting handler:', error);
    return [];
  }
});

// Call next customer (accepts chairId + preferred barber for smart matching)
ipcMain.handle('queue:callNext', async (event, chairId = null, preferredEmployeeId = null) => {
  try {
    const result = await queueService.callNextCustomer(chairId, preferredEmployeeId);
    return result;
  } catch (error) {
    console.error('Error in queue:callNext handler:', error);
    throw error;
  }
});

// Assign specific waiting customer to a chair
ipcMain.handle('queue:assignToChair', async (event, queueId, chairId) => {
  try {
    const result = await queueService.assignToChair(queueId, chairId);
    return result;
  } catch (error) {
    console.error('Error in queue:assignToChair handler:', error);
    throw error;
  }
});

// Get all in-service customers (multi-chair)
ipcMain.handle('queue:getInService', async () => {
  try {
    const result = await queueService.getInServiceCustomers();
    return result;
  } catch (error) {
    console.error('Error in queue:getInService handler:', error);
    return [];
  }
});

// Complete service
ipcMain.handle('queue:complete', async (event, queueId) => {
  try {
    const result = await queueService.completeService(queueId);
    return result;
  } catch (error) {
    console.error('Error in queue:complete handler:', error);
    return null;
  }
});

// Skip customer
ipcMain.handle('queue:skip', async (event, queueId) => {
  try {
    const result = await queueService.skipCustomer(queueId);
    return result;
  } catch (error) {
    console.error('Error in queue:skip handler:', error);
    return null;
  }
});

// Remove from queue
ipcMain.handle('queue:remove', async (event, queueId) => {
  try {
    await queueService.removeFromQueue(queueId);
    return { success: true };
  } catch (error) {
    console.error('Error in queue:remove handler:', error);
    return { success: false, error: error.message };
  }
});

// Postpone customer (mark as absent)
ipcMain.handle('queue:postpone', async (event, queueId) => {
  try {
    const result = await queueService.postponeCustomer(queueId);
    return result;
  } catch (error) {
    console.error('Error in queue:postpone handler:', error);
    return null;
  }
});

// Restore postponed customer back to queue
ipcMain.handle('queue:restore', async (event, queueId) => {
  try {
    const result = await queueService.restorePostponed(queueId);
    return result;
  } catch (error) {
    console.error('Error in queue:restore handler:', error);
    return null;
  }
});

// Get postponed list
ipcMain.handle('queue:getPostponed', async () => {
  try {
    const result = await queueService.getPostponedList();
    return result;
  } catch (error) {
    console.error('Error in queue:getPostponed handler:', error);
    return [];
  }
});

// Get today's stats
ipcMain.handle('queue:getStats', async () => {
  try {
    const stats = await queueService.getTodayStats();
    return stats;
  } catch (error) {
    console.error('Error in queue:getStats handler:', error);
    return {};
  }
});

// Get chair count
ipcMain.handle('queue:getChairCount', async () => {
  try {
    const settingsService = require('./src/services/settingsService');
    return parseInt(settingsService.getSetting('chair_count', '6'), 10) || 6;
  } catch (error) {
    console.error('Error in queue:getChairCount:', error);
    return 6;
  }
});

// Set chair count
ipcMain.handle('queue:setChairCount', async (event, count) => {
  try {
    const settingsService = require('./src/services/settingsService');
    settingsService.setSetting('chair_count', String(count));
    return { success: true };
  } catch (error) {
    console.error('Error in queue:setChairCount:', error);
    return { success: false };
  }
});

// Get chair labels (custom names)
ipcMain.handle('queue:getChairLabels', async () => {
  try {
    const settingsService = require('./src/services/settingsService');
    const count = parseInt(settingsService.getSetting('chair_count', '6'), 10) || 6;
    const labels = {};
    for (let i = 1; i <= count; i++) {
      const val = settingsService.getSetting(`chair_label_${i}`, '');
      if (val) labels[i] = val;
    }
    return labels;
  } catch (error) {
    console.error('Error in queue:getChairLabels:', error);
    return {};
  }
});

// Save a single chair label
ipcMain.handle('queue:setChairLabel', async (event, chairId, label) => {
  try {
    const settingsService = require('./src/services/settingsService');
    settingsService.setSetting(`chair_label_${chairId}`, label || '');
    return { success: true };
  } catch (error) {
    console.error('Error in queue:setChairLabel:', error);
    return { success: false };
  }
});

// Get chair-barber assignments (chairId → employeeId map)
ipcMain.handle('queue:getChairBarbers', async () => {
  try {
    const settingsService = require('./src/services/settingsService');
    const count = parseInt(settingsService.getSetting('chair_count', '6'), 10) || 6;
    const barbers = {};
    for (let i = 1; i <= count; i++) {
      const val = settingsService.getSetting(`chair_barber_${i}`, '');
      if (val) barbers[i] = parseInt(val, 10);
    }
    return barbers;
  } catch (error) {
    console.error('Error in queue:getChairBarbers:', error);
    return {};
  }
});

// Set barber for a specific chair
ipcMain.handle('queue:setChairBarber', async (event, chairId, employeeId) => {
  try {
    const settingsService = require('./src/services/settingsService');
    settingsService.setSetting(`chair_barber_${chairId}`, employeeId ? String(employeeId) : '');
    return { success: true };
  } catch (error) {
    console.error('Error in queue:setChairBarber:', error);
    return { success: false };
  }
});

// Update queue entry (service, employee)
ipcMain.handle('queue:update', async (event, queueId, data) => {
  try {
    await queueService.updateQueueEntry(queueId, data);
    return { success: true };
  } catch (error) {
    console.error('Error in queue:update handler:', error);
    return { success: false, error: error.message };
  }
});

// Get queue details
ipcMain.handle('queue:getDetails', async (event, queueId) => {
  try {
    const details = await queueService.getQueueDetails(queueId);
    return details;
  } catch (error) {
    console.error('Error in queue:getDetails handler:', error);
    return null;
  }
});

// Reset queue
ipcMain.handle('queue:reset', async () => {
  try {
    await queueService.resetQueue();
    return { success: true };
  } catch (error) {
    console.error('Error in queue:reset handler:', error);
    return { success: false, error: error.message };
  }
});

// ======================================================

// ================== Wholesale Handlers ==================

ipcMain.handle('wholesale:getClients', async (event, search) => {
  try {
    const wholesaleService = require('./src/services/wholesaleService');
    return wholesaleService.getClients(search);
  } catch (error) {
    console.error('wholesale:getClients error:', error);
    return [];
  }
});

ipcMain.handle('wholesale:saveClient', async (event, data) => {
  try {
    const wholesaleService = require('./src/services/wholesaleService');
    return wholesaleService.saveClient(data);
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('wholesale:deleteClient', async (event, id) => {
  try {
    const wholesaleService = require('./src/services/wholesaleService');
    return wholesaleService.deleteClient(id);
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('wholesale:saveInvoice', async (event, data) => {
  try {
    const wholesaleService = require('./src/services/wholesaleService');
    return wholesaleService.saveWholesaleInvoice(data);
  } catch (error) {
    console.error('wholesale:saveInvoice error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('wholesale:getInvoices', async (event, filters) => {
  try {
    const wholesaleService = require('./src/services/wholesaleService');
    return wholesaleService.getWholesaleInvoices(filters);
  } catch (error) {
    console.error('wholesale:getInvoices error:', error);
    return [];
  }
});

ipcMain.handle('wholesale:getInvoiceById', async (event, id) => {
  try {
    const wholesaleService = require('./src/services/wholesaleService');
    return wholesaleService.getWholesaleInvoiceById(id);
  } catch (error) {
    console.error('wholesale:getInvoiceById error:', error);
    return null;
  }
});

ipcMain.handle('wholesale:cancelInvoice', async (event, id) => {
  try {
    const wholesaleService = require('./src/services/wholesaleService');
    return wholesaleService.cancelWholesaleInvoice(id);
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('wholesale:printInvoice', async (event, data) => {
  try {
    const wholesaleService = require('./src/services/wholesaleService');
    const printerService   = require('./src/services/printerService');
    const settingsService  = require('./src/services/settingsService');

    let invoice = data;
    if (data && data.invoiceId !== undefined) {
      invoice = wholesaleService.getWholesaleInvoiceById(data.invoiceId);
      if (!invoice) throw new Error('فاتورة الجملة غير موجودة: ' + data.invoiceId);
    }
    await printerService.printWholesaleInvoice(invoice);
    return { success: true };
  } catch (error) {
    console.error('wholesale:printInvoice error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('wholesale:deleteInvoice', async (event, id) => {
  try {
    const wholesaleService = require('./src/services/wholesaleService');
    return wholesaleService.deleteWholesaleInvoice(id);
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('wholesale:editInvoice', async (event, { id, data }) => {
  try {
    const wholesaleService = require('./src/services/wholesaleService');
    return wholesaleService.editWholesaleInvoice(id, data);
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('purchase:deleteOrder', async (event, id) => {
  try {
    const wholesaleService = require('./src/services/wholesaleService');
    return wholesaleService.deletePurchaseOrder(id);
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('purchase:editOrder', async (event, { id, data }) => {
  try {
    const wholesaleService = require('./src/services/wholesaleService');
    return wholesaleService.editPurchaseOrder(id, data);
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// ======================================================

// App info
ipcMain.handle('app:getVersion', () => {
  return app.getVersion();
});

ipcMain.handle('app:getPath', (event, name) => {
  return app.getPath(name);
});

// ================== Employees Handlers ==================

ipcMain.handle('employees:getAll', async (event, activeOnly) => {
  try {
    const data = employeeService.getAllEmployees(activeOnly);
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('employees:getById', async (event, id) => {
  try {
    const data = employeeService.getEmployeeById(id);
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('employees:create', async (event, employeeData) => {
  try {
    const data = employeeService.createEmployee(employeeData);
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('employees:update', async (event, id, employeeData) => {
  try {
    employeeService.updateEmployee(id, employeeData);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('employees:delete', async (event, id) => {
  try {
    employeeService.deleteEmployee(id);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('employees:toggleActive', async (event, id, isActive) => {
  try {
    employeeService.toggleEmployeeActive(id, isActive);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('employees:getReport', async (event, employeeId, startDate, endDate) => {
  try {
    const data = employeeService.getEmployeeReport(employeeId, startDate, endDate);
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('employees:getAllReport', async (event, startDate, endDate) => {
  try {
    const data = employeeService.getAllEmployeesReport(startDate, endDate);
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('employees:addPayment', async (event, employeeId, amount, paymentType, paymentDate, notes) => {
  try {
    const data = employeeService.addEmployeePayment(employeeId, amount, paymentType, paymentDate, notes);
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('employees:getPayments', async (event, employeeId, startDate, endDate) => {
  try {
    const data = employeeService.getEmployeePayments(employeeId, startDate, endDate);
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('employees:addLoan', async (event, employeeId, amount, loanDate, reason) => {
  try {
    const data = employeeService.addEmployeeLoan(employeeId, amount, loanDate, reason);
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('employees:getLoans', async (event, employeeId, startDate, endDate) => {
  try {
    const data = employeeService.getEmployeeLoans(employeeId, startDate, endDate);
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('employees:reorder', async (event, orderedList) => {
  try {
    employeeService.reorderEmployees(orderedList);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// ======================================================
// Auth IPC Handlers

ipcMain.handle('auth:check', async () => {
  try {
    const row = db.get('SELECT value FROM settings WHERE key = ?', ['app_password_hash']);
    const hasPassword = !!(row && row.value);
    return { success: true, hasPassword };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('auth:setup', async (event, password) => {
  try {
    const hash = sha256(password);
    db.run(
      'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
      ['app_password_hash', hash]
    );
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('auth:login', async (event, password) => {
  try {
    const hash = sha256(password);
    const adminRow = db.get('SELECT value FROM settings WHERE key = ?', ['app_password_hash']);
    const cashierRow = db.get('SELECT value FROM settings WHERE key = ?', ['cashier_password_hash']);
    
    if (adminRow && adminRow.value === hash) {
      return { success: true, role: 'admin' };
    }
    
    if (cashierRow && cashierRow.value === hash) {
      return { success: true, role: 'cashier' };
    }
    
    if (!adminRow || !adminRow.value) {
      return { success: false, error: 'no_password' };
    }
    
    return { success: false, error: 'wrong_password' };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('auth:changePassword', async (event, currentPassword, newPassword, type = 'admin') => {
  try {
    const hash = sha256(currentPassword);
    const adminRow = db.get('SELECT value FROM settings WHERE key = ?', ['app_password_hash']);
    
    // Only admin can change passwords, verify admin password first
    if (!adminRow || !adminRow.value) return { success: false, error: 'no_password' };
    if (adminRow.value !== hash) return { success: false, error: 'wrong_password' };
    
    const targetKey = type === 'cashier' ? 'cashier_password_hash' : 'app_password_hash';
    db.run(
      'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
      [targetKey, newPassword ? sha256(newPassword) : '']
    );
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('auth:verifyPassword', async (event, password) => {
  try {
    const row = db.get('SELECT value FROM settings WHERE key = ?', ['app_password_hash']);
    if (!row || !row.value) return { success: false, error: 'no_password' };
    const match = sha256(password) === row.value;
    return { success: match, error: match ? null : 'wrong_password' };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('auth:getProtectedPages', async () => {
  try {
    const row = db.get('SELECT value FROM settings WHERE key = ?', ['protected_pages']);
    const pages = row && row.value ? JSON.parse(row.value) : [];
    return { success: true, data: pages };
  } catch (error) {
    return { success: false, error: error.message, data: [] };
  }
});

ipcMain.handle('auth:setProtectedPages', async (event, pages) => {
  try {
    db.run(
      'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
      ['protected_pages', JSON.stringify(pages)]
    );
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('auth:checkActivation', async () => {
  try {
    const flagPath = path.join(app.getPath('userData'), 'activated.flag');
    const isActivated = fs.existsSync(flagPath);
    return { success: true, isActivated };
  } catch (error) {
    return { success: false, error: error.message, isActivated: false };
  }
});

ipcMain.handle('auth:verifyDevPassword', async (event, password) => {
  try {
    const match = sha256(password) === DEV_PASSWORD_HASH;
    return { success: match };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('auth:writeActivation', async () => {
  try {
    const flagPath = path.join(app.getPath('userData'), 'activated.flag');
    fs.writeFileSync(flagPath, new Date().toISOString(), 'utf8');
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// ======================================================

console.log('DOCTOR SALON - Main process started');
