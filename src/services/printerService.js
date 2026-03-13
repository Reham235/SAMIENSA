const { BrowserWindow } = require('electron');
const settingsService = require('./settingsService');
const path = require('path');
const fs   = require('fs');
const os   = require('os');

/**
 * Font size presets — keyed by size name then paper width (mm)
 * { setting_value: { 58: bodyPx, 80: bodyPx } }
 */
const FONT_MAP = {
  xxs: { 58: 7,  80: 8  },
  xs:  { 58: 9,  80: 11 },
  sm:  { 58: 11, 80: 13 },
  md:  { 58: 13, 80: 16 },
  lg:  { 58: 16, 80: 20 },
  xl:  { 58: 19, 80: 24 }
};

function getFontSizes(paperWidth, sizeKey) {
  const key    = FONT_MAP[sizeKey] ? sizeKey : 'md';
  const base   = FONT_MAP[key][paperWidth] || FONT_MAP[key][80];
  return {
    fontSize:       base + 'px',
    fontSizeSm:     (base - 2) + 'px',
    fontSizeHeader: Math.round(base * 1.35) + 'px',
    fontSizeTotal:  Math.round(base * 1.18) + 'px',
    lineHeight:     '1.2',
    cellPad:        base >= 16 ? '4px' : '3px'
  };
}

/**
 * Universal base CSS block shared by ALL print templates
 */
function baseStyleBlock(widthPx, fontSize, lineHeight) {
  return `@page { margin: 0 !important; padding: 0 !important; size: auto; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Tajawal', 'Cairo', 'Arial', sans-serif;
      font-size: ${fontSize};
      font-weight: bold;
      line-height: ${lineHeight};
      color: #000;
      width: 100%;
      max-width: ${widthPx}px;
      margin: 0 auto !important;
      padding: 0 34px 0 4px !important;
      direction: rtl;
    }
    .center { text-align: center; }
    .bold   { font-weight: 700; }
    .sep    { border-bottom: 1.5px solid #000; margin: 3px 0; }
    table   { width: 100%; max-width: 100%; border-collapse: collapse; border: 1.5px solid #000; margin: 4px 0; table-layout: fixed; }
    th, td  { border: 1px solid #000; padding: 2px; font-weight: bold; word-wrap: break-word; overflow-wrap: break-word; }
    thead tr { border-bottom: 2px solid #000; }`;
}

/**
 * Standardized salon header — respects printer_font_size setting
 */
function buildStandardHeader(salonInfo) {
  const paperWidth = parseInt(settingsService.getSetting('printer_paper_width', '80'));
  const sizeKey    = settingsService.getSetting('printer_font_size', 'md');
  const { fontSizeHeader, fontSizeSm } = getFontSizes(paperWidth, sizeKey);

  const LOGO_SIZE_MAP = { none: 0, sm: 40, md: 60, lg: 80, xl: 110 };
  const logoSizeKey = settingsService.getSetting('printer_logo_size', 'md');
  const logoPx = LOGO_SIZE_MAP[logoSizeKey] ?? 60;

  const hasEn = salonInfo.nameEn && salonInfo.nameEn.trim() !== '' && salonInfo.nameEn !== 'null' && salonInfo.nameEn !== 'undefined';
  const logoHtml = (salonInfo.logo && logoPx > 0)
    ? `<td style="width:${logoPx}px; text-align:left; vertical-align:middle; border:none; padding:0; padding-right:5px;">
         <img src="${salonInfo.logo}" style="width:100%; max-width:${logoPx}px; height:auto; object-fit:contain;" />
       </td>`
    : '';

  return `
  <table style="width:100%; border-collapse:collapse; border:none; margin:0 0 2px 0; padding:0; direction:rtl; table-layout:fixed;">
    <tr style="border:none;">
      <td style="text-align:center; vertical-align:middle; border:none; padding:0; word-wrap:break-word; overflow-wrap:break-word;">
        <div style="font-size:${fontSizeHeader}; font-weight:900; line-height:1.2; margin-bottom:0;">${salonInfo.nameAr || ''}</div>
        ${hasEn ? `<div style="font-size:${fontSizeSm}; font-weight:bold; margin-bottom:2px; text-align:center;">${salonInfo.nameEn}</div>` : ''}
      </td>
      ${logoHtml}
    </tr>
  </table>
  <div style="text-align:center; direction:rtl; margin-bottom:2px;">
    ${salonInfo.address ? `<div style="font-size:${fontSizeSm}; font-weight:bold; margin-bottom:2px;">${salonInfo.address}</div>` : ''}
    ${salonInfo.phone ? `<div style="font-size:${fontSizeSm}; font-weight:bold;">الهاتف: ${salonInfo.phone}</div>` : ''}
  </div>
  <div style="border-bottom:2px solid #000; margin:3px 0;"></div>`;
}

/**
 * Print HTML to a thermal printer using native Electron printing
 */
async function printHtml(html, printerName, paperWidth, copies) {
  return new Promise((resolve, reject) => {
    const widthPx = paperWidth === 58 ? 190 : 280;

    // Write to a temp file — avoids data: URL issues with silent printing in Electron 28+
    const tmpFile = path.join(os.tmpdir(), `salon_print_${Date.now()}.html`);
    try {
      fs.writeFileSync(tmpFile, html, 'utf8');
    } catch (e) {
      return reject(new Error('Failed to write temp print file: ' + e.message));
    }

    const cleanup = () => { try { fs.unlinkSync(tmpFile); } catch (_) {} };

    const win = new BrowserWindow({
      show: false,
      width: widthPx,
      height: 8000,          // large enough so tall receipts are never clipped
      webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: false }
    });

    win.loadFile(tmpFile);

    // Safety timeout — if did-finish-load never fires (e.g. broken logo URL),
    // reject after 10 s so the caller always gets an error instead of hanging.
    let loadFired = false;
    const loadTimeout = setTimeout(() => {
      if (!loadFired) {
        win.destroy();
        cleanup();
        reject(new Error('Print timeout: page did not finish loading within 10 s'));
      }
    }, 10000);

    win.webContents.once('did-finish-load', () => {
      loadFired = true;
      clearTimeout(loadTimeout);

      const printOptions = {
        silent: true,
        printBackground: true,
        deviceName: printerName,
        copies: copies || 1,
        pageSize: { width: paperWidth * 1000, height: 2970000 },
        margins: { marginType: 'none' }
      };

      console.log('[Print] Sending to printer:', printerName, '| paperWidth:', paperWidth, 'mm | copies:', copies || 1);

      win.webContents.print(printOptions, (success, errorType) => {
        cleanup();
        if (success) {
          // Give the spooler 1.5 s to flush the job before destroying the renderer.
          setTimeout(() => { try { win.destroy(); } catch (_) {} }, 1500);
          resolve({ success: true });
        } else {
          try { win.destroy(); } catch (_) {}
          console.error('[Print] Failed — errorType:', errorType, '| printer:', printerName);
          reject(new Error('Print failed: ' + errorType));
        }
      });
    });

    win.webContents.once('did-fail-load', (event, code, desc) => {
      clearTimeout(loadTimeout);
      win.destroy();
      cleanup();
      reject(new Error('Failed to load receipt: ' + desc));
    });
  });
}

