import React, { useState, useEffect, useCallback } from 'react';
import {
  Card, Table, Button, Input, Select, DatePicker,
  Space, Typography, Tag, Tooltip, Modal, InputNumber, Form, Divider
} from 'antd';
import {
  PrinterOutlined, CloseCircleOutlined, SearchOutlined,
  HistoryOutlined, EyeOutlined, EditOutlined, DeleteOutlined, PlusOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';
import { useLocation } from 'react-router-dom';
import PrintPreviewModal from '../../components/PrintPreviewModal';
import { usePrintPreview } from '../../hooks/usePrintPreview';
import { usePasswordConfirm } from '../../hooks/usePasswordConfirm';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

const STATUS_COLORS = { completed: 'green', pending: 'orange', cancelled: 'red' };
const STATUS_LABELS = { completed: 'مكتملة', pending: 'معلقة', cancelled: 'ملغاة' };

export default function WholesaleHistory() {
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);

  const [invoices, setInvoices]           = useState([]);
  const [loading, setLoading]             = useState(false);
  const [dateRange, setDateRange]         = useState(null);
  const [clientFilter, setClientFilter]   = useState(queryParams.get('name') || '');
  const [statusFilter, setStatusFilter]   = useState('all');
  const [detailInvoice, setDetailInvoice] = useState(null);

  // ── Edit state ────────────────────────────────────────────────────────────
  const [editModal, setEditModal]         = useState(false);
  const [editInvoice, setEditInvoice]     = useState(null);
  const [editItems, setEditItems]         = useState([]);
  const [editPaid, setEditPaid]           = useState(0);
  const [editNotes, setEditNotes]         = useState('');
  const [editSaving, setEditSaving]       = useState(false);

  // Product picker for edit modal
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerSearch, setPickerSearch]   = useState('');
  const [allProducts, setAllProducts]     = useState([]);

  const { confirmWithPassword, PasswordModal } = usePasswordConfirm();
  const { previewHtml, previewLoading, printing, showPreview, confirmPrint, closePreview } = usePrintPreview();

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const filters = {};
      if (dateRange && dateRange[0]) filters.startDate = dateRange[0].format('YYYY-MM-DD');
      if (dateRange && dateRange[1]) filters.endDate   = dateRange[1].format('YYYY-MM-DD');
      if (clientFilter) filters.clientName = clientFilter;
      if (statusFilter !== 'all') filters.status = statusFilter;
      const res = await window.electronAPI.wholesale.getInvoices(filters);
      setInvoices(res || []);
    } catch {
      toast.error('خطأ في تحميل الفواتير');
    } finally {
      setLoading(false);
    }
  }, [dateRange, clientFilter, statusFilter]);

  useEffect(() => { loadInvoices(); }, [loadInvoices]);

  const loadProducts = async () => {
    const res = await window.electronAPI.db.query(
      `SELECT id, name_ar, name_en, cost, price, stock FROM products WHERE is_active = 1 ORDER BY name_ar`
    );
    setAllProducts(res.data || []);
  };

  // ── Cancel ────────────────────────────────────────────────────────────────
  const handleCancel = (invoice) => {
    confirmWithPassword(() => {
      Modal.confirm({
        title: 'إلغاء الفاتورة',
        content: `هل تريد إلغاء الفاتورة ${invoice.invoice_number}؟ سيتم إرجاع المخزون.`,
        okText: 'إلغاء الفاتورة',
        okType: 'danger',
        cancelText: 'تراجع',
        onOk: async () => {
          const res = await window.electronAPI.wholesale.cancelInvoice(invoice.id);
          if (res.success) {
            toast.success('تم إلغاء الفاتورة وإرجاع المخزون');
            loadInvoices();
          } else {
            toast.error(res.error || 'فشل الإلغاء');
          }
        }
      });
    });
  };

  // ── Delete ────────────────────────────────────────────────────────────────
  const handleDelete = (invoice) => {
    confirmWithPassword(() => {
      Modal.confirm({
        title: 'حذف الفاتورة نهائياً',
        content: `سيتم حذف الفاتورة ${invoice.invoice_number} نهائياً وعكس جميع الحسابات والمخزون. هل أنت متأكد؟`,
        okText: 'حذف نهائي',
        okType: 'danger',
        cancelText: 'تراجع',
        onOk: async () => {
          const res = await window.electronAPI.wholesale.deleteInvoice(invoice.id);
          if (res.success) {
            toast.success('تم حذف الفاتورة وعكس جميع الحسابات');
            loadInvoices();
          } else {
            toast.error(res.error || 'فشل الحذف');
          }
        }
      });
    });
  };

  // ── Edit ──────────────────────────────────────────────────────────────────
  const handleOpenEdit = (invoice) => {
    confirmWithPassword(async () => {
      const full = await window.electronAPI.wholesale.getInvoiceById(invoice.id);
      if (!full) { toast.error('لم يتم تحميل الفاتورة'); return; }
      await loadProducts();
      setEditInvoice(full);
      setEditItems((full.items || []).map(i => ({ ...i })));
      setEditPaid(full.paid || 0);
      setEditNotes(full.notes || '');
      setEditModal(true);
    });
  };

  const editTotal = editItems.reduce((s, i) => {
    const up = Math.round((i.cost_price || 0) * (1 + (i.profit_percent || 0) / 100) * 100) / 100;
    return s + up * (i.quantity || 1);
  }, 0);

  const handleEditSave = async () => {
    if (editItems.length === 0) { toast.error('يجب أن تحتوي الفاتورة على منتج واحد على الأقل'); return; }
    if (editPaid < 0) { toast.error('المبلغ المدفوع لا يمكن أن يكون سالبًا'); return; }
    setEditSaving(true);
    try {
      const res = await window.electronAPI.wholesale.editInvoice(editInvoice.id, {
        client_id: editInvoice.client_id,
        client_name: editInvoice.client_name,
        client_phone: editInvoice.client_phone,
        salon_name: editInvoice.salon_name,
        paid: editPaid,
        notes: editNotes,
        items: editItems
      });
      if (res.success) {
        toast.success('تم تعديل الفاتورة وتحديث الحسابات');
        setEditModal(false);
        loadInvoices();
      } else {
        toast.error(res.error || 'فشل التعديل');
      }
    } catch {
      toast.error('حدث خطأ');
    } finally {
      setEditSaving(false);
    }
  };

  const updateEditItem = (index, field, value) => {
    setEditItems(prev => prev.map((item, i) => i === index ? { ...item, [field]: value } : item));
  };

  const removeEditItem = (index) => {
    setEditItems(prev => prev.filter((_, i) => i !== index));
  };

  const addProductToEdit = (product) => {
    const existing = editItems.find(i => i.product_id === product.id);
    if (existing) {
      setEditItems(prev => prev.map(i => i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i));
    } else {
      setEditItems(prev => [...prev, {
        product_id: product.id,
        product_name_ar: product.name_ar,
        product_name_en: product.name_en || '',
        quantity: 1,
        cost_price: product.cost || 0,
        profit_percent: 10,
      }]);
    }
    setPickerVisible(false);
    setPickerSearch('');
  };

  // ── Detail ────────────────────────────────────────────────────────────────
  const handleViewDetail = async (invoice) => {
    const full = await window.electronAPI.wholesale.getInvoiceById(invoice.id);
    setDetailInvoice(full || invoice);
  };

  const filteredPickerProducts = allProducts.filter(p =>
    !pickerSearch || p.name_ar.includes(pickerSearch) || (p.name_en || '').toLowerCase().includes(pickerSearch.toLowerCase())
  );

  const columns = [
    {
      title: 'رقم الفاتورة',
      dataIndex: 'invoice_number',
      key: 'invoice_number',
      render: (v) => <Text code style={{ fontSize: 12 }}>{v}</Text>
    },
    {
      title: 'التاريخ',
      dataIndex: 'created_at',
      key: 'date',
      render: (v) => v ? dayjs(v).format('YYYY/MM/DD HH:mm') : '—'
    },
    {
      title: 'العميل',
      dataIndex: 'client_name',
      key: 'client',
      render: (v) => v || <Text type="secondary">بدون عميل</Text>
    },
    {
      title: 'الصالون',
      key: 'salon',
      render: (_, r) => r.salon_name || r.client_salon_name || <Text type="secondary">—</Text>
    },
    {
      title: 'الإجمالي',
      dataIndex: 'total',
      key: 'total',
      align: 'center',
      render: (v) => <Text strong>{(v || 0).toFixed(2)}</Text>
    },
    {
      title: 'المدفوع',
      dataIndex: 'paid',
      key: 'paid',
      align: 'center',
      render: (v) => <Tag color="green">{(v || 0).toFixed(2)}</Tag>
    },
    {
      title: 'المتبقي',
      dataIndex: 'balance',
      key: 'balance',
      align: 'center',
      render: (v) => v > 0
        ? <Tag color="orange">{v.toFixed(2)}</Tag>
        : v < 0
          ? <Tag color="blue">فكة: {Math.abs(v).toFixed(2)}</Tag>
          : <Tag color="green">مسدد</Tag>
    },
    {
      title: 'الحالة',
      dataIndex: 'status',
      key: 'status',
      align: 'center',
      render: (v) => <Tag color={STATUS_COLORS[v] || 'default'}>{STATUS_LABELS[v] || v}</Tag>
    },
    {
      title: 'الإجراءات',
      key: 'actions',
      align: 'center',
      render: (_, record) => (
        <Space>
          <Tooltip title="عرض التفاصيل">
            <Button size="small" icon={<EyeOutlined />} onClick={() => handleViewDetail(record)} />
          </Tooltip>
          <Tooltip title="طباعة">
            <Button
              size="small"
              icon={<PrinterOutlined />}
              loading={previewLoading}
              disabled={record.status === 'cancelled'}
              onClick={() => showPreview('wholesaleInvoice', { invoiceId: record.id })}
            />
          </Tooltip>
          {record.status !== 'cancelled' && (
            <Tooltip title="تعديل الفاتورة">
              <Button size="small" icon={<EditOutlined />} onClick={() => handleOpenEdit(record)} />
            </Tooltip>
          )}
          {record.status !== 'cancelled' && (
            <Tooltip title="إلغاء الفاتورة">
              <Button size="small" danger icon={<CloseCircleOutlined />} onClick={() => handleCancel(record)} />
            </Tooltip>
          )}
          <Tooltip title="حذف نهائي">
            <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record)} />
          </Tooltip>
        </Space>
      )
    }
  ];

  return (
    <div style={{ padding: 16 }}>
      <Card
        title={
          <Space>
            <HistoryOutlined style={{ fontSize: 20 }} />
            <Title level={4} style={{ margin: 0 }}>سجل فواتير الجملة</Title>
          </Space>
        }
      >
        {/* Filters */}
        <Space wrap style={{ marginBottom: 16 }}>
          <RangePicker
            value={dateRange}
            onChange={setDateRange}
            placeholder={['من تاريخ', 'إلى تاريخ']}
            format="YYYY/MM/DD"
          />
          <Input
            placeholder="اسم العميل أو الصالون"
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            onPressEnter={loadInvoices}
            prefix={<SearchOutlined />}
            allowClear
            style={{ width: 220 }}
          />
          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 130 }}
            options={[
              { value: 'all',       label: 'جميع الحالات' },
              { value: 'completed', label: 'مكتملة' },
              { value: 'pending',   label: 'معلقة' },
              { value: 'cancelled', label: 'ملغاة' }
            ]}
          />
          <Button type="primary" icon={<SearchOutlined />} onClick={loadInvoices}>بحث</Button>
        </Space>

        <Table
          columns={columns}
          dataSource={invoices}
          rowKey="id"
          loading={loading}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          size="middle"
          summary={(pageData) => {
            const totalSum = pageData.reduce((s, r) => s + (r.total || 0), 0);
            const paidSum  = pageData.reduce((s, r) => s + (r.paid  || 0), 0);
            return (
              <Table.Summary.Row>
                <Table.Summary.Cell index={0} colSpan={4}>
                  <Text strong>إجمالي الصفحة ({pageData.length} فاتورة)</Text>
                </Table.Summary.Cell>
                <Table.Summary.Cell index={4} align="center">
                  <Text strong>{totalSum.toFixed(2)}</Text>
                </Table.Summary.Cell>
                <Table.Summary.Cell index={5} align="center">
                  <Text strong style={{ color: '#52c41a' }}>{paidSum.toFixed(2)}</Text>
                </Table.Summary.Cell>
                <Table.Summary.Cell index={6} colSpan={4} />
              </Table.Summary.Row>
            );
          }}
        />
      </Card>

      {/* Detail modal */}
      <Modal
        title={`تفاصيل الفاتورة ${detailInvoice?.invoice_number || ''}`}
        open={!!detailInvoice}
        onCancel={() => setDetailInvoice(null)}
        footer={[
          <Button key="print" icon={<PrinterOutlined />} loading={previewLoading}
            onClick={() => { showPreview('wholesaleInvoice', { invoiceId: detailInvoice.id }); setDetailInvoice(null); }}>
            طباعة
          </Button>,
          <Button key="close" onClick={() => setDetailInvoice(null)}>إغلاق</Button>
        ]}
        width={600}
      >
        {detailInvoice && (
          <div>
            <p><strong>العميل:</strong> {detailInvoice.client_name || '—'}</p>
            <p><strong>الصالون:</strong> {detailInvoice.salon_name || '—'}</p>
            <p><strong>الهاتف:</strong> {detailInvoice.client_phone || '—'}</p>
            <p><strong>التاريخ:</strong> {dayjs(detailInvoice.created_at).format('YYYY/MM/DD HH:mm')}</p>
            <p><strong>الحالة:</strong> <Tag color={STATUS_COLORS[detailInvoice.status]}>{STATUS_LABELS[detailInvoice.status] || detailInvoice.status}</Tag></p>
            <Table
              size="small"
              rowKey="id"
              pagination={false}
              dataSource={detailInvoice.items || []}
              columns={[
                { title: 'المنتج', dataIndex: 'product_name_ar', key: 'name' },
                { title: 'الكمية', dataIndex: 'quantity', key: 'qty', align: 'center' },
                { title: 'سعر الشراء', dataIndex: 'cost_price', key: 'cost', align: 'center', render: v => (v||0).toFixed(2) },
                { title: 'ربح%', dataIndex: 'profit_percent', key: 'profit', align: 'center', render: v => `${v}%` },
                { title: 'سعر البيع', dataIndex: 'unit_price', key: 'price', align: 'center', render: v => (v||0).toFixed(2) },
                { title: 'الإجمالي', dataIndex: 'subtotal', key: 'sub', align: 'center', render: v => (v||0).toFixed(2) }
              ]}
            />
            <div style={{ marginTop: 12, textAlign: 'left' }}>
              <strong>الإجمالي: {(detailInvoice.total || 0).toFixed(2)}</strong>
              {' | '}
              <span>المدفوع: {(detailInvoice.paid || 0).toFixed(2)}</span>
              {(detailInvoice.balance || 0) > 0 && <span> | المتبقي: {detailInvoice.balance.toFixed(2)}</span>}
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Invoice Modal */}
      <Modal
        title={`تعديل الفاتورة ${editInvoice?.invoice_number || ''}`}
        open={editModal}
        onCancel={() => setEditModal(false)}
        width={750}
        footer={[
          <Button key="cancel" onClick={() => setEditModal(false)}>إلغاء</Button>,
          <Button key="save" type="primary" loading={editSaving} onClick={handleEditSave}>حفظ التعديلات</Button>
        ]}
      >
        {editInvoice && (
          <div dir="rtl">
            <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 600 }}>المنتجات</span>
              <Button size="small" icon={<PlusOutlined />} onClick={() => setPickerVisible(true)}>إضافة منتج</Button>
            </div>
            <Table
              size="small"
              rowKey={(r, i) => r.product_id ?? i}
              pagination={false}
              dataSource={editItems}
              columns={[
                { title: 'المنتج', dataIndex: 'product_name_ar', key: 'name', render: v => <Text strong>{v}</Text> },
                {
                  title: 'الكمية', key: 'qty', width: 90,
                  render: (_, r, i) => (
                    <InputNumber min={1} size="small" value={r.quantity} style={{ width: '100%' }}
                      onChange={val => updateEditItem(i, 'quantity', val)} />
                  )
                },
                {
                  title: 'سعر الشراء', key: 'cost', width: 110,
                  render: (_, r, i) => (
                    <InputNumber min={0} size="small" value={r.cost_price} style={{ width: '100%' }}
                      onChange={val => updateEditItem(i, 'cost_price', val)} />
                  )
                },
                {
                  title: 'ربح %', key: 'profit', width: 90,
                  render: (_, r, i) => (
                    <InputNumber min={0} max={500} size="small" value={r.profit_percent} style={{ width: '100%' }}
                      onChange={val => updateEditItem(i, 'profit_percent', val)} />
                  )
                },
                {
                  title: 'سعر البيع', key: 'up', width: 90,
                  render: (_, r) => {
                    const up = Math.round((r.cost_price || 0) * (1 + (r.profit_percent || 0) / 100) * 100) / 100;
                    return <Text>{up.toFixed(2)}</Text>;
                  }
                },
                {
                  title: 'الإجمالي', key: 'sub',
                  render: (_, r) => {
                    const up = Math.round((r.cost_price || 0) * (1 + (r.profit_percent || 0) / 100) * 100) / 100;
                    return <Text>{(up * (r.quantity || 1)).toFixed(2)}</Text>;
                  }
                },
                {
                  title: '', key: 'del', width: 40,
                  render: (_, r, i) => <Button danger size="small" icon={<DeleteOutlined />} onClick={() => removeEditItem(i)} />
                }
              ]}
            />
            <Divider />
            <Space direction="vertical" style={{ width: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text strong>إجمالي الفاتورة:</Text>
                <Text strong style={{ fontSize: 16, color: 'var(--accent)' }}>{editTotal.toFixed(2)} جنيه</Text>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Text>المدفوع:</Text>
                <InputNumber
                  min={0}
                  max={editTotal}
                  value={editPaid}
                  onChange={setEditPaid}
                  style={{ flex: 1 }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <Text>المتبقي:</Text>
                <Tag color={editTotal - editPaid > 0 ? 'orange' : 'green'}>
                  {Math.max(0, editTotal - editPaid).toFixed(2)} جنيه
                </Tag>
              </div>
              <div>
                <Text>ملاحظات:</Text>
                <Input.TextArea
                  rows={2}
                  value={editNotes}
                  onChange={e => setEditNotes(e.target.value)}
                  style={{ marginTop: 4 }}
                />
              </div>
            </Space>
          </div>
        )}
      </Modal>

      {/* Product Picker for Edit */}
      <Modal
        title="اختر منتجاً"
        open={pickerVisible}
        onCancel={() => { setPickerVisible(false); setPickerSearch(''); }}
        footer={null}
        width={480}
      >
        <Input
          placeholder="بحث عن منتج..."
          value={pickerSearch}
          onChange={e => setPickerSearch(e.target.value)}
          prefix={<SearchOutlined />}
          style={{ marginBottom: 8 }}
        />
        <div style={{ maxHeight: 350, overflowY: 'auto' }}>
          {filteredPickerProducts.map(p => (
            <div
              key={p.id}
              onClick={() => addProductToEdit(p)}
              style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid var(--border)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--background-hover)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              <Text strong>{p.name_ar}</Text>
              <Text type="secondary" style={{ fontSize: 12 }}>مخزون: {p.stock} | تكلفة: {p.cost}</Text>
            </div>
          ))}
          {filteredPickerProducts.length === 0 && <Text type="secondary" style={{ display: 'block', padding: 12, textAlign: 'center' }}>لا توجد نتائج</Text>}
        </div>
      </Modal>

      <PrintPreviewModal html={previewHtml} onPrint={confirmPrint} onClose={closePreview} printing={printing} />
      {PasswordModal}
    </div>
  );
}
