import { useState, useCallback } from 'react';
import { message } from 'antd';

/**
 * Hook لإدارة معاينة الطباعة
 *
 * الاستخدام:
 *   const { previewHtml, previewLoading, printing, showPreview, confirmPrint, closePreview } = usePrintPreview();
 *
 *   // لفتح المعاينة:
 *   await showPreview('invoice', { invoiceId: 5 });
 *
 *   // قم بإضافة <PrintPreviewModal> في JSX:
 *   <PrintPreviewModal html={previewHtml} onPrint={confirmPrint} onClose={closePreview} printing={printing} />
 *
 * الأنواع المدعومة: 'invoice' | 'queueTicket' | 'dailyReport' |
 *                  'customerRecord' | 'customersList' | 'report'
 */
export function usePrintPreview() {
  const [previewHtml, setPreviewHtml]     = useState(null);
  const [pendingPrint, setPendingPrint]   = useState(null); // { type, data }
  const [previewLoading, setPreviewLoading] = useState(false);
  const [printing, setPrinting]           = useState(false);

  /** فتح نافذة المعاينة */
  const showPreview = useCallback(async (type, data) => {
    try {
      setPreviewLoading(true);
      const result = await window.electronAPI.printer.getPreviewHtml(type, data);
      if (!result.success) throw new Error(result.error || 'فشل تحميل المعاينة');
      setPreviewHtml(result.html);
      setPendingPrint({ type, data });
    } catch (err) {
      message.error(err.message || 'فشل تحميل المعاينة');
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  /** تأكيد الطباعة من داخل المعاينة */
  const confirmPrint = useCallback(async () => {
    if (!pendingPrint) return;
    const { type, data } = pendingPrint;
    try {
      setPrinting(true);
      switch (type) {
        case 'invoice':
          await window.electronAPI.printer.print(data);
          break;
        case 'queueTicket':
          await window.electronAPI.invoke('printer:printQueueTicket', data);
          break;
        case 'dailyReport':
          await window.electronAPI.printer.printDaily(data);
          break;
        case 'customerRecord':
          await window.electronAPI.printer.printCustomerRecord(data.customerId);
          break;
        case 'customersList':
          await window.electronAPI.printer.printCustomersList();
          break;
        case 'report':
          await window.electronAPI.printer.printReport(data);
          break;
        case 'wholesaleInvoice':
          await window.electronAPI.wholesale.printInvoice(data);
          break;
        default:
          throw new Error('نوع طباعة غير معروف');
      }
      message.success('✓ تم إرسال الطباعة');
      setPreviewHtml(null);
      setPendingPrint(null);
    } catch (err) {
      message.error(err.message || 'فشل الطباعة');
    } finally {
      setPrinting(false);
    }
  }, [pendingPrint]);

  /** إغلاق المعاينة بدون طباعة */
  const closePreview = useCallback(() => {
    setPreviewHtml(null);
    setPendingPrint(null);
  }, []);

  return {
    previewHtml,
    previewLoading,
    printing,
    showPreview,
    confirmPrint,
    closePreview,
  };
}