/**
 * Print invoice receipt
 */
async function printInvoice(invoiceData) {
  try {
    const printerName = settingsService.getSetting('printer_name');
    const paperWidth = parseInt(settingsService.getSetting('printer_paper_width', '80'));
    const copies = parseInt(settingsService.getSetting('printer_copies', '1'));
    
    if (!printerName) {
      throw new Error('لم يتم تحديد الطابعة. يرجى اختيار الطابعة من الإعدادات.');
    }

    const salonInfo = settingsService.getSalonInfo();
    const lang = settingsService.getSetting('default_language', 'ar');
    const isArabic = lang === 'ar';

    const html = buildReceiptHtml(invoiceData, salonInfo, isArabic, paperWidth);
    await printHtml(html, printerName, paperWidth, copies);

    console.log('Invoice printed successfully');
    return { success: true };
  } catch (error) {
    console.error('Print error:', error);
    throw error;
  }
}

/**
 * Build receipt HTML string
 */
function buildReceiptHtml(invoice, salonInfo, isArabic, paperWidth) {
  const sizeKey = settingsService.getSetting('printer_font_size', 'md');
  const topPx   = parseInt(settingsService.getSetting('printer_top_padding', '0'), 10) || 0;
  const { fontSize, fontSizeSm, fontSizeHeader, lineHeight } = getFontSizes(paperWidth, sizeKey);

  const basePx   = parseInt(fontSize);
  const smPx     = parseInt(fontSizeSm);
  const hdrPx    = parseInt(fontSizeHeader);
  const widthPx = paperWidth === 58 ? 190 : 280;
  const currency = salonInfo.currencySymbol || '';

  // Format date/time
  const date    = new Date(invoice.created_at || Date.now());
  const dateStr = date.toLocaleDateString('ar-EG');
  const timeStr = date.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

  // Short invoice number
  const rawNum   = String(invoice.invoice_number || '');
  const shortNum = rawNum.includes('-') ? rawNum.split('-').pop() : rawNum;

  // Always RTL for Arabic receipts; fall back gracefully for LTR
  const dir = isArabic ? 'rtl' : 'ltr';

  let html = `<!DOCTYPE html>
<html dir="${dir}">
<head>
  <meta charset="utf-8">
  <style>
    @page { margin: 0 !important; padding: 0 !important; size: auto; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Tajawal', 'Cairo', 'Arial', sans-serif;
      font-size: ${basePx}px;
      font-weight: bold;
      line-height: ${lineHeight};
      color: #000;
      width: 100%;
      max-width: ${widthPx}px;
      margin: 0 auto !important;
      padding: 0 34px 0 4px !important;
      padding-top: ${topPx}px;
      direction: ${dir};
    }

    /* ── Solid separator ── */
    .sep { border-bottom: 1.5px solid #000; margin: 3px 0; }

    /* ── Flex meta rows (date/time, customer/barber) ── */
    .meta-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: ${smPx}px;
      font-weight: 700;
      padding: 0;
    }

    /* ── Full-grid items table ── */
    .items-table {
      width: 100%;
      max-width: 100%;
      border-collapse: collapse;
      border: 2px solid #000;
      margin: 3px 0;
      table-layout: fixed;
    }
    .items-table th,
    .items-table td {
      border: 1px solid #000;
      padding: 2px;
      font-size: ${basePx}px;
      font-weight: 700;
      vertical-align: middle;
      text-align: center;
      word-wrap: break-word;
      overflow-wrap: break-word;
    }
    .items-table thead tr { border-bottom: 2px solid #000; }
    .items-table .col-name  { text-align: right;  word-break: break-word; }
    .items-table .col-price { text-align: left;   white-space: nowrap; }

    /* ── Totals section ── */
    .totals-section {
      border-top: 1.5px solid #000;
      border-bottom: 1.5px solid #000;
      padding: 2px 0;
      margin: 2px 0;
    }
    .tot-row {
      display: flex;
      width: 100%;
      max-width: 100%;
      justify-content: space-between;
      align-items: baseline;
      padding: 1px 0;
      font-size: ${basePx}px;
      font-weight: 700;
    }
    .tot-val { white-space: nowrap; }

    /* ── Payment section — solid top & bottom ── */
    .payment-section {
      border-top: 1.5px solid #000;
      border-bottom: 1.5px solid #000;
      padding: 2px 0;
      margin: 2px 0;
      text-align: center;
      font-size: ${basePx}px;
      font-weight: 700;
    }
  </style>
</head>
<body>
`;

  // ══════════════════════════════════════════
  // HEADER — Logo (left) | Names (right), address & phone centered
  // ══════════════════════════════════════════
  const LOGO_SIZE_MAP = { none: 0, sm: 40, md: 60, lg: 80, xl: 110 };
  const logoSizeKey = settingsService.getSetting('printer_logo_size', 'md');
  const logoPx = LOGO_SIZE_MAP[logoSizeKey] ?? 60;

  const hasEn = salonInfo.nameEn && salonInfo.nameEn.trim() !== '' && salonInfo.nameEn !== 'null' && salonInfo.nameEn !== 'undefined';
  const logoHtml = (salonInfo.logo && logoPx > 0)
    ? `<td style="width:${logoPx}px; text-align:left; vertical-align:middle; border:none; padding:0; padding-right:5px;">
         <img src="${salonInfo.logo}" style="width:100%; max-width:${logoPx}px; height:auto; object-fit:contain;" />
       </td>`
    : '';

  html += `
  <table style="width:100%; border-collapse:collapse; border:none; margin:0 0 2px 0; padding:0; direction:rtl; table-layout:fixed;">
    <tr style="border:none;">
      <td style="text-align:right; vertical-align:middle; border:none; padding:0; padding-right:25px; word-wrap:break-word; overflow-wrap:break-word;">
        <div style="font-size:${hdrPx}px; font-weight:900; line-height:1.2; margin-bottom:0; text-align:right;">${salonInfo.nameAr || ''}</div>
        ${hasEn ? `<div style="font-size:${smPx}px; font-weight:bold; letter-spacing:0.5px; text-align:right;">${salonInfo.nameEn}</div>` : ''}
      </td>
      ${logoHtml}
    </tr>
  </table>`;

  html += `<div style="text-align:center; font-size:${smPx}px; font-weight:bold; line-height:1.2; direction:rtl; margin-bottom:2px;">
    ${salonInfo.address ? `<div>${salonInfo.address}</div>` : ''}
    ${salonInfo.phone   ? `<div>${isArabic ? 'الهاتف:' : 'Tel:'} ${salonInfo.phone}</div>` : ''}
  </div>`;

  html += '<div style="border-bottom:1.5px solid #000;margin:3px 0;"></div>';

  // ══════════════════════════════════════════
  // INVOICE META
  // ══════════════════════════════════════════
  html += `<div style="text-align:center;font-size:${Math.round(basePx * 1.1)}px;font-weight:700;">${isArabic ? 'فاتورة #' : 'Invoice #'} ${shortNum}</div>`;

  // Date ←→ Time
  html += `<div class="meta-row">
    <span>${isArabic ? 'التاريخ:' : 'Date:'} ${dateStr}</span>
    <span>${isArabic ? 'الوقت:' : 'Time:'} ${timeStr}</span>
  </div>`;

  // Customer ←→ Barber
  const mainEmployee = invoice.items && invoice.items.find(i => i.item_type === 'service' && i.employee_name);
  const customerPart = invoice.customer_name  ? `<span>${isArabic ? 'العميل:' : 'Customer:'} ${invoice.customer_name}</span>`           : '';
  const barberPart   = mainEmployee           ? `<span>${isArabic ? 'الحلاق:' : 'Barber:'}  ${mainEmployee.employee_name}</span>`        : '';
  if (customerPart || barberPart) {
    html += `<div class="meta-row">${customerPart}${barberPart}</div>`;
  }
  if (invoice.customer_phone) {
    html += `<div style="text-align:center;font-size:${smPx}px;">${isArabic ? 'هاتف:' : 'Phone:'} ${invoice.customer_phone}</div>`;
  }

  html += '<div class="sep"></div>';

  // ══════════════════════════════════════════
  // ITEMS TABLE — full grid with visible borders
  // ══════════════════════════════════════════
  html += `<table class="items-table">
    <thead>
      <tr>
        <th class="col-name">${isArabic ? 'الصنف' : 'Item'}</th>
        <th>${isArabic ? 'الكمية' : 'Qty'}</th>
        <th class="col-price">${isArabic ? `السعر (${currency})` : `Price (${currency})`}</th>
      </tr>
    </thead>
    <tbody>`;

  invoice.items.forEach(item => {
    const itemName = (isArabic ? item.item_name_ar : item.item_name_en)
                     || item.item_name_ar || item.item_name_en
                     || (isArabic ? 'صنف' : 'Item');
    const subtotal = (item.quantity * item.unit_price).toFixed(2);
    html += `<tr>
      <td class="col-name">${itemName}</td>
      <td>${item.quantity}</td>
      <td class="col-price">${subtotal}</td>
    </tr>`;
  });

  html += `</tbody></table>`;

  // ══════════════════════════════════════════
  // TOTALS — flex rows with solid outer border
  // ══════════════════════════════════════════
  html += `<div class="totals-section">`;

  if (invoice.discount_amount > 0) {
    html += `<div class="tot-row">
      <span>${isArabic ? 'الإجمالي الفرعي:' : 'Subtotal:'}</span>
      <span class="tot-val">${(invoice.subtotal || invoice.total).toFixed(2)} ${currency}</span>
    </div>`;
    const discountLabel = invoice.discount_type === 'percentage'
      ? `${isArabic ? 'خصم' : 'Discount'} (${invoice.discount_value}%)`
      : `${isArabic ? 'خصم' : 'Discount'}`;
    html += `<div class="tot-row">
      <span>${discountLabel}:</span>
      <span class="tot-val">-${invoice.discount_amount.toFixed(2)} ${currency}</span>
    </div>`;
  }

  html += `<div class="tot-row">
    <span>${isArabic ? `الإجمالي (${currency}):` : 'Total:'}</span>
    <span class="tot-val">${invoice.total.toFixed(2)}</span>
  </div>`;

  html += `<div class="tot-row">
    <span>${isArabic ? `المدفوع (${currency}):` : 'Paid:'}</span>
    <span class="tot-val">${invoice.paid.toFixed(2)}</span>
  </div>`;

  if (invoice.balance > 0) {
    html += `<div class="tot-row">
      <span>${isArabic ? 'المتبقي:' : 'Balance:'}</span>
      <span class="tot-val">${invoice.balance.toFixed(2)} ${currency}</span>
    </div>`;
  } else if (invoice.balance < 0) {
    html += `<div class="tot-row">
      <span>${isArabic ? 'الباقي (فكة):' : 'Change:'}</span>
      <span class="tot-val">${Math.abs(invoice.balance).toFixed(2)} ${currency}</span>
    </div>`;
  }

  html += `</div>`; // end .totals-section

  // ══════════════════════════════════════════
  // PAYMENT METHOD — solid top & bottom border
  // ══════════════════════════════════════════
  let paymentText = '';
  if      (invoice.payment_method === 'cash')          paymentText = isArabic ? 'نقدي'         : 'Cash';
  else if (invoice.payment_method === 'vodafone_cash') paymentText = isArabic ? 'فودافون كاش'  : 'Vodafone Cash';
  else                                                  paymentText = invoice.payment_method || '';

  html += `<div class="payment-section">${isArabic ? 'طريقة الدفع:' : 'Payment Method:'} ${paymentText}</div>`;

  if (invoice.notes) {
    html += `<div style="text-align:center;font-size:${smPx}px;margin-top:3px;">${invoice.notes}</div>`;
  }

  // ══════════════════════════════════════════
  // FOOTER
  // ══════════════════════════════════════════
  html += `<div style="text-align:center;font-size:${Math.round(basePx * 1.2)}px;font-weight:700;margin-top:3px;">${isArabic ? 'شكراً لزيارتكم!' : 'Thank You!'}</div>`;
  html += `<div style="text-align:center;font-size:${smPx}px;">${isArabic ? 'نسعد بخدمتكم دائماً' : 'We Look Forward to Serving You'}</div>`;

  html += `</body></html>`;
  return html;
}

