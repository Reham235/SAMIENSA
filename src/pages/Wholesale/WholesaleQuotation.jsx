import React, { useState, useCallback } from 'react';
import {
  Card, Button, Input, InputNumber, Select, Table,
  AutoComplete, Space, Typography, Divider, Tag, Row, Col, Modal
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, PrinterOutlined,
  FileTextOutlined, SearchOutlined, ReloadOutlined,
  FileAddOutlined, ShopOutlined
} from '@ant-design/icons';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { useInvoiceDraft } from '../../context/InvoiceDraftContext';
import PrintPreviewModal from '../../components/PrintPreviewModal';

const { Title, Text } = Typography;
const { TextArea } = Input;

const PROFIT_OPTIONS = [0, 5, 10, 15, 20, 25, 30];

export default function WholesaleQuotation() {
  const navigate = useNavigate();
  const { setDraft } = useInvoiceDraft();

  // ── Product search ──
  const [productSearch, setProductSearch] = useState('');
  const [productOptions, setProductOptions] = useState([]);

  // ── Rows ──
  const [items, setItems] = useState([]);

  // ── Header info ──
  const [clientName, setClientName] = useState('');
  const [quotationTitle, setQuotationTitle] = useState('كشف أسعار');
  const [notes, setNotes] = useState('');

  // ── Global profit ──
  const [globalProfit, setGlobalProfit] = useState(10);

  // ── Preview ──
  const [previewHtml, setPreviewHtml] = useState(null);

  // ══════════════════════════════════════════
  // Product search — searches ALL active products regardless of stock
  // ══════════════════════════════════════════
  const searchProducts = useCallback(async (text) => {
    if (!text || text.length < 1) { setProductOptions([]); return; }
    try {
      const res = await window.electronAPI.db.query(
        `SELECT id, name_ar, name_en, price, cost, stock FROM products
         WHERE is_active = 1 AND (name_ar LIKE ? OR name_en LIKE ? OR barcode = ?)
         ORDER BY name_ar ASC LIMIT 30`,
        [`%${text}%`, `%${text}%`, text]
      );
      setProductOptions((res.data || []).map(p => ({
        value: String(p.id),
        label: `${p.name_ar}${p.name_en ? ' / ' + p.name_en : ''} (مخزون: ${p.stock})`,
        product: p
      })));
    } catch { setProductOptions([]); }
  }, []);

  const onSelectProduct = (value, option) => {
    const p = option.product;
    setProductSearch('');
    setProductOptions([]);
    addItem(p);
  };

  // ══════════════════════════════════════════
  // Items management
  // ══════════════════════════════════════════
  const calcUnitPrice = (cost, profitPct) =>
    Math.round(cost * (1 + profitPct / 100) * 100) / 100;

  const addItem = (product) => {
    setItems(prev => {
      const existing = prev.find(i => i.product_id === product.id);
      if (existing) {
        return prev.map(i =>
          i.product_id === product.id
            ? { ...i, quantity: i.quantity + 1, subtotal: i.unit_price * (i.quantity + 1) }
            : i
        );
      }
      const up = calcUnitPrice(product.cost || 0, globalProfit);
      return [...prev, {
        key:             String(product.id) + Date.now(),
        product_id:      product.id,
        product_name_ar: product.name_ar,
        product_name_en: product.name_en || '',
        cost_price:      product.cost || 0,
        profit_percent:  globalProfit,
        unit_price:      up,
        quantity:        1,
        subtotal:        up,
        stock:           product.stock
      }];
    });
  };

  const updateItem = (key, field, value) => {
    setItems(prev => prev.map(item => {
      if (item.key !== key) return item;
      const updated = { ...item, [field]: value };
      if (field === 'profit_percent') {
        updated.unit_price = calcUnitPrice(updated.cost_price, updated.profit_percent);
      }
      if (field === 'unit_price') {
        updated.profit_percent = null; // manual override
      }
      updated.subtotal = Math.round((updated.unit_price || 0) * (updated.quantity || 1) * 100) / 100;
      return updated;
    }));
  };

  const removeItem = (key) => setItems(prev => prev.filter(i => i.key !== key));

  const resetAll = () => {
    setItems([]);
    setClientName('');
    setNotes('');
    setQuotationTitle('كشف أسعار');
    setGlobalProfit(10);
  };

  // ══════════════════════════════════════════
  // Totals
  // ══════════════════════════════════════════
  const total = Math.round(items.reduce((s, i) => s + i.subtotal, 0) * 100) / 100;

  // ══════════════════════════════════════════
  // Print
  // ══════════════════════════════════════════
  const handlePrint = () => {
    if (items.length === 0) { toast.error('أضف منتجاً واحداً على الأقل'); return; }

    const rows = items.map((item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td style="text-align:right">${item.product_name_ar}${item.product_name_en ? '<br><small style="color:#888">' + item.product_name_en + '</small>' : ''}</td>
        <td>${item.quantity}</td>
        <td>${(item.unit_price || 0).toFixed(2)}</td>
        <td>${(item.subtotal || 0).toFixed(2)}</td>
      </tr>`).join('');

    const html = `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <title>${quotationTitle}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; direction: rtl; padding: 24px; font-size: 13px; }
    .header { text-align: center; margin-bottom: 20px; }
    .header h1 { font-size: 22px; color: #453025; margin-bottom: 4px; }
    .header .sub { color: #666; font-size: 12px; }
    .meta { display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 12px; color: #444; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th, td { border: 1px solid #ccc; padding: 8px 10px; text-align: center; }
    th { background: #453025; color: #FAE3BB; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: 13px; }
    tr:nth-child(even) td { background: #f9f3e8; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .total-row td { border: none; padding: 6px 10px; }
    .total-box { text-align: left; margin-top: 8px; }
    .total-box .line { display: flex; justify-content: space-between; padding: 4px 0; font-size: 14px; }
    .total-box .grand { font-size: 16px; font-weight: bold; color: #453025; border-top: 2px solid #453025; padding-top: 6px; margin-top: 4px; }
    .notes { margin-top: 12px; font-size: 12px; color: #555; border-top: 1px dashed #ccc; padding-top: 8px; }
    .footer { margin-top: 24px; text-align: center; font-size: 11px; color: #aaa; }
    @media print {
      body { padding: 12px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      th { background: #453025 !important; color: #FAE3BB !important; }
      tr:nth-child(even) td { background: #f9f3e8 !important; }
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>${quotationTitle}</h1>
    <div class="sub">التاريخ: ${dayjs().format('DD/MM/YYYY')}</div>
  </div>
  <div class="meta">
    <div>${clientName ? 'العميل: <strong>' + clientName + '</strong>' : ''}</div>
    <div>التاريخ: ${dayjs().format('DD/MM/YYYY HH:mm')}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>المنتج</th>
        <th>الكمية</th>
        <th>سعر الوحدة (ج)</th>
        <th>الإجمالي (ج)</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="total-box">
    <div class="grand line">
      <span>الإجمالي الكلي</span>
      <span>${total.toFixed(2)} جنيه</span>
    </div>
  </div>
  ${notes ? '<div class="notes">ملاحظات: ' + notes + '</div>' : ''}
  <div class="footer">هذا الكشف للإطلاع فقط وليس فاتورة رسمية</div>
</body>
</html>`;

    setPreviewHtml(html);
  };

  const confirmPrint = () => {
    if (!previewHtml) return;
    const win = window.open('', '_blank', 'width=850,height=700');
    if (!win) { toast.error('يرجى السماح بالنوافذ المنبثقة'); return; }
    win.document.write(previewHtml);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 400);
    setPreviewHtml(null);
  };

  // ══════════════════════════════════════════
  // Convert to invoice
  // ══════════════════════════════════════════
  const [convertModal, setConvertModal] = useState(false);

  const convertToRegularInvoice = () => {
    if (items.length === 0) { toast.error('أضف منتجاً واحداً على الأقل'); return; }
    const invoiceItems = items.map((item, i) => ({
      key: `product-${item.product_id}-${Date.now()}-${i}`,
      item_type: 'product',
      item_id: item.product_id,
      item_name_ar: item.product_name_ar,
      item_name_en: item.product_name_en || '',
      unit_price: item.unit_price,
      quantity: item.quantity,
      subtotal: item.subtotal,
      stock: item.stock ?? 0,
      first_time_discount_percent: 0,
      employee_id: null,
      employee_name: null
    }));
    setDraft({
      invoiceItems,
      customerSearchText: clientName || '',
      selectedCustomer: null,
      notes: notes || ''
    });
    setConvertModal(false);
    navigate('/invoice');
    toast.success('تم تحويل الكشف إلى فاتورة بيع عادي');
  };

  const convertToWholesaleInvoice = () => {
    if (items.length === 0) { toast.error('أضف منتجاً واحداً على الأقل'); return; }
    setConvertModal(false);
    navigate('/wholesale', {
      state: {
        fromQuotation: {
          cartItems: items.map(item => ({ ...item })),
          clientName: clientName || '',
          notes: notes || ''
        }
      }
    });
    toast.success('تم تحويل الكشف إلى فاتورة جملة');
  };

  // ══════════════════════════════════════════
  // Table columns
  // ══════════════════════════════════════════
  const columns = [
    {
      title: '#',
      key: 'idx',
      width: 40,
      align: 'center',
      render: (_, __, idx) => <Text type="secondary">{idx + 1}</Text>
    },
    {
      title: 'المنتج',
      dataIndex: 'product_name_ar',
      key: 'name',
      render: (text, record) => (
        <div>
          <div style={{ fontWeight: 'bold' }}>{text}</div>
          {record.product_name_en && (
            <Text type="secondary" style={{ fontSize: 11 }}>{record.product_name_en}</Text>
          )}
          <div>
            <Text type="secondary" style={{ fontSize: 11 }}>
              مخزون متاح: {record.stock}
            </Text>
          </div>
        </div>
      )
    },
    {
      title: 'نسبة الربح %',
      dataIndex: 'profit_percent',
      key: 'profit',
      align: 'center',
      width: 130,
      render: (v, record) => (
        <Select
          size="small"
          value={v}
          style={{ width: 90 }}
          onChange={(val) => updateItem(record.key, 'profit_percent', val)}
          options={PROFIT_OPTIONS.map(p => ({ value: p, label: `${p}%` }))}
        />
      )
    },
    {
      title: 'سعر الوحدة (ج)',
      dataIndex: 'unit_price',
      key: 'unit_price',
      align: 'center',
      width: 130,
      render: (v, record) => (
        <InputNumber
          min={0}
          value={v}
          size="small"
          style={{ width: 100 }}
          step={0.5}
          onChange={(val) => updateItem(record.key, 'unit_price', val || 0)}
        />
      )
    },
    {
      title: 'الكمية',
      dataIndex: 'quantity',
      key: 'quantity',
      align: 'center',
      width: 90,
      render: (v, record) => (
        <InputNumber
          min={1}
          value={v}
          size="small"
          style={{ width: 70 }}
          onChange={(val) => updateItem(record.key, 'quantity', val || 1)}
        />
      )
    },
    {
      title: 'الإجمالي (ج)',
      dataIndex: 'subtotal',
      key: 'subtotal',
      align: 'center',
      width: 100,
      render: (v) => <Tag color="blue">{(v || 0).toFixed(2)}</Tag>
    },
    {
      title: '',
      key: 'del',
      width: 40,
      render: (_, record) => (
        <Button
          type="text"
          danger
          size="small"
          icon={<DeleteOutlined />}
          onClick={() => removeItem(record.key)}
        />
      )
    }
  ];

  return (
    <div style={{ padding: 16 }}>
      <Row gutter={16}>
        {/* ── Left: Items ── */}
        <Col xs={24} lg={17}>
          <Card
            title={
              <Space>
                <FileTextOutlined />
                <Title level={4} style={{ margin: 0 }}>كشف الأسعار</Title>
              </Space>
            }
            extra={
              <Button icon={<ReloadOutlined />} onClick={resetAll} danger size="small">
                مسح الكل
              </Button>
            }
          >
            {/* عنوان الكشف واسم العميل */}
            <Row gutter={12} style={{ marginBottom: 12 }}>
              <Col span={12}>
                <Text strong>عنوان الكشف</Text>
                <Input
                  value={quotationTitle}
                  onChange={e => setQuotationTitle(e.target.value)}
                  style={{ marginTop: 4 }}
                  placeholder="كشف أسعار..."
                />
              </Col>
              <Col span={12}>
                <Text strong>اسم العميل (اختياري)</Text>
                <Input
                  value={clientName}
                  onChange={e => setClientName(e.target.value)}
                  style={{ marginTop: 4 }}
                  placeholder="اسم العميل أو الصالون..."
                />
              </Col>
            </Row>

            <Divider style={{ margin: '10px 0' }} />

            {/* Global profit */}
            <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <Text strong>نسبة الربح للمنتجات الجديدة:</Text>
              {PROFIT_OPTIONS.map(p => (
                <Button
                  key={p}
                  size="small"
                  type={globalProfit === p ? 'primary' : 'default'}
                  onClick={() => setGlobalProfit(p)}
                >
                  {p}%
                </Button>
              ))}
            </div>

            <Divider style={{ margin: '10px 0' }} />

            {/* Product search */}
            <div style={{ marginBottom: 12 }}>
              <Text strong>إضافة منتج</Text>
              <AutoComplete
                style={{ width: '100%', marginTop: 6 }}
                value={productSearch}
                options={productOptions}
                onSearch={(v) => { setProductSearch(v); searchProducts(v); }}
                onSelect={onSelectProduct}
                placeholder="ابحث باسم المنتج أو الباركود... (يشمل المنتجات غير المتوفرة في المخزن)"
                allowClear
                onClear={() => { setProductSearch(''); setProductOptions([]); }}
              >
                <Input prefix={<SearchOutlined />} />
              </AutoComplete>
            </div>

            {/* Items table */}
            <Table
              columns={columns}
              dataSource={items}
              rowKey="key"
              pagination={false}
              size="small"
              locale={{ emptyText: 'لم يتم إضافة أي منتجات بعد' }}
            />

            {items.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <Text strong>ملاحظات (تظهر في الكشف):</Text>
                <TextArea
                  rows={2}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  style={{ marginTop: 4 }}
                  placeholder="ملاحظات اختيارية تظهر في الكشف المطبوع..."
                />
              </div>
            )}
          </Card>
        </Col>

        {/* ── Right: Summary & Print ── */}
        <Col xs={24} lg={7}>
          <Card title="ملخص الكشف" style={{ position: 'sticky', top: 16 }}>
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                <Text>عدد الأصناف:</Text>
                <Tag color="default">{items.length}</Tag>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                <Text>إجمالي الكميات:</Text>
                <Tag color="default">{items.reduce((s, i) => s + i.quantity, 0)}</Tag>
              </div>
              <Divider style={{ margin: '8px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                <Text strong style={{ fontSize: 16 }}>الإجمالي الكلي:</Text>
                <Text strong style={{ fontSize: 16, color: '#1890ff' }}>
                  {total.toFixed(2)} ج
                </Text>
              </div>
            </div>

            <Divider style={{ margin: '8px 0' }} />

            <Space direction="vertical" style={{ width: '100%' }}>
              <Button
                type="primary"
                icon={<PrinterOutlined />}
                block
                size="large"
                disabled={items.length === 0}
                onClick={handlePrint}
                style={{ background: '#d97706', borderColor: '#d97706' }}
              >
                معاينة وطباعة الكشف
              </Button>
              <Button
                icon={<FileAddOutlined />}
                block
                size="large"
                disabled={items.length === 0}
                onClick={() => setConvertModal(true)}
                style={{ borderColor: '#52c41a', color: '#52c41a' }}
              >
                تحويل إلى فاتورة
              </Button>
            </Space>

            <div style={{ marginTop: 16, padding: '10px 12px', background: 'rgba(255,255,255,0.05)', borderRadius: 6, fontSize: 12, color: '#aaa', lineHeight: 1.8 }}>
              <div>• الكشف لا يخصم من المخزون</div>
              <div>• يمكن إضافة منتجات غير متوفرة</div>
              <div>• الكميات والأسعار حرة التعديل</div>
            </div>
          </Card>
        </Col>
      </Row>

      <PrintPreviewModal
        html={previewHtml}
        onPrint={confirmPrint}
        onClose={() => setPreviewHtml(null)}
        printing={false}
      />

      {/* Convert to invoice modal */}
      <Modal
        open={convertModal}
        onCancel={() => setConvertModal(false)}
        footer={null}
        title={<span><FileAddOutlined style={{ marginLeft: 8 }} />تحويل الكشف إلى فاتورة</span>}
        centered
        width={380}
      >
        <Text type="secondary" style={{ display: 'block', marginBottom: 20, textAlign: 'center' }}>
          اختر نوع الفاتورة التي تريد تحويل الكشف إليها
        </Text>
        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          <Button
            block
            size="large"
            icon={<FileTextOutlined />}
            onClick={convertToRegularInvoice}
            style={{ height: 60, fontSize: 15, borderColor: '#1890ff', color: '#1890ff' }}
          >
            <div>فاتورة بيع عادي</div>
            <div style={{ fontSize: 11, color: '#888', fontWeight: 'normal' }}>تحويل إلى قسم الفواتير العادية</div>
          </Button>
          <Button
            block
            size="large"
            icon={<ShopOutlined />}
            onClick={convertToWholesaleInvoice}
            style={{ height: 60, fontSize: 15, borderColor: '#52c41a', color: '#52c41a' }}
          >
            <div>فاتورة بيع جملة</div>
            <div style={{ fontSize: 11, color: '#888', fontWeight: 'normal' }}>تحويل إلى قسم بيع الجملة</div>
          </Button>
        </Space>
      </Modal>
    </div>
  );
}
