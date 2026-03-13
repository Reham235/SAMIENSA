import React from 'react';
import { Modal, Button } from 'antd';
import { PrinterOutlined, CloseOutlined } from '@ant-design/icons';

/**
 * مكوّن معاينة الطباعة
 * يعرض HTML الإيصال في إطار قبل الطباعة الفعلية
 */
const PrintPreviewModal = ({ html, onPrint, onClose, printing = false }) => {
  return (
    <Modal
      open={!!html}
      onCancel={onClose}
      footer={null}
      width={420}
      title={
        <span style={{ fontSize: 16, fontWeight: 700 }}>
          🖨️ معاينة الطباعة
        </span>
      }
      centered
      destroyOnClose
      styles={{ body: { padding: '12px 16px' } }}
    >
      {/* منطقة العرض */}
      <div
        style={{
          background: '#d1d5db',
          borderRadius: 8,
          overflow: 'auto',
          maxHeight: '62vh',
          display: 'flex',
          justifyContent: 'center',
          padding: '16px 0',
          border: '1px solid #9ca3af',
        }}
      >
        <iframe
          srcDoc={html}
          style={{
            border: 'none',
            width: 320,
            minHeight: 300,
            background: '#fff',
            boxShadow: '0 4px 20px rgba(0,0,0,0.35)',
          }}
          title="معاينة الطباعة"
          onLoad={(e) => {
            try {
              const doc = e.target.contentDocument;
              if (doc?.body) {
                e.target.style.height = doc.body.scrollHeight + 40 + 'px';
              }
            } catch (_) {}
          }}
        />
      </div>

      {/* الأزرار */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          gap: 12,
          marginTop: 16,
        }}
      >
        <Button
          type="primary"
          icon={<PrinterOutlined />}
          onClick={onPrint}
          loading={printing}
          style={{
            height: 44,
            fontSize: 15,
            fontWeight: 700,
            minWidth: 140,
            background: '#d97706',
            borderColor: '#d97706',
          }}
        >
          طباعة الآن
        </Button>
        <Button
          icon={<CloseOutlined />}
          onClick={onClose}
          style={{ height: 44, fontSize: 14 }}
        >
          إغلاق
        </Button>
      </div>
    </Modal>
  );
};

export default PrintPreviewModal;