/**
 * Test print
 */
async function testPrint() {
  try {
    const printerName = settingsService.getSetting('printer_name');
    const paperWidth  = parseInt(settingsService.getSetting('printer_paper_width', '80'));

    if (!printerName) {
      throw new Error('لم يتم تحديد الطابعة. يرجى اختيار الطابعة من الإعدادات.');
    }

    const salonInfo = settingsService.getSalonInfo();
    const sizeKey   = settingsService.getSetting('printer_font_size', 'md');
    const { fontSize, fontSizeSm, fontSizeHeader, lineHeight } = getFontSizes(paperWidth, sizeKey);
    const widthPx = paperWidth === 58 ? 190 : 280;

    const html = `<!DOCTYPE html>
<html dir="rtl">
<head>
  <meta charset="utf-8">
  <style>${baseStyleBlock(widthPx, fontSize, lineHeight)}</style>
</head>
<body>
${buildStandardHeader(salonInfo)}
<div style="text-align:center;font-size:${fontSizeHeader};font-weight:700;margin-top:4px;">اختبار الطابعة ✓</div>
<div style="text-align:center;font-size:${fontSizeSm};">الطابعة تعمل بشكل صحيح</div>
</body>
</html>`;

    await printHtml(html, printerName, paperWidth, 1);
    return { success: true };
  } catch (error) {
    console.error('Test print error:', error);
    throw error;
  }
}

