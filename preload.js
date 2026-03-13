const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // Database operations
  db: {
    query: (sql, params) => ipcRenderer.invoke('db:query', sql, params),
    get: (sql, params) => ipcRenderer.invoke('db:get', sql, params),
    run: (sql, params) => ipcRenderer.invoke('db:run', sql, params)
  },

  // File operations
  file: {
    read: (filePath) => ipcRenderer.invoke('file:read', filePath),
    write: (filePath, data) => ipcRenderer.invoke('file:write', filePath, data)
  },

  // Dialog operations
  dialog: {
    selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),
    selectFile: () => ipcRenderer.invoke('dialog:selectFile')
  },

  // Backup operations
  backup: {
    create: (folderPath) => ipcRenderer.invoke('backup:create', folderPath),
    restore: (filePath) => ipcRenderer.invoke('backup:restore', filePath),
    schedule: (interval) => ipcRenderer.invoke('backup:schedule', interval),
    getLastBackup: () => ipcRenderer.invoke('backup:getLastBackup')
  },

  // Printer operations
  printer: {
    print: (invoiceData) => ipcRenderer.invoke('printer:print', invoiceData),
    test: () => ipcRenderer.invoke('printer:test'),
    list: () => ipcRenderer.invoke('printer:list'),
    printDaily: (reportData) => ipcRenderer.invoke('printer:printDaily', reportData),
    printCustomerRecord: (customerId) => ipcRenderer.invoke('printer:printCustomerRecord', customerId),
    printCustomersList: () => ipcRenderer.invoke('printer:printCustomersList'),
    printReport: (data) => ipcRenderer.invoke('printer:printReport', data),
    printQueueTicket: (data) => ipcRenderer.invoke('printer:printQueueTicket', data),
    getQueueTicketHtml: (data) => ipcRenderer.invoke('printer:getQueueTicketHtml', data),
    getPreviewHtml: (type, data) => ipcRenderer.invoke('printer:getPreviewHtml', type, data),
  },

  // Settings operations
  settings: {
    get: (key) => ipcRenderer.invoke('settings:get', key),
    set: (key, value) => ipcRenderer.invoke('settings:set', key, value),
    getAll: () => ipcRenderer.invoke('settings:getAll')
  },

  // Invoice operations
  invoice: {
    save: (invoiceData) => ipcRenderer.invoke('invoice:save', invoiceData),
    update: (invoiceId, invoiceData) => ipcRenderer.invoke('invoice:update', invoiceId, invoiceData),
    getById: (invoiceId) => ipcRenderer.invoke('invoice:getById', invoiceId),
    getByNumber: (invoiceNumber) => ipcRenderer.invoke('invoice:getByNumber', invoiceNumber),
    updateStatus: (invoiceId, status) => ipcRenderer.invoke('invoice:updateStatus', invoiceId, status),
    cancel: (invoiceId) => ipcRenderer.invoke('invoice:cancel', invoiceId),
    delete: (invoiceId) => ipcRenderer.invoke('invoice:delete', invoiceId),
    generateNumber: () => ipcRenderer.invoke('invoice:generateNumber')
  },

  // App operations
  app: {
    getVersion: () => ipcRenderer.invoke('app:getVersion'),
    getPath: (name) => ipcRenderer.invoke('app:getPath', name)
  },

  // Employee operations
  employees: {
    getAll: (activeOnly) => ipcRenderer.invoke('employees:getAll', activeOnly),
    getById: (id) => ipcRenderer.invoke('employees:getById', id),
    create: (data) => ipcRenderer.invoke('employees:create', data),
    update: (id, data) => ipcRenderer.invoke('employees:update', id, data),
    delete: (id) => ipcRenderer.invoke('employees:delete', id),
    toggleActive: (id, isActive) => ipcRenderer.invoke('employees:toggleActive', id, isActive),
    getReport: (employeeId, startDate, endDate) => ipcRenderer.invoke('employees:getReport', employeeId, startDate, endDate),
    getAllReport: (startDate, endDate) => ipcRenderer.invoke('employees:getAllReport', startDate, endDate),
    addPayment: (employeeId, amount, paymentType, paymentDate, notes) => ipcRenderer.invoke('employees:addPayment', employeeId, amount, paymentType, paymentDate, notes),
    getPayments: (employeeId, startDate, endDate) => ipcRenderer.invoke('employees:getPayments', employeeId, startDate, endDate),
    addLoan: (employeeId, amount, loanDate, reason) => ipcRenderer.invoke('employees:addLoan', employeeId, amount, loanDate, reason),
    getLoans: (employeeId, startDate, endDate) => ipcRenderer.invoke('employees:getLoans', employeeId, startDate, endDate),
    reorder: (orderedList) => ipcRenderer.invoke('employees:reorder', orderedList)
  },

  // Auth operations
  auth: {
    check: () => ipcRenderer.invoke('auth:check'),
    setup: (password) => ipcRenderer.invoke('auth:setup', password),
    login: (password) => ipcRenderer.invoke('auth:login', password),
    changePassword: (currentPassword, newPassword, type) => ipcRenderer.invoke('auth:changePassword', currentPassword, newPassword, type),
    verifyPassword: (password) => ipcRenderer.invoke('auth:verifyPassword', password),
    getProtectedPages: () => ipcRenderer.invoke('auth:getProtectedPages'),
    setProtectedPages: (pages) => ipcRenderer.invoke('auth:setProtectedPages', pages),
    checkActivation: () => ipcRenderer.invoke('auth:checkActivation'),
    verifyDevPassword: (password) => ipcRenderer.invoke('auth:verifyDevPassword', password),
    writeActivation: () => ipcRenderer.invoke('auth:writeActivation')
  },

  // Customer operations
  customer: {
    deleteWithInvoices: (customerId) => ipcRenderer.invoke('customer:deleteWithInvoices', customerId)
  },

  // Wholesale operations
  wholesale: {
    getClients:      (search) => ipcRenderer.invoke('wholesale:getClients', search),
    saveClient:      (data)   => ipcRenderer.invoke('wholesale:saveClient', data),
    deleteClient:    (id)     => ipcRenderer.invoke('wholesale:deleteClient', id),
    saveInvoice:     (data)   => ipcRenderer.invoke('wholesale:saveInvoice', data),
    getInvoices:     (filters) => ipcRenderer.invoke('wholesale:getInvoices', filters),
    getInvoiceById:  (id)     => ipcRenderer.invoke('wholesale:getInvoiceById', id),
    cancelInvoice:   (id)     => ipcRenderer.invoke('wholesale:cancelInvoice', id),
    deleteInvoice:   (id)     => ipcRenderer.invoke('wholesale:deleteInvoice', id),
    editInvoice:     (id, data) => ipcRenderer.invoke('wholesale:editInvoice', { id, data }),
    printInvoice:    (data)   => ipcRenderer.invoke('wholesale:printInvoice', data)
  },

  // Purchase Orders
  purchase: {
    deleteOrder: (id)       => ipcRenderer.invoke('purchase:deleteOrder', id),
    editOrder:   (id, data) => ipcRenderer.invoke('purchase:editOrder', { id, data }),
  },

  // General invoke wrapper for queue, customers, services from Queue.jsx
  invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args)
});

console.log('Preload script loaded - electronAPI exposed to renderer');
