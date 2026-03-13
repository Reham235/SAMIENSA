import React, { useState, useEffect, useCallback } from 'react';
import {
  Card, Button, Input, InputNumber, Select, Radio,
  Table, AutoComplete, Modal, Form, Space,
  Typography, Divider, Tag, Row, Col, Alert
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, PrinterOutlined,
  SaveOutlined, ShopOutlined, SearchOutlined,
  ShoppingOutlined
} from '@ant-design/icons';
import toast from 'react-hot-toast';
import PrintPreviewModal from '../../components/PrintPreviewModal';
import { usePrintPreview } from '../../hooks/usePrintPreview';
import { useNavigate, useLocation } from 'react-router-dom';

const { Title, Text } = Typography;
const { TextArea } = Input;

const PROFIT_OPTIONS = [5, 10, 15, 20, 25, 30];

const PAYMENT_METHODS = [
  { value: 'cash',          label: 'نقدي' },
  { value: 'vodafone_cash', label: 'فودافون كاش' },
  { value: 'card',          label: 'بطاقة بنكية' },
  { value: 'deferred',      label: 'آجل' }
];

export default function WholesaleInvoice() {
  const navigate = useNavigate();
  const location = useLocation();

  // ── Client state ──
  const [clientSearch, setClientSearch]         = useState('');
  const [clientOptions, setClientOptions]       = useState([]);
  const [selectedClient, setSelectedClient]     = useState(null);

  // ── Product state ──
  const [productSearch, setProductSearch]       = useState('');
  const [productOptions, setProductOptions]     = useState([]);

  // ── Cart ──
  const [cartItems, setCartItems]               = useState([]);

  // ── Pricing ──
  const [globalProfit, setGlobalProfit]         = useState(10);

  // ── Payment ──
  const [paymentMethod, setPaymentMethod]       = useState('cash');
  const [paymentMethod2, setPaymentMethod2]     = useState(null);
  const [paidAmount, setPaidAmount]             = useState(0);
  const [paidAmount1, setPaidAmount1]           = useState(0);
  const [paidAmount2, setPaidAmount2]           = useState(0);
  const [notes, setNotes]                       = useState('');

  // ── Saving ──
  const [saving, setSaving]                     = useState(false);
  const [lastInvoice, setLastInvoice]           = useState(null);

  // ── Print preview ──
  const { previewHtml, previewLoading, printing, showPreview, confirmPrint, closePreview } = usePrintPreview();

  // ── Load from quotation if navigated from كشف أسعار ──
  useEffect(() => {
    if (location.state?.fromQuotation) {
      const { cartItems: qItems, clientName, notes: qNotes } = location.state.fromQuotation;
      if (qItems?.length) setCartItems(qItems);
      if (clientName) setClientSearch(clientName);
      if (qNotes) setNotes(qNotes);
      // Clear state so navigating back doesn't re-apply
      window.history.replaceState({}, document.title);
    }
  }, []);

  // ══════════════════════════════════════════
  // Client search
  // ══════════════════════════════════════════
  const searchClients = useCallback(async (text) => {
    if (!text) { setClientOptions([]); return; }
    try {
      const res = await window.electronAPI.wholesale.getClients(text);
      setClientOptions((res || []).map(c => ({
        value: String(c.id),
        label: `${c.name}${c.salon_name ? ' — ' + c.salon_name : ''}`,
        client: c
      })));
    } catch { setClientOptions([]); }
  }, []);

  const onSelectClient = (value, option) => {
    setSelectedClient(option.client);
    setClientSearch(option.label);
  };

  const clearClient = () => {
    setSelectedClient(null);
    setClientSearch('');
    setClientOptions([]);
  };

  // ══════════════════════════════════════════
  // Product search
  // ══════════════════════════════════════════
  const searchProducts = useCallback(async (text) => {
    if (!text || text.length < 1) { setProductOptions([]); return; }
    try {
      const res = await window.electronAPI.db.query(
        `SELECT id, name_ar, name_en, price, cost, stock FROM products
         WHERE is_active = 1 AND (name_ar LIKE ? OR name_en LIKE ? OR barcode = ?)
         ORDER BY name_ar ASC LIMIT 20`,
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
    addToCart(p);
  };

  // ══════════════════════════════════════════
  // Cart management
  // ══════════════════════════════════════════
  const calcUnitPrice = (costPrice, profitPct) => {
    return Math.round(costPrice * (1 + profitPct / 100) * 100) / 100;
  };

  const addToCart = (product) => {
    setCartItems(prev => {
      const existing = prev.find(i => i.product_id === product.id);
      if (existing) {
        return prev.map(i =>
          i.product_id === product.id
            ? { ...i, quantity: i.quantity + 1, subtotal: calcUnitPrice(i.cost_price, i.profit_percent) * (i.quantity + 1) }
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

  const updateCartItem = (key, field, value) => {
    setCartItems(prev => prev.map(item => {
      if (item.key !== key) return item;
      const updated = { ...item, [field]: value };
      if (field === 'profit_percent' || field === 'quantity') {
        updated.unit_price = calcUnitPrice(updated.cost_price, updated.profit_percent);
        updated.subtotal   = Math.round(updated.unit_price * updated.quantity * 100) / 100;
      }
      return updated;
    }));
  };

  const removeFromCart = (key) => {
    setCartItems(prev => prev.filter(i => i.key !== key));
  };

  // ══════════════════════════════════════════
  // Totals
  // ══════════════════════════════════════════
  const subtotal = cartItems.reduce((s, i) => s + i.subtotal, 0);
  const total    = Math.round(subtotal * 100) / 100;
  const balance  = Math.round((total - paidAmount) * 100) / 100;

  // Sync paidAmount with total on total change (default: full payment)
  useEffect(() => {
    setPaidAmount(total);
    setPaidAmount1(total);
    setPaidAmount2(0);
  }, [total]);

  // ══════════════════════════════════════════
  // Save
  // ══════════════════════════════════════════
  const handleSave = async (andPrint = false) => {
    if (cartItems.length === 0) { toast.error('أضف منتجاً واحداً على الأقل'); return; }
    if (!paymentMethod) { toast.error('اختر طريقة الدفع'); return; }

    // Stock validation
    for (const item of cartItems) {
      if (item.quantity > item.stock) {
        toast.error(`${item.product_name_ar}: المخزون غير كافٍ (متوفر: ${item.stock})`);
        return;
      }
    }

    setSaving(true);
    try {
      const invoiceData = {
        client_id:       selectedClient?.id || null,
        client_name:     selectedClient?.name || null,
        client_phone:    selectedClient?.phone || null,
        salon_name:      selectedClient?.salon_name || null,
        items:           cartItems,
        paid:            paidAmount,
        payment_method:  paymentMethod,
        payment_method_2: paymentMethod2 || null,
        paid_amount_1:   paymentMethod2 ? paidAmount1 : paidAmount,
        paid_amount_2:   paymentMethod2 ? paidAmount2 : 0,
        notes
      };

      const result = await window.electronAPI.wholesale.saveInvoice(invoiceData);
      if (result.success) {
        toast.success(`تم حفظ الفاتورة ${result.invoiceNumber}`);
        const saved = await window.electronAPI.wholesale.getInvoiceById(result.invoiceId);
        setLastInvoice(saved);

        // Reset form
        setCartItems([]);
        setSelectedClient(null);
        setClientSearch('');
        setNotes('');
        setPaymentMethod('cash');
        setPaymentMethod2(null);
        setGlobalProfit(10);

        if (andPrint) {
          showPreview('wholesaleInvoice', { invoiceId: result.invoiceId });
        }
      } else {
        toast.error(result.error || 'حدث خطأ');
      }
    } catch (e) {
      toast.error(e.message || 'حدث خطأ غير متوقع');
    } finally {
      setSaving(false);
    }
  };

  // ══════════════════════════════════════════
  // Cart columns
  // ══════════════════════════════════════════
  const cartColumns = [
    {
      title: 'المنتج',
      dataIndex: 'product_name_ar',
      key: 'name',
      render: (text, record) => (
        <div>
          <div style={{ fontWeight: 'bold' }}>{text}</div>
          <Text type="secondary" style={{ fontSize: 11 }}>مخزون: {record.stock}</Text>
        </div>
      )
    },
    {
      title: 'سعر الشراء',
      dataIndex: 'cost_price',
      key: 'cost',
      align: 'center',
      width: 90,
      render: (v) => <Text>{(v || 0).toFixed(2)}</Text>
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
          onChange={(val) => updateCartItem(record.key, 'profit_percent', val)}
          options={PROFIT_OPTIONS.map(p => ({ value: p, label: `${p}%` }))}
        />
      )
    },
    {
      title: 'سعر البيع',
      dataIndex: 'unit_price',
      key: 'unit_price',
      align: 'center',
      width: 90,
      render: (v) => <Tag color="blue">{(v || 0).toFixed(2)}</Tag>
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
          max={record.stock}
          value={v}
          size="small"
          style={{ width: 70 }}
          onChange={(val) => updateCartItem(record.key, 'quantity', val || 1)}
        />
      )
    },
    {
      title: 'الإجمالي',
      dataIndex: 'subtotal',
      key: 'subtotal',
      align: 'center',
      width: 90,
      render: (v) => <Text strong>{(v || 0).toFixed(2)}</Text>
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
          onClick={() => removeFromCart(record.key)}
        />
      )
    }
  ];

  return (
    <div style={{ padding: 16 }}>
      <Row gutter={16}>
        {/* ── Left: Cart ── */}
        <Col xs={24} lg={16}>
          <Card
            title={
              <Space>
                <ShoppingOutlined />
                <Title level={4} style={{ margin: 0 }}>فاتورة بيع جملة</Title>
              </Space>
            }
          >
            {/* Client selector */}
            <div style={{ marginBottom: 12 }}>
              <Text strong>العميل (صاحب الصالون)</Text>
              {selectedClient ? (
                <Alert
                  style={{ marginTop: 6 }}
                  message={
                    <Space>
                      <ShopOutlined />
                      <span>{selectedClient.name}</span>
                      {selectedClient.salon_name && <Tag color="blue">{selectedClient.salon_name}</Tag>}
                      {selectedClient.phone && <span style={{ color: '#888' }}>{selectedClient.phone}</span>}
                    </Space>
                  }
                  type="info"
                  action={<Button size="small" onClick={clearClient}>تغيير</Button>}
                />
              ) : (
                <AutoComplete
                  style={{ width: '100%', marginTop: 6 }}
                  value={clientSearch}
                  options={clientOptions}
                  onSearch={(v) => { setClientSearch(v); searchClients(v); }}
                  onSelect={onSelectClient}
                  placeholder="ابحث باسم العميل أو الصالون أو الهاتف..."
                  allowClear
                  onClear={clearClient}
                >
                  <Input prefix={<SearchOutlined />} />
                </AutoComplete>
              )}
            </div>

            <Divider style={{ margin: '10px 0' }} />

            {/* Global profit selector */}
            <div style={{ marginBottom: 12 }}>
              <Text strong>نسبة الربح الافتراضية للمنتجات الجديدة: </Text>
              <Radio.Group
                value={globalProfit}
                onChange={(e) => setGlobalProfit(e.target.value)}
                style={{ marginTop: 4 }}
                optionType="button"
                buttonStyle="solid"
              >
                {PROFIT_OPTIONS.map(p => (
                  <Radio.Button key={p} value={p}>{p}%</Radio.Button>
                ))}
              </Radio.Group>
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
                placeholder="ابحث باسم المنتج أو الباركود..."
                allowClear
                onClear={() => { setProductSearch(''); setProductOptions([]); }}
              >
                <Input prefix={<SearchOutlined />} />
              </AutoComplete>
            </div>

            {/* Cart table */}
            <Table
              columns={cartColumns}
              dataSource={cartItems}
              rowKey="key"
              pagination={false}
              size="small"
              locale={{ emptyText: 'لم يتم إضافة أي منتجات بعد' }}
            />
          </Card>
        </Col>

        {/* ── Right: Totals & Payment ── */}
        <Col xs={24} lg={8}>
          <Card title="الإجمالي والدفع" style={{ position: 'sticky', top: 16 }}>
            <div style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                <Text>الإجمالي:</Text>
                <Text strong>{total.toFixed(2)}</Text>
              </div>
              <Divider style={{ margin: '6px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                <Text strong style={{ fontSize: 16 }}>الإجمالي النهائي:</Text>
                <Text strong style={{ fontSize: 16, color: '#1890ff' }}>{total.toFixed(2)}</Text>
              </div>
            </div>

            <Divider style={{ margin: '8px 0' }}>طريقة الدفع</Divider>

            <div style={{ marginBottom: 10 }}>
              <Select
                value={paymentMethod}
                onChange={(v) => { setPaymentMethod(v); setPaymentMethod2(null); setPaidAmount2(0); }}
                style={{ width: '100%' }}
                options={PAYMENT_METHODS}
              />
            </div>

            <div style={{ marginBottom: 10 }}>
              <Text>طريقة دفع ثانية (اختياري):</Text>
              <Select
                value={paymentMethod2}
                onChange={setPaymentMethod2}
                style={{ width: '100%', marginTop: 4 }}
                allowClear
                placeholder="— لا يوجد —"
                options={PAYMENT_METHODS.filter(m => m.value !== paymentMethod)}
              />
            </div>

            {paymentMethod2 ? (
              <>
                <div style={{ marginBottom: 8 }}>
                  <Text>مبلغ {PAYMENT_METHODS.find(m => m.value === paymentMethod)?.label}:</Text>
                  <InputNumber
                    style={{ width: '100%', marginTop: 4 }}
                    min={0}
                    value={paidAmount1}
                    onChange={(v) => {
                      const v1 = v || 0;
                      setPaidAmount1(v1);
                      const v2 = Math.max(0, total - v1);
                      setPaidAmount2(Math.round(v2 * 100) / 100);
                      setPaidAmount(v1 + v2);
                    }}
                  />
                </div>
                <div style={{ marginBottom: 8 }}>
                  <Text>مبلغ {PAYMENT_METHODS.find(m => m.value === paymentMethod2)?.label}:</Text>
                  <InputNumber
                    style={{ width: '100%', marginTop: 4 }}
                    min={0}
                    value={paidAmount2}
                    onChange={(v) => {
                      const v2 = v || 0;
                      setPaidAmount2(v2);
                      setPaidAmount(paidAmount1 + v2);
                    }}
                  />
                </div>
              </>
            ) : (
              <div style={{ marginBottom: 8 }}>
                <Text>المبلغ المدفوع:</Text>
                <InputNumber
                  style={{ width: '100%', marginTop: 4 }}
                  min={0}
                  value={paidAmount}
                  onChange={(v) => { setPaidAmount(v || 0); setPaidAmount1(v || 0); }}
                />
              </div>
            )}

            {balance !== 0 && (
              <div style={{
                display: 'flex', justifyContent: 'space-between',
                padding: '4px 8px', borderRadius: 4, marginBottom: 8,
                background: balance > 0 ? '#fff7e6' : '#f6ffed',
                border: `1px solid ${balance > 0 ? '#ffd591' : '#b7eb8f'}`
              }}>
                <Text>{balance > 0 ? 'المتبقي:' : 'الفكة:'}</Text>
                <Text strong style={{ color: balance > 0 ? '#fa8c16' : '#52c41a' }}>
                  {Math.abs(balance).toFixed(2)}
                </Text>
              </div>
            )}

            <div style={{ marginBottom: 8 }}>
              <Text>ملاحظات:</Text>
              <TextArea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                style={{ marginTop: 4 }}
                placeholder="ملاحظات اختيارية..."
              />
            </div>

            <Divider style={{ margin: '8px 0' }} />

            <Space direction="vertical" style={{ width: '100%' }}>
              <Button
                type="primary"
                icon={<SaveOutlined />}
                block
                size="large"
                loading={saving}
                disabled={cartItems.length === 0}
                onClick={() => handleSave(false)}
              >
                حفظ الفاتورة
              </Button>
              <Button
                icon={<PrinterOutlined />}
                block
                size="large"
                loading={saving}
                disabled={cartItems.length === 0}
                onClick={() => handleSave(true)}
              >
                حفظ وطباعة
              </Button>
              {lastInvoice && (
                <Button
                  icon={<PrinterOutlined />}
                  block
                  loading={previewLoading}
                  onClick={() => showPreview('wholesaleInvoice', { invoiceId: lastInvoice.id })}
                >
                  إعادة طباعة آخر فاتورة
                </Button>
              )}
            </Space>
          </Card>
        </Col>
      </Row>

      <PrintPreviewModal
        html={previewHtml}
        onPrint={confirmPrint}
        onClose={closePreview}
        printing={printing}
      />
    </div>
  );
}