/**
 * List available printers
 */
async function listPrinters() {
  try {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      const printers = await win.webContents.getPrintersAsync();
      return printers;
    }
    return [];
  } catch (error) {
    console.error('Error listing printers:', error);
    return [];
  }
}

function buildDailyReportHtml(reportData, salonInfo, isArabic, paperWidth) {
  const sizeKey = settingsService.getSetting('printer_font_size', 'md');
  const { fontSize, fontSizeHeader, cellPad, lineHeight } = getFontSizes(paperWidth, sizeKey);
  const widthPx = paperWidth === 58 ? 190 : 280;
  const today = new Date().toLocaleDateString('ar-EG');

  let html = `<!DOCTYPE html>
<html dir="rtl">
<head>
  <meta charset="utf-8">
  <style>
    ${baseStyleBlock(widthPx, fontSize, lineHeight)}
    .row { display:flex; justify-content:space-between; padding:2px 0; }
  </style>
</head>
<body>
${buildStandardHeader(salonInfo)}
<div style="text-align:center;font-size:${fontSizeHeader};font-weight:700;">${isArabic ? 'تقرير اليوم' : 'Daily Report'}</div>
<div style="text-align:center;">${today}</div>
<div class="sep"></div>
`;

  // Sales summary
  html += `<div class="bold" style="margin-bottom:4px;">${isArabic ? 'ملخص المبيعات' : 'Sales Summary'}</div>`;
  html += `<table><tbody>
    <tr><td>${isArabic ? 'إجمالي الفواتير' : 'Total Invoices'}:</td><td style="text-align:left">${reportData.totalInvoices || 0}</td></tr>
    <tr><td>${isArabic ? 'إجمالي الإيرادات' : 'Total Revenue'}:</td><td style="text-align:left">${(reportData.totalRevenue || 0).toFixed(2)} ${salonInfo.currencySymbol}</td></tr>
    <tr><td>${isArabic ? 'نقدي' : 'Cash'}:</td><td style="text-align:left">${(reportData.cashTotal || 0).toFixed(2)} ${salonInfo.currencySymbol}</td></tr>
    <tr><td>${isArabic ? 'فودافون كاش' : 'Vodafone Cash'}:</td><td style="text-align:left">${(reportData.vodafoneTotal || 0).toFixed(2)} ${salonInfo.currencySymbol}</td></tr>
    ${reportData.pendingBalance > 0 ? `<tr><td>${isArabic ? 'آجل متبقي' : 'Pending Balance'}:</td><td style="text-align:left">${(reportData.pendingBalance || 0).toFixed(2)} ${salonInfo.currencySymbol}</td></tr>` : ''}
  </tbody></table>`;
  html += '<div class="sep"></div>';

  // Top services
  if (reportData.topServices && reportData.topServices.length > 0) {
    html += `<div class="bold" style="margin-bottom:4px;">${isArabic ? 'أبرز الخدمات' : 'Top Services'}</div>`;
    html += `<table><thead><tr><th>${isArabic ? 'الخدمة' : 'Service'}</th><th>${isArabic ? 'المرات' : 'Count'}</th></tr></thead><tbody>`;
    reportData.topServices.slice(0, 5).forEach(s => {
      html += `<tr><td>${s.name}</td><td style="text-align:center">×${s.count}</td></tr>`;
    });
    html += '</tbody></table>';
    html += '<div class="sep"></div>';
  }

  // Footer
  html += `<div style="text-align:center;font-weight:700;margin-top:4px;">${isArabic ? 'نهاية التقرير' : 'End of Report'}</div>`;
  html += '</body></html>';

  return html;
}

/**
 * Print daily report to thermal printer
 */
async function printDailyReport(reportData) {
  try {
    const printerName = settingsService.getSetting('printer_name');
    const paperWidth = parseInt(settingsService.getSetting('printer_paper_width', '80'));

    if (!printerName) {
      throw new Error('Printer not configured. Please set printer in settings.');
    }

    const salonInfo = settingsService.getSalonInfo();
    const lang = settingsService.getSetting('default_language', 'ar');
    const isArabic = lang === 'ar';
    
    let html = buildDailyReportHtml(reportData, salonInfo, isArabic, paperWidth);

    await printHtml(html, printerName, paperWidth, 1);
    return { success: true };
  } catch (error) {
    console.error('Daily report print error:', error);
    throw error;
  }
}

/**
 * Build Customer Record HTML (thermal paper)
 */
function buildCustomerRecordHtml(customer, invoices, salonInfo, paperWidth) {
  const sizeKey = settingsService.getSetting('printer_font_size', 'md');
  const { fontSize, fontSizeSm, lineHeight } = getFontSizes(paperWidth, sizeKey);
  const widthPx = paperWidth === 58 ? 190 : 280;
  const dateStr = new Date().toLocaleDateString('ar-EG');
  const currency = salonInfo.currencySymbol || 'جنيه';

  const invoiceRows = (invoices || []).map(inv => {
    const invDate = new Date(inv.created_at || Date.now()).toLocaleDateString('ar-EG');
    return `<tr>
      <td>${inv.invoice_number || ''}</td>
      <td>${invDate}</td>
      <td>${(inv.total || 0).toFixed(2)}</td>
      <td>${(inv.paid || 0).toFixed(2)}</td>
      <td>${(inv.balance || 0) > 0 ? (inv.balance).toFixed(2) : '0.00'}</td>
    </tr>`;
  }).join('');

  return `<!DOCTYPE html>
<html dir="rtl">
<head>
  <meta charset="utf-8">
  <style>
    ${baseStyleBlock(widthPx, fontSize, lineHeight)}
    .info-row { display:flex; justify-content:space-between; margin:0; padding:1px 0; font-size:${fontSizeSm}; }
  </style>
</head>
<body>
${buildStandardHeader(salonInfo)}
<div style="text-align:center;font-weight:700;">بطاقة العميل</div>
<div class="sep"></div>
<div class="info-row"><span>الاسم:</span><span class="bold">${customer.name || ''}</span></div>
${customer.phone   ? `<div class="info-row"><span>الهاتف:</span><span>${customer.phone}</span></div>` : ''}
${customer.address ? `<div class="info-row"><span>العنوان:</span><span>${customer.address}</span></div>` : ''}
<div class="info-row"><span>عدد الزيارات:</span><span>${customer.total_visits || (invoices || []).length}</span></div>
<div class="info-row"><span>إجمالي الإنفاق:</span><span>${(customer.total_spent || 0).toFixed(2)} ${currency}</span></div>
<div class="info-row"><span>تاريخ الطباعة:</span><span>${dateStr}</span></div>
${(invoices || []).length > 0 ? `
<div class="sep"></div>
<div class="bold">سجل الفواتير</div>
</table>` : ''}
<div class="sep"></div>
</body></html>`;
}

/**
 * Build All Customers List HTML (thermal paper)
 */
function buildCustomersListHtml(customers, salonInfo, paperWidth) {
  const sizeKey = settingsService.getSetting('printer_font_size', 'md');
  const { fontSize, fontSizeSm, lineHeight } = getFontSizes(paperWidth, sizeKey);
  const widthPx = paperWidth === 58 ? 190 : 280;
  const dateStr = new Date().toLocaleDateString('ar-EG');

  const rows = (customers || []).map(c => `<tr>
    <td>${c.name || ''}</td>
    <td>${c.phone || '-'}</td>
    <td style="text-align:center">${c.invoice_count || 0}</td>
    <td style="text-align:center">${(c.total_spent || 0).toFixed(0)}</td>
  </tr>`).join('');

  return `<!DOCTYPE html>
<html dir="rtl">
<head>
  <meta charset="utf-8">
  <style>${baseStyleBlock(widthPx, fontSizeSm, lineHeight)}</style>
</head>
<body>
${buildStandardHeader(salonInfo)}
<div style="text-align:center;font-weight:700;font-size:${fontSize};">قائمة العملاء (${(customers || []).length})</div>
<div style="text-align:center;font-size:${fontSizeSm};">${dateStr}</div>
<div class="sep"></div>
<table>
  <thead><tr><th>الاسم</th><th>الهاتف</th><th>زيارات</th><th>إنفاق</th></tr></thead>
  <tbody>${rows}</tbody>
</table>
<div class="sep"></div>
</body></html>`;
}

/**
 * Build Period Report HTML (thermal paper)
 */
function buildReportPrintHtml(data, salonInfo, paperWidth) {
  const sizeKey = settingsService.getSetting('printer_font_size', 'md');
  const { fontSize, fontSizeSm, lineHeight } = getFontSizes(paperWidth, sizeKey);
  const widthPx = paperWidth === 58 ? 190 : 280;
  const currency = salonInfo.currencySymbol || 'جنيه';

  const serviceRows = (data.serviceDetails || []).slice(0, 10).map(s =>
    `<tr><td>${s.item_name_ar}</td><td style="text-align:center">${s.times_sold}</td><td style="text-align:center">${(s.total_revenue || 0).toFixed(0)}</td></tr>`
  ).join('');

  return `<!DOCTYPE html>
<html dir="rtl">
<head>
  <meta charset="utf-8">
  <style>
    ${baseStyleBlock(widthPx, fontSize, lineHeight)}
    .row { display:flex; justify-content:space-between; padding:3px 0; font-size:${fontSize}; }
  </style>
</head>
<body>
${buildStandardHeader(salonInfo)}
<div style="text-align:center;font-weight:700;">تقرير الإيرادات</div>
${data.dateRange ? `<div style="text-align:center;font-size:${fontSizeSm};">${data.dateRange}</div>` : ''}
<div class="sep"></div>
<div class="row"><span>إجمالي الإيرادات:</span><span class="bold">${(data.stats?.totalRevenue || 0).toFixed(2)} ${currency}</span></div>
<div class="row"><span>عدد الفواتير:</span><span>${data.stats?.totalInvoices || 0}</span></div>
<div class="row"><span>مدفوع:</span><span>${(data.stats?.totalPaid || 0).toFixed(2)} ${currency}</span></div>
<div class="row"><span>متبقي:</span><span>${Math.max(0, data.stats?.totalBalance || 0).toFixed(2)} ${currency}</span></div>
<div class="sep"></div>
<div class="row"><span>حلاقة:</span><span>${(data.stats?.servicesRevenue || 0).toFixed(2)} ${currency}</span></div>
<div class="row"><span>مشروبات:</span><span>${(data.stats?.drinksRevenue || 0).toFixed(2)} ${currency}</span></div>
<div class="row"><span>مستحضرات:</span><span>${(data.stats?.productsRevenue || 0).toFixed(2)} ${currency}</span></div>
${serviceRows ? `
<div class="sep"></div>
<div class="bold">أعلى الخدمات</div>
<table>
  <thead><tr><th>الخدمة</th><th>مرات</th><th>إيراد</th></tr></thead>
  <tbody>${serviceRows}</tbody>
</table>` : ''}
<div class="sep"></div>
</body></html>`;
}

/**
 * Print a customer record (info + invoices)
 */
async function printCustomerRecord(customer, invoices) {
  try {
    const printerName = settingsService.getSetting('printer_name');
    const paperWidth = parseInt(settingsService.getSetting('printer_paper_width', '80'));
    const copies = parseInt(settingsService.getSetting('printer_copies', '1'));
    if (!printerName) throw new Error('لم يتم تحديد الطابعة. يرجى اختيار الطابعة من الإعدادات.');
    const salonInfo = settingsService.getSalonInfo();
    const html = buildCustomerRecordHtml(customer, invoices, salonInfo, paperWidth);
    await printHtml(html, printerName, paperWidth, copies);
    return { success: true };
  } catch (error) {
    console.error('Print customer record error:', error);
    throw error;
  }
}

/**
 * Print all customers list
 */
async function printCustomersList(customers) {
  try {
    const printerName = settingsService.getSetting('printer_name');
    const paperWidth = parseInt(settingsService.getSetting('printer_paper_width', '80'));
    const copies = parseInt(settingsService.getSetting('printer_copies', '1'));
    if (!printerName) throw new Error('لم يتم تحديد الطابعة. يرجى اختيار الطابعة من الإعدادات.');
    const salonInfo = settingsService.getSalonInfo();
    const html = buildCustomersListHtml(customers, salonInfo, paperWidth);
    await printHtml(html, printerName, paperWidth, copies);
    return { success: true };
  } catch (error) {
    console.error('Print customers list error:', error);
    throw error;
  }
}

/**
 * Print period report
 */
async function printReport(data) {
  try {
    const printerName = settingsService.getSetting('printer_name');
    const paperWidth = parseInt(settingsService.getSetting('printer_paper_width', '80'));
    const copies = parseInt(settingsService.getSetting('printer_copies', '1'));
    if (!printerName) throw new Error('لم يتم تحديد الطابعة. يرجى اختيار الطابعة من الإعدادات.');
    const salonInfo = settingsService.getSalonInfo();
    const html = buildReportPrintHtml(data, salonInfo, paperWidth);
    await printHtml(html, printerName, paperWidth, copies);
    return { success: true };
  } catch (error) {
    console.error('Print report error:', error);
    throw error;
  }
}

function buildQueueTicketHtml(ticketData) {
  const paperWidth = parseInt(settingsService.getSetting('printer_paper_width', '80'));
  const salonInfo = settingsService.getSalonInfo();
  const isArabic = ticketData.language !== 'en';

  const sizeKey = settingsService.getSetting('printer_font_size', 'md');
  const { fontSize, fontSizeSm, lineHeight } = getFontSizes(paperWidth, sizeKey);
  const widthPx = paperWidth === 58 ? 190 : 280;
  const basePx = parseInt(fontSize);
  const fontSizeTotal = Math.round(basePx * 2.2) + 'px';

  const dateStr = ticketData.date || new Date().toLocaleDateString('ar-EG');
  const timeStr = ticketData.time || new Date().toLocaleTimeString('ar-EG', { hour12: true, hour: '2-digit', minute: '2-digit' });

  let waitText = '';
  if (ticketData.estimated_wait_time > 0) {
    const waitHours = Math.floor(ticketData.estimated_wait_time / 60);
    const waitMins  = ticketData.estimated_wait_time % 60;
    if (waitHours > 0) waitText += isArabic ? `${waitHours} ساعة ` : `${waitHours}h `;
    if (waitMins  > 0) waitText += isArabic ? `و ${waitMins} دقيقة` : `${waitMins}m`;
  }

  return `<!DOCTYPE html>
<html dir="rtl">
<head>
  <meta charset="utf-8">
  <style>
    ${baseStyleBlock(widthPx, fontSize, lineHeight)}
    .info-row { display:flex; justify-content:space-between; padding:1px 0; font-size:${fontSize}; }
    .ticket-number {
      font-size: ${fontSizeTotal};
      font-weight: 900;
      margin: 10px auto;
      padding: 10px;
      border: 2px solid #000;
      display: inline-block;
      min-width: 60px;
      text-align: center;
    }
  </style>
</head>
<body>
${buildStandardHeader(salonInfo)}
<div style="text-align:center;font-weight:700;">${isArabic ? 'بطاقة حجز' : 'Queue Ticket'}</div>
<div style="text-align:center;"><div class="ticket-number">${ticketData.queue_number}</div></div>
<div class="sep"></div>
${ticketData.customer_name  ? `<div class="info-row"><span>${isArabic ? 'العميل:' : 'Customer:'}</span><span>${ticketData.customer_name}</span></div>` : ''}
${ticketData.employee_name  ? `<div class="info-row"><span>${isArabic ? 'الحلاق:' : 'Barber:'}</span><span>${ticketData.employee_name}</span></div>` : ''}
${ticketData.notes          ? `<div class="info-row"><span>${isArabic ? 'ملاحظات:' : 'Notes:'}</span><span style="font-weight:900;">${ticketData.notes}</span></div>` : ''}
<div class="sep"></div>
<div class="info-row"><span>${isArabic ? 'وقت السحب:' : 'Time:'}</span><span>${timeStr}</span></div>
<div class="info-row"><span>${isArabic ? 'التاريخ:' : 'Date:'}</span><span>${dateStr}</span></div>
<div class="info-row"><span>${isArabic ? 'أشخاص قبلك:' : 'Ahead:'}</span><span>${ticketData.waiting_ahead}</span></div>
${ticketData.expected_chair_time ? `<div class="info-row"><span>${isArabic ? 'الوقت المتوقع للكرسي:' : 'Expected Chair Time:'}</span><span style="font-weight:900;">${ticketData.expected_chair_time}</span></div>` : ''}
${ticketData.waiting_ahead === 0
  ? `<div style="text-align:center;font-size:${fontSizeSm};margin:8px 0;padding:6px;border:2px solid #000;font-weight:900;">${isArabic ? '✓ توجه مباشرة للكرسي' : '✓ Go directly to chair'}${ticketData.direct_chair ? `<br>${ticketData.direct_chair}` : ''}</div>`
  : waitText ? `<div class="info-row"><span>${isArabic ? 'مدة الانتظار:' : 'Wait Duration:'}</span><span>${waitText}</span></div>` : ''
}
<div class="sep"></div>
<div style="text-align:center;font-size:${fontSizeSm};margin-top:4px;">${isArabic ? 'شكراً لانتظاركم' : 'Thank you for waiting'}</div>
</body>
</html>`;
}

async function printQueueTicket(ticketData) {
  try {
    const printerName = settingsService.getSetting('printer_name');
    const paperWidth = parseInt(settingsService.getSetting('printer_paper_width', '80'));
    const copies = 1;

    if (!printerName) {
      throw new Error('Printer not configured');
    }

    const html = buildQueueTicketHtml(ticketData);
    await printHtml(html, printerName, paperWidth, copies);
    return true;
  } catch (error) {
    console.error('Print queue ticket error:', error);
    throw error;
  }
}

async function getQueueTicketHtml(ticketData) {
  return buildQueueTicketHtml(ticketData);
}

/**
 * Build Wholesale Receipt HTML
 */
function buildWholesaleReceiptHtml(invoice, salonInfo, paperWidth) {
  const sizeKey = settingsService.getSetting('printer_font_size', 'md');
  const topPx   = parseInt(settingsService.getSetting('printer_top_padding', '0'), 10) || 0;
  const { fontSize, fontSizeSm, fontSizeHeader, lineHeight } = getFontSizes(paperWidth, sizeKey);

  const basePx  = parseInt(fontSize);
  const smPx    = parseInt(fontSizeSm);
  const hdrPx   = parseInt(fontSizeHeader);
  const widthPx = paperWidth === 58 ? 190 : 280;
  const currency = salonInfo.currencySymbol || '';

  const date    = new Date(invoice.created_at || Date.now());
  const dateStr = date.toLocaleDateString('ar-EG');
  const timeStr = date.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

  const rawNum   = String(invoice.invoice_number || '');
  const shortNum = rawNum.includes('-') ? rawNum.split('-').pop() : rawNum;

  let html = `<!DOCTYPE html>
<html dir="rtl">
<head>
  <meta charset="utf-8">
  <style>
    @page { margin: 0 !important; padding: 0 !important; size: auto; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Tajawal', 'Cairo', 'Arial', sans-serif;
      font-size: ${basePx}px;
      font-weight: bold;
      line-height: ${lineHeight};
      color: #000;
      width: 100%;
      max-width: ${widthPx}px;
      margin: 0 auto !important;
      padding: 0 34px 0 4px !important;
      padding-top: ${topPx}px;
      direction: rtl;
    }
    .sep { border-bottom: 1.5px solid #000; margin: 3px 0; }
    .meta-row { display: flex; justify-content: space-between; align-items: baseline; font-size: ${smPx}px; font-weight: 700; padding: 0; }
    .items-table { width: 100%; max-width: 100%; border-collapse: collapse; border: 2px solid #000; margin: 3px 0; table-layout: fixed; }
    .items-table th, .items-table td { border: 1px solid #000; padding: 2px; font-size: ${basePx - 1}px; font-weight: 700; vertical-align: middle; text-align: center; word-wrap: break-word; overflow-wrap: break-word; }
    .items-table thead tr { border-bottom: 2px solid #000; }
    .col-name { text-align: right; word-break: break-word; }
    .totals-section { border-top: 1.5px solid #000; border-bottom: 1.5px solid #000; padding: 2px 0; margin: 2px 0; }
    .tot-row { display: flex; width: 100%; justify-content: space-between; align-items: baseline; padding: 1px 0; font-size: ${basePx}px; font-weight: 700; }
    .tot-val { white-space: nowrap; }
    .payment-section { border-top: 1.5px solid #000; border-bottom: 1.5px solid #000; padding: 2px 0; margin: 2px 0; text-align: center; font-size: ${basePx}px; font-weight: 700; }
  </style>
</head>
<body>
`;

  // ── Header ──
  const LOGO_SIZE_MAP = { none: 0, sm: 40, md: 60, lg: 80, xl: 110 };
  const logoSizeKey = settingsService.getSetting('printer_logo_size', 'md');
  const logoPx = LOGO_SIZE_MAP[logoSizeKey] ?? 60;
  const hasEn = salonInfo.nameEn && salonInfo.nameEn.trim() !== '' && salonInfo.nameEn !== 'null' && salonInfo.nameEn !== 'undefined';
  const logoHtml = (salonInfo.logo && logoPx > 0)
    ? `<td style="width:${logoPx}px; text-align:left; vertical-align:middle; border:none; padding:0; padding-right:5px;"><img src="${salonInfo.logo}" style="width:100%; max-width:${logoPx}px; height:auto; object-fit:contain;" /></td>`
    : '';

  html += `
  <table style="width:100%; border-collapse:collapse; border:none; margin:0 0 2px 0; direction:rtl; table-layout:fixed;">
    <tr style="border:none;">
      <td style="text-align:right; vertical-align:middle; border:none; padding:0; padding-right:25px; word-wrap:break-word; overflow-wrap:break-word;">
        <div style="font-size:${hdrPx}px; font-weight:900; line-height:1.2;">${salonInfo.nameAr || ''}</div>
        ${hasEn ? `<div style="font-size:${smPx}px; font-weight:bold;">${salonInfo.nameEn}</div>` : ''}
      </td>
      ${logoHtml}
    </tr>
  </table>
  <div style="text-align:center; font-size:${smPx}px; font-weight:bold; direction:rtl; margin-bottom:2px;">
    ${salonInfo.address ? `<div>${salonInfo.address}</div>` : ''}
    ${salonInfo.phone   ? `<div>الهاتف: ${salonInfo.phone}</div>` : ''}
  </div>
  <div style="border-bottom:1.5px solid #000; margin:3px 0;"></div>`;

  // ── عنوان الفاتورة ──
  html += `<div style="text-align:center; font-size:${Math.round(basePx * 1.15)}px; font-weight:900; margin:2px 0;">فاتورة بيع جملة</div>`;
  html += `<div style="text-align:center; font-size:${Math.round(basePx * 1.05)}px; font-weight:700;">رقم الفاتورة: ${rawNum}</div>`;

  html += `<div class="meta-row"><span>التاريخ: ${dateStr}</span><span>الوقت: ${timeStr}</span></div>`;

  if (invoice.client_name) {
    html += `<div class="meta-row"><span>العميل: ${invoice.client_name}</span>${invoice.client_phone ? `<span>هاتف: ${invoice.client_phone}</span>` : ''}</div>`;
  }
  if (invoice.salon_name) {
    html += `<div style="font-size:${smPx}px; font-weight:700;">الصالون: ${invoice.salon_name}</div>`;
  }

  html += '<div class="sep"></div>';

  // ── جدول البنود ──
  html += `<table class="items-table">
    <thead>
      <tr>
        <th class="col-name" style="width:35%;">المنتج</th>
        <th style="width:12%;">الكمية</th>
        <th style="width:18%;">سعر الشراء</th>
        <th style="width:12%;">ربح%</th>
        <th style="width:23%;">السعر</th>
      </tr>
    </thead>
    <tbody>`;

  invoice.items.forEach(item => {
    const unitPrice  = (item.unit_price || 0).toFixed(2);
    const totalLine  = (item.subtotal || item.unit_price * item.quantity || 0).toFixed(2);
    html += `<tr>
      <td class="col-name">${item.product_name_ar || ''}</td>
      <td>${item.quantity}</td>
      <td>${(item.cost_price || 0).toFixed(2)}</td>
      <td>${item.profit_percent}%</td>
      <td>${totalLine}</td>
    </tr>`;
  });

  html += `</tbody></table>`;

  // ── الإجماليات ──
  html += `<div class="totals-section">
    <div class="tot-row"><span>الإجمالي (${currency}):</span><span class="tot-val">${(invoice.total || 0).toFixed(2)}</span></div>
    <div class="tot-row"><span>المدفوع (${currency}):</span><span class="tot-val">${(invoice.paid || 0).toFixed(2)}</span></div>`;
  if ((invoice.balance || 0) > 0) {
    html += `<div class="tot-row"><span>المتبقي:</span><span class="tot-val">${invoice.balance.toFixed(2)} ${currency}</span></div>`;
  } else if ((invoice.balance || 0) < 0) {
    html += `<div class="tot-row"><span>الباقي (فكة):</span><span class="tot-val">${Math.abs(invoice.balance).toFixed(2)} ${currency}</span></div>`;
  }
  html += `</div>`;

  // ── طريقة الدفع ──
  let paymentText = '';
  if (invoice.payment_method === 'cash') paymentText = 'نقدي';
  else if (invoice.payment_method === 'vodafone_cash') paymentText = 'فودافون كاش';
  else paymentText = invoice.payment_method || '';
  html += `<div class="payment-section">طريقة الدفع: ${paymentText}</div>`;

  if (invoice.notes) {
    html += `<div style="text-align:center; font-size:${smPx}px; margin-top:3px;">${invoice.notes}</div>`;
  }

  html += `<div style="text-align:center; font-size:${Math.round(basePx * 1.2)}px; font-weight:700; margin-top:3px;">شكراً لتعاملكم معنا!</div>`;
  html += `</body></html>`;
  return html;
}

/**
 * Print wholesale invoice
 */
async function printWholesaleInvoice(invoice) {
  const printerName = settingsService.getSetting('printer_name');
  const paperWidth  = parseInt(settingsService.getSetting('printer_paper_width', '80'));
  const copies      = parseInt(settingsService.getSetting('printer_copies', '1'));

  if (!printerName) throw new Error('لم يتم تحديد الطابعة. يرجى اختيار الطابعة من الإعدادات.');

  const salonInfo = settingsService.getSalonInfo();
  const html = buildWholesaleReceiptHtml(invoice, salonInfo, paperWidth);
  await printHtml(html, printerName, paperWidth, copies);
  return { success: true };
}

module.exports = {
  printInvoice,
  printDailyReport,
  testPrint,
  listPrinters,
  printCustomerRecord,
  printCustomersList,
  printReport,
  printQueueTicket,
  getQueueTicketHtml,
  buildReceiptHtml,
  buildCustomerRecordHtml,
  buildCustomersListHtml,
  buildReportPrintHtml,
  buildDailyReportHtml,
  buildWholesaleReceiptHtml,
  printWholesaleInvoice
};
