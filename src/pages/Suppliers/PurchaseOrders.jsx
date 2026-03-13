import React, { useEffect, useState, useCallback } from 'react';
import {
  Card, Table, Button, Modal, Form, Input, InputNumber, Select, Tag, Space,
  Tabs, Row, Col, Statistic, Descriptions, Divider, Tooltip, Badge
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, SearchOutlined, ShoppingCartOutlined,
  DollarOutlined, FileTextOutlined, CheckCircleOutlined, CloseCircleOutlined,
  PrinterOutlined, ReloadOutlined, AppstoreAddOutlined, EditOutlined
} from '@ant-design/icons';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';
import { useLocation } from 'react-router-dom';
import { usePasswordConfirm } from '../../hooks/usePasswordConfirm';
import PrintPreviewModal from '../../components/PrintPreviewModal';

const { Option } = Select;

// ─── Helper: generate purchase order number ───────────────────────────────────
const generateOrderNumber = async () => {
  const today = dayjs().format('YYYYMMDD');
  const res = await window.electronAPI.db.query(
    `SELECT order_number FROM purchase_orders WHERE order_number LIKE ? ORDER BY id DESC LIMIT 1`,
    [`PO-${today}-%`]
  );
  const rows = res.data || [];
  let seq = 1;
  if (rows.length > 0) {
    const last = rows[0].order_number;
    const parts = last.split('-');
    seq = parseInt(parts[parts.length - 1], 10) + 1;
  }
  return `PO-${today}-${String(seq).padStart(3, '0')}`;
};

const statusColor = { paid: 'success', partial: 'warning', unpaid: 'error' };
const statusLabel = { paid: 'مسددة', partial: 'جزئية', unpaid: 'غير مسددة' };
const payMethodLabel = { cash: 'نقدي', bank: 'تحويل بنكي', check: 'شيك' };

const PurchaseOrders = () => {
  const location = useLocation();
  const presetSupplier = location.state; // { supplierId, supplierName }

  // ── Print preview ───────────────────────────────────────────────────────
  const [localPreviewHtml, setLocalPreviewHtml] = useState(null);

  // ── Suppliers & Products lists ──────────────────────────────────────────
  const [suppliers, setSuppliers] = useState([]);
  const [allProducts, setAllProducts] = useState([]);

  // ── Create form state ───────────────────────────────────────────────────
  const [selectedSupplierId, setSelectedSupplierId] = useState(presetSupplier?.supplierId || null);
  const [orderItems, setOrderItems] = useState([]); // { product_id, product_name_ar, product_name_en, quantity, unit_cost }
  const [paidNow, setPaidNow] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [orderNotes, setOrderNotes] = useState('');
  const [createLoading, setCreateLoading] = useState(false);

  // Product picker inside modal
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');

  // New product creation (inside picker)
  const [newProductModal, setNewProductModal] = useState(false);
  const [newProductLoading, setNewProductLoading] = useState(false);
  const [newProductForm] = Form.useForm();

  // ── History list ────────────────────────────────────────────────────────
  const [orders, setOrders] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [filterSupplier, setFilterSupplier] = useState(presetSupplier?.supplierId || null);
  const [filterStatus, setFilterStatus] = useState(null);

  // ── Order detail modal ──────────────────────────────────────────────────
  const [detailModal, setDetailModal] = useState(false);
  const [detailOrder, setDetailOrder] = useState(null);
  const [detailItems, setDetailItems] = useState([]);

  // ── Payment modal ───────────────────────────────────────────────────────
  const [payModal, setPayModal] = useState(false);
  const [payOrder, setPayOrder] = useState(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState('cash');
  const [payNotes, setPayNotes] = useState('');
  const [payLoading, setPayLoading] = useState(false);

  // ── Active tab ──────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState('create');
  // ── Edit order state ─────────────────────────────────────────
  const [editOrderModal, setEditOrderModal] = useState(false);
  const [editOrderRecord, setEditOrderRecord] = useState(null);
  const [editOrderItems, setEditOrderItems] = useState([]);
  const [editOrderNotes, setEditOrderNotes] = useState('');
  const [editOrderSaving, setEditOrderSaving] = useState(false);
  const [editPickerVisible, setEditPickerVisible] = useState(false);
  const [editPickerSearch, setEditPickerSearch] = useState('');

  const { confirmWithPassword, PasswordModal } = usePasswordConfirm();
  useEffect(() => {
    loadSuppliers();
    loadProducts();
    loadOrders();
  }, []);

  useEffect(() => {
    if (presetSupplier?.supplierId) {
      setSelectedSupplierId(presetSupplier.supplierId);
      setFilterSupplier(presetSupplier.supplierId);
    }
  }, [presetSupplier]);

  const loadSuppliers = async () => {
    const res = await window.electronAPI.db.query(`SELECT id, name FROM suppliers WHERE is_active = 1 ORDER BY name`);
    setSuppliers(res.data || []);
  };

  const loadProducts = async () => {
    const res = await window.electronAPI.db.query(`SELECT id, name_ar, name_en, cost, price, stock, min_stock FROM products WHERE is_active = 1 ORDER BY name_ar`);
    setAllProducts(res.data || []);
  };

  const loadOrders = async () => {
    setHistoryLoading(true);
    try {
      let sql = `SELECT po.*, s.name as supplier_display
                 FROM purchase_orders po
                 LEFT JOIN suppliers s ON po.supplier_id = s.id
                 WHERE 1=1`;
      const params = [];
      if (filterSupplier) { sql += ` AND po.supplier_id = ?`; params.push(filterSupplier); }
      if (filterStatus) { sql += ` AND po.status = ?`; params.push(filterStatus); }
      sql += ` ORDER BY po.created_at DESC LIMIT 200`;
      const res = await window.electronAPI.db.query(sql, params);
      setOrders(res.data || []);
    } catch { toast.error('خطأ في تحميل الفواتير'); }
    finally { setHistoryLoading(false); }
  };

  useEffect(() => { loadOrders(); }, [filterSupplier, filterStatus]);

  // ── Add product row ─────────────────────────────────────────────────────
  const addProductToOrder = (product) => {
    const existing = orderItems.find(i => i.product_id === product.id);
    if (existing) {
      setOrderItems(prev => prev.map(i => i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i));
    } else {
      setOrderItems(prev => [...prev, {
        product_id: product.id,
        product_name_ar: product.name_ar,
        product_name_en: product.name_en || '',
        quantity: 1,
        unit_cost: product.cost || 0,
        current_stock: product.stock
      }]);
    }
    setPickerVisible(false);
    setPickerSearch('');
  };

  const removeItem = (productId) => setOrderItems(prev => prev.filter(i => i.product_id !== productId));

  const updateItem = (productId, field, value) => {
    setOrderItems(prev => prev.map(i => i.product_id === productId ? { ...i, [field]: value } : i));
  };

  const totalAmount = orderItems.reduce((s, i) => s + (i.quantity || 0) * (i.unit_cost || 0), 0);
  const remaining = Math.max(0, totalAmount - (paidNow || 0));

  // ── Save purchase order ─────────────────────────────────────────────────
  const handleCreateOrder = async () => {
    if (!selectedSupplierId) { toast.error('اختر المورد أولاً'); return; }
    if (orderItems.length === 0) { toast.error('أضف منتجاً على الأقل'); return; }
    if (orderItems.some(i => !i.quantity || i.quantity <= 0)) { toast.error('جميع الكميات يجب أن تكون أكبر من صفر'); return; }
    if (paidNow < 0) { toast.error('المبلغ المدفوع لا يمكن أن يكون سالباً'); return; }
    if (paidNow > totalAmount) { toast.error('المبلغ المدفوع لا يمكن أن يتجاوز إجمالي الفاتورة'); return; }

    setCreateLoading(true);
    try {
      const orderNumber = await generateOrderNumber();
      const status = paidNow === 0 ? 'unpaid' : paidNow >= totalAmount ? 'paid' : 'partial';
      const supplierRow = suppliers.find(s => s.id === selectedSupplierId);

      // Insert purchase_order
      const orderRes = await window.electronAPI.db.run(
        `INSERT INTO purchase_orders (order_number, supplier_id, supplier_name, total_amount, paid_amount, remaining_amount, status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [orderNumber, selectedSupplierId, supplierRow?.name || '', totalAmount, paidNow || 0, remaining, status, orderNotes || '']
      );
      const orderId = orderRes.data?.lastInsertRowid || orderRes.lastInsertRowid;

      for (const item of orderItems) {
        // Get current product cost & price to record history
        const prodRow = await window.electronAPI.db.get(
          `SELECT cost, price FROM products WHERE id = ?`, [item.product_id]
        );
        const oldCost = prodRow?.data?.cost ?? prodRow?.cost ?? 0;
        const oldPrice = prodRow?.data?.price ?? prodRow?.price ?? 0;

        // Insert order item
        await window.electronAPI.db.run(
          `INSERT INTO purchase_order_items (order_id, product_id, product_name_ar, product_name_en, quantity, unit_cost, total_cost)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [orderId, item.product_id, item.product_name_ar, item.product_name_en, item.quantity, item.unit_cost, item.quantity * item.unit_cost]
        );

        // Update product stock & cost
        await window.electronAPI.db.run(
          `UPDATE products SET stock = stock + ?, cost = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [item.quantity, item.unit_cost, item.product_id]
        );

        // Record price history if cost changed
        if (item.unit_cost !== oldCost) {
          await window.electronAPI.db.run(
            `INSERT INTO product_price_history (product_id, old_cost, new_cost, old_price, new_price, changed_by, reference_id, notes)
             VALUES (?, ?, ?, ?, ?, 'purchase_order', ?, ?)`,
            [item.product_id, oldCost, item.unit_cost, oldPrice, oldPrice, orderId, `فاتورة شراء ${orderNumber} - ${supplierRow?.name || ''}`]
          );
        }

        // Insert stock movement (linked to supplier & order)
        await window.electronAPI.db.run(
          `INSERT INTO stock_movements (product_id, movement_type, quantity, reference_type, reference_id, purchase_order_id, supplier_id, supplier_name, notes)
           VALUES (?, 'in', ?, 'purchase_order', ?, ?, ?, ?, ?)`,
          [item.product_id, item.quantity, orderId, orderId, selectedSupplierId, supplierRow?.name || '', `فاتورة ${orderNumber}`]
        );
      }

      // Insert payment if paid now
      if (paidNow > 0) {
        await window.electronAPI.db.run(
          `INSERT INTO supplier_payments (supplier_id, purchase_order_id, amount, payment_method, notes)
           VALUES (?, ?, ?, ?, ?)`,
          [selectedSupplierId, orderId, paidNow, paymentMethod, `دفعة عند الاستلام - ${orderNumber}`]
        );
      }

      toast.success(`تم حفظ فاتورة الشراء ${orderNumber} بنجاح`);
      // Reset form
      setOrderItems([]);
      setPaidNow(0);
      setPaymentMethod('cash');
      setOrderNotes('');
      setActiveTab('history');
      loadOrders();
      loadProducts();
    } catch (err) {
      console.error(err);
      toast.error('حدث خطأ أثناء الحفظ');
    } finally {
      setCreateLoading(false);
    }
  };

  // ── View order detail ───────────────────────────────────────────────────
  const handleViewDetail = async (order) => {
    setDetailOrder(order);
    setDetailModal(true);
    const res = await window.electronAPI.db.query(
      `SELECT * FROM purchase_order_items WHERE order_id = ?`, [order.id]
    );
    setDetailItems(res.data || []);
  };

  // ── Pay partial ─────────────────────────────────────────────────────────
  const handleOpenPay = (order) => {
    setPayOrder(order);
    setPayAmount(order.remaining_amount);
    setPayMethod('cash');
    setPayNotes('');
    setPayModal(true);
  };

  const handleConfirmPay = async () => {
    if (!payAmount || payAmount <= 0) { toast.error('أدخل مبلغاً صحيحاً'); return; }
    if (payAmount > payOrder.remaining_amount) { toast.error(`المبلغ يتجاوز المتبقي (${payOrder.remaining_amount.toFixed(2)} جنيه)`); return; }
    setPayLoading(true);
    try {
      const newPaid = payOrder.paid_amount + payAmount;
      const newRemaining = payOrder.total_amount - newPaid;
      const newStatus = newRemaining <= 0 ? 'paid' : 'partial';

      await window.electronAPI.db.run(
        `UPDATE purchase_orders SET paid_amount = ?, remaining_amount = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [newPaid, Math.max(0, newRemaining), newStatus, payOrder.id]
      );
      await window.electronAPI.db.run(
        `INSERT INTO supplier_payments (supplier_id, purchase_order_id, amount, payment_method, notes)
         VALUES (?, ?, ?, ?, ?)`,
        [payOrder.supplier_id, payOrder.id, payAmount, payMethod, payNotes || '']
      );

      toast.success(`تم تسجيل دفعة ${payAmount.toFixed(2)} جنيه`);
      setPayModal(false);
      loadOrders();
    } catch { toast.error('خطأ في تسجيل الدفعة'); }
    finally { setPayLoading(false); }
  };

  // ── Print order ─────────────────────────────────────────────────────────
  const handlePrint = (order, items) => {
    const rows = items.map(i => `<tr>
      <td>${i.product_name_ar}</td>
      <td>${i.quantity}</td>
      <td>${(i.unit_cost || 0).toFixed(2)}</td>
      <td>${(i.total_cost || 0).toFixed(2)}</td>
    </tr>`).join('');
    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="UTF-8"><title>فاتورة شراء</title>
    <style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif;direction:rtl;padding:20px}
    h2{text-align:center;margin-bottom:4px}.meta{text-align:center;color:#666;margin-bottom:16px}
    table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:8px 12px;text-align:center}
    th{background:#453025;color:#FAE3BB;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    tr:nth-child(even){background:#f9f3e8;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .footer{margin-top:16px;text-align:left;font-size:14px}
    </style></head><body>
    <h2>فاتورة شراء</h2>
    <div class="meta">
      <strong>${order.order_number}</strong> | المورد: ${order.supplier_name} | التاريخ: ${dayjs(order.created_at).format('YYYY/MM/DD')}
    </div>
    <table><thead><tr><th>المنتج</th><th>الكمية</th><th>سعر الشراء</th><th>الإجمالي</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <div class="footer">
      <p>الإجمالي: <strong>${(order.total_amount || 0).toFixed(2)} جنيه</strong></p>
      <p>المدفوع: <strong>${(order.paid_amount || 0).toFixed(2)} جنيه</strong></p>
      <p>المتبقي: <strong>${(order.remaining_amount || 0).toFixed(2)} جنيه</strong></p>
    </div></body></html>`;
    setLocalPreviewHtml(html);
  };

  const confirmLocalPrint = () => {
    if (!localPreviewHtml) return;
    const win = window.open('', '_blank', 'width=800,height=600');
    if (!win) { toast.error('يرجى السماح بالنوافذ المنبثقة'); return; }
    win.document.write(localPreviewHtml);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 400);
    setLocalPreviewHtml(null);
  };

  // ── Filtered products for picker ────────────────────────────────────────
  const filteredPickerProducts = allProducts
    .filter(p =>
      !pickerSearch || p.name_ar.includes(pickerSearch) || (p.name_en || '').toLowerCase().includes(pickerSearch.toLowerCase())
    )
    .sort((a, b) => {
      const aLow = a.stock <= (a.min_stock ?? 5);
      const bLow = b.stock <= (b.min_stock ?? 5);
      if (aLow && !bLow) return -1;
      if (!aLow && bLow) return 1;
      return 0;
    });

  // ── Create new product inline ────────────────────────────────────────────
  const handleOpenNewProduct = () => {
    newProductForm.resetFields();
    // Pre-fill name from search text if available
    if (pickerSearch) newProductForm.setFieldValue('name_ar', pickerSearch);
    setNewProductModal(true);
  };

  const handleSaveNewProduct = async (values) => {
    setNewProductLoading(true);
    try {
      const res = await window.electronAPI.db.run(
        `INSERT INTO products (name_ar, name_en, price, cost, stock, min_stock, category, barcode)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          values.name_ar,
          values.name_en || '',
          values.price || 0,
          values.cost || 0,
          0,           // stock starts at 0; will be updated by the purchase order
          values.min_stock || 5,
          values.category || 'general',
          values.barcode || ''
        ]
      );
      const newId = res.data?.lastInsertRowid || res.lastInsertRowid;
      toast.success(`تم إضافة "${values.name_ar}" بنجاح`);
      setNewProductModal(false);
      // Reload all products then auto-add the new one to the order
      const allRes = await window.electronAPI.db.query(
        `SELECT id, name_ar, name_en, cost, price, stock, min_stock FROM products WHERE is_active = 1 ORDER BY name_ar`
      );
      const updated = allRes.data || [];
      setAllProducts(updated);
      const newProd = updated.find(p => p.id === newId);
      if (newProd) addProductToOrder(newProd);
    } catch (err) {
      console.error(err);
      toast.error('حدث خطأ أثناء إضافة المنتج');
    } finally {
      setNewProductLoading(false);
    }
  };

  // ── Delete / Edit order handlers ─────────────────────────────────────────

  const handleDeleteOrder = (order) => {
    confirmWithPassword(() => {
      Modal.confirm({
        title: 'حذف فاتورة الشراء نهائياً',
        content: `سيتم حذف الفاتورة ${order.order_number} وعكس جميع كميات المخزون والحسابات. هل أنت متأكد؟`,
        okText: 'حذف نهائي',
        okType: 'danger',
        cancelText: 'تراجع',
        onOk: async () => {
          const res = await window.electronAPI.purchase.deleteOrder(order.id);
          if (res.success) {
            toast.success('تم حذف فاتورة الشراء وعكس المخزون');
            loadOrders(); loadProducts();
          } else {
            toast.error(res.error || 'فشل الحذف');
          }
        }
      });
    });
  };

  const handleOpenEditOrder = (order) => {
    confirmWithPassword(async () => {
      const res = await window.electronAPI.db.query(
        'SELECT * FROM purchase_order_items WHERE order_id = ?', [order.id]
      );
      setEditOrderRecord(order);
      setEditOrderItems((res.data || []).map(i => ({ ...i })));
      setEditOrderNotes(order.notes || '');
      setEditOrderModal(true);
    });
  };

  const editOrderTotal = editOrderItems.reduce((s, i) => s + (i.quantity || 0) * (i.unit_cost || 0), 0);

  const updateEditOrderItem = (index, field, value) => {
    setEditOrderItems(prev => prev.map((item, i) => i === index ? { ...item, [field]: value } : item));
  };

  const removeEditOrderItem = (index) => {
    setEditOrderItems(prev => prev.filter((_, i) => i !== index));
  };

  const addProductToEditOrder = (product) => {
    const existing = editOrderItems.find(i => i.product_id === product.id);
    if (existing) {
      setEditOrderItems(prev => prev.map(i => i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i));
    } else {
      setEditOrderItems(prev => [...prev, {
        product_id: product.id,
        product_name_ar: product.name_ar,
        product_name_en: product.name_en || '',
        quantity: 1,
        unit_cost: product.cost || 0
      }]);
    }
    setEditPickerVisible(false);
    setEditPickerSearch('');
  };

  const handleSaveEditOrder = async () => {
    if (editOrderItems.length === 0) { toast.error('يجب إضافة منتج واحد على الأقل'); return; }
    setEditOrderSaving(true);
    try {
      const res = await window.electronAPI.purchase.editOrder(editOrderRecord.id, {
        items: editOrderItems,
        notes: editOrderNotes
      });
      if (res.success) {
        toast.success('تم تعديل فاتورة الشراء وتحديث المخزون');
        setEditOrderModal(false);
        loadOrders(); loadProducts();
      } else {
        toast.error(res.error || 'فشل التعديل');
      }
    } catch {
      toast.error('حدث خطأ');
    } finally {
      setEditOrderSaving(false);
    }
  };

  const filteredEditPickerProducts = allProducts
    .filter(p =>
      !editPickerSearch || p.name_ar.includes(editPickerSearch) || (p.name_en || '').toLowerCase().includes(editPickerSearch.toLowerCase())
    )
    .sort((a, b) => {
      const aLow = a.stock <= (a.min_stock ?? 5);
      const bLow = b.stock <= (b.min_stock ?? 5);
      if (aLow && !bLow) return -1;
      if (!aLow && bLow) return 1;
      return 0;
    });

  // ── History columns ─────────────────────────────────────────────────────
  const historyColumns = [
    { title: 'رقم الفاتورة', dataIndex: 'order_number', key: 'order_number', render: v => <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{v}</span> },
    { title: 'المورد', dataIndex: 'supplier_name', key: 'supplier_name' },
    { title: 'الإجمالي', dataIndex: 'total_amount', key: 'total_amount', render: v => `${(v || 0).toFixed(2)} جنيه` },
    { title: 'المدفوع', dataIndex: 'paid_amount', key: 'paid_amount', render: v => <span style={{ color: '#52c41a' }}>{(v || 0).toFixed(2)} جنيه</span> },
    {
      title: 'المتبقي', dataIndex: 'remaining_amount', key: 'remaining_amount',
      render: v => <span style={{ color: v > 0 ? '#ff4d4f' : '#52c41a', fontWeight: v > 0 ? 700 : 400 }}>{(v || 0).toFixed(2)} جنيه</span>
    },
    { title: 'الحالة', dataIndex: 'status', key: 'status', render: s => <Tag color={statusColor[s] || 'default'}>{statusLabel[s] || s}</Tag> },
    { title: 'التاريخ', dataIndex: 'created_at', key: 'created_at', render: v => dayjs(v).format('YYYY/MM/DD') },
    {
      title: 'الإجراءات', key: 'actions',
      render: (_, record) => (
        <Space size="small">
          <Button size="small" icon={<FileTextOutlined />} onClick={() => handleViewDetail(record)}>تفاصيل</Button>
          {record.status !== 'paid' && (
            <Button size="small" type="primary" icon={<DollarOutlined />} onClick={() => handleOpenPay(record)}
              style={{ backgroundColor: '#52c41a', borderColor: '#52c41a' }}>
              دفع
            </Button>
          )}
          <Tooltip title="تعديل الفاتورة">
            <Button size="small" icon={<EditOutlined />} onClick={() => handleOpenEditOrder(record)} />
          </Tooltip>
          <Tooltip title="حذف نهائي">
            <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleDeleteOrder(record)} />
          </Tooltip>
        </Space>
      )
    }
  ];

  const totalDue = orders.reduce((s, o) => s + (o.remaining_amount || 0), 0);
  const totalOrdersAmount = orders.reduce((s, o) => s + (o.total_amount || 0), 0);

  return (
    <div className="space-y-4">
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          {
            key: 'create',
            label: <span><PlusOutlined /> إنشاء فاتورة شراء</span>,
            children: (
              <Card>
                <Row gutter={[16, 16]}>
                  {/* Left column: order form */}
                  <Col xs={24} lg={16}>
                    <div style={{ marginBottom: 16 }}>
                      <label style={{ display: 'block', marginBottom: 6, fontWeight: 600 }}>المورد *</label>
                      <Select
                        style={{ width: '100%' }}
                        placeholder="اختر المورد"
                        value={selectedSupplierId}
                        onChange={setSelectedSupplierId}
                        showSearch
                        filterOption={(input, option) => option.children.toLowerCase().includes(input.toLowerCase())}
                        size="large"
                      >
                        {suppliers.map(s => <Option key={s.id} value={s.id}>{s.name}</Option>)}
                      </Select>
                    </div>

                    {/* Products table */}
                    <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 600 }}>المنتجات</span>
                      <Button icon={<PlusOutlined />} onClick={() => setPickerVisible(true)} type="dashed" size="small">
                        إضافة منتج
                      </Button>
                    </div>
                    <Table
                      dataSource={orderItems}
                      rowKey="product_id"
                      pagination={false}
                      size="small"
                      locale={{ emptyText: 'لم تُضف منتجات بعد — اضغط "إضافة منتج"' }}
                      columns={[
                        {
                          title: 'المنتج', dataIndex: 'product_name_ar', key: 'product_name_ar',
                          render: (name, record) => (
                            <div>
                              <div style={{ fontWeight: 600 }}>{name}</div>
                              <div style={{ color: '#999', fontSize: 12 }}>مخزون حالي: {record.current_stock}</div>
                            </div>
                          )
                        },
                        {
                          title: 'الكمية', dataIndex: 'quantity', key: 'quantity', width: 100,
                          render: (v, record) => (
                            <InputNumber min={1} value={v} size="small" style={{ width: '100%' }}
                              onChange={val => updateItem(record.product_id, 'quantity', val)} />
                          )
                        },
                        {
                          title: 'سعر الشراء (جنيه)', dataIndex: 'unit_cost', key: 'unit_cost', width: 150,
                          render: (v, record) => (
                            <InputNumber min={0} value={v} size="small" style={{ width: '100%' }}
                              onChange={val => updateItem(record.product_id, 'unit_cost', val)} />
                          )
                        },
                        {
                          title: 'الإجمالي', key: 'total',
                          render: (_, r) => `${((r.quantity || 0) * (r.unit_cost || 0)).toFixed(2)} جنيه`
                        },
                        {
                          title: '', key: 'del', width: 40,
                          render: (_, r) => <Button danger size="small" icon={<DeleteOutlined />} onClick={() => removeItem(r.product_id)} />
                        }
                      ]}
                      summary={() => orderItems.length > 0 && (
                        <Table.Summary.Row>
                          <Table.Summary.Cell colSpan={3}><strong>الإجمالي</strong></Table.Summary.Cell>
                          <Table.Summary.Cell colSpan={2}><strong>{totalAmount.toFixed(2)} جنيه</strong></Table.Summary.Cell>
                        </Table.Summary.Row>
                      )}
                    />
                  </Col>

                  {/* Right column: payment summary */}
                  <Col xs={24} lg={8}>
                    <Card size="small" style={{ background: '#2a1f1a', border: '1px solid #4a3020' }}>
                      <Statistic title="إجمالي الفاتورة" value={totalAmount.toFixed(2)} suffix="جنيه"
                        valueStyle={{ color: '#FAE3BB', fontSize: 22 }} />
                      <Divider style={{ margin: '12px 0' }} />
                      <div style={{ marginBottom: 12 }}>
                        <label style={{ display: 'block', marginBottom: 6 }}>المدفوع الآن (اختياري)</label>
                        <InputNumber min={0} max={totalAmount} value={paidNow} onChange={setPaidNow}
                          style={{ width: '100%' }} size="large" />
                      </div>
                      <div style={{ marginBottom: 12 }}>
                        <label style={{ display: 'block', marginBottom: 6 }}>طريقة الدفع</label>
                        <Select value={paymentMethod} onChange={setPaymentMethod} style={{ width: '100%' }}>
                          <Option value="cash">نقدي</Option>
                          <Option value="bank">تحويل بنكي</Option>
                          <Option value="check">شيك</Option>
                        </Select>
                      </div>
                      <div style={{ marginBottom: 12 }}>
                        <label style={{ display: 'block', marginBottom: 6 }}>ملاحظات (اختياري)</label>
                        <Input.TextArea rows={2} value={orderNotes} onChange={e => setOrderNotes(e.target.value)} />
                      </div>
                      <Divider style={{ margin: '12px 0' }} />
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                        <span>المتبقي:</span>
                        <span style={{ color: remaining > 0 ? '#ff4d4f' : '#52c41a', fontWeight: 700 }}>
                          {remaining.toFixed(2)} جنيه
                        </span>
                      </div>
                      <div style={{ marginBottom: 8 }}>
                        <Tag color={remaining === 0 ? 'success' : paidNow > 0 ? 'warning' : 'error'} style={{ fontSize: 14, padding: '4px 12px' }}>
                          {remaining === 0 ? 'مسددة بالكامل' : paidNow > 0 ? 'دفع جزئي' : 'غير مسددة'}
                        </Tag>
                      </div>
                      <Button type="primary" block size="large" loading={createLoading}
                        onClick={handleCreateOrder} icon={<CheckCircleOutlined />}
                        style={{ backgroundColor: '#CD853F', borderColor: '#CD853F', marginTop: 8 }}>
                        حفظ فاتورة الشراء
                      </Button>
                    </Card>
                  </Col>
                </Row>
              </Card>
            )
          },
          {
            key: 'history',
            label: (
              <span>
                <FileTextOutlined /> سجل الفواتير
                {orders.filter(o => o.status !== 'paid').length > 0 && (
                  <Badge count={orders.filter(o => o.status !== 'paid').length} style={{ marginRight: 6 }} />
                )}
              </span>
            ),
            children: (
              <Card>
                {/* Filters & summary */}
                <Row gutter={16} style={{ marginBottom: 16 }}>
                  <Col xs={24} sm={8}>
                    <Statistic title="إجمالي الفواتير" value={totalOrdersAmount.toFixed(2)} suffix="جنيه"
                      valueStyle={{ color: '#CD853F', fontSize: 18 }} />
                  </Col>
                  <Col xs={24} sm={8}>
                    <Statistic title="إجمالي المستحق" value={totalDue.toFixed(2)} suffix="جنيه"
                      valueStyle={{ color: totalDue > 0 ? '#ff4d4f' : '#52c41a', fontSize: 18 }} />
                  </Col>
                  <Col xs={24} sm={8}>
                    <Statistic title="فواتير غير مسددة" value={orders.filter(o => o.status !== 'paid').length}
                      valueStyle={{ color: '#ff4d4f', fontSize: 18 }} />
                  </Col>
                </Row>
                <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                  <Select allowClear placeholder="فلتر: المورد" value={filterSupplier} onChange={setFilterSupplier}
                    style={{ width: 200 }} showSearch filterOption={(i, o) => o.children.toLowerCase().includes(i.toLowerCase())}>
                    {suppliers.map(s => <Option key={s.id} value={s.id}>{s.name}</Option>)}
                  </Select>
                  <Select allowClear placeholder="فلتر: الحالة" value={filterStatus} onChange={setFilterStatus} style={{ width: 150 }}>
                    <Option value="unpaid">غير مسددة</Option>
                    <Option value="partial">جزئية</Option>
                    <Option value="paid">مسددة</Option>
                  </Select>
                  <Button icon={<ReloadOutlined />} onClick={loadOrders} loading={historyLoading}>تحديث</Button>
                </div>
                <Table
                  columns={historyColumns}
                  dataSource={orders}
                  rowKey="id"
                  loading={historyLoading}
                  pagination={{ pageSize: 10 }}
                  locale={{ emptyText: 'لا توجد فواتير شراء' }}
                  rowClassName={r => r.status !== 'paid' ? 'ant-table-row-highlight' : ''}
                />
              </Card>
            )
          }
        ]}
      />

      {/* Product Picker Modal */}
      <Modal
        title="اختيار منتج"
        open={pickerVisible}
        onCancel={() => { setPickerVisible(false); setPickerSearch(''); }}
        footer={null}
        width={520}
      >
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <Input
            placeholder="بحث في المنتجات..."
            prefix={<SearchOutlined />}
            value={pickerSearch}
            onChange={e => setPickerSearch(e.target.value)}
            style={{ flex: 1 }}
            autoFocus
          />
          <Button
            type="primary"
            icon={<AppstoreAddOutlined />}
            onClick={handleOpenNewProduct}
            style={{ backgroundColor: '#CD853F', borderColor: '#CD853F', whiteSpace: 'nowrap' }}
          >
            منتج جديد
          </Button>
        </div>
        <div style={{ maxHeight: 400, overflowY: 'auto' }}>
          {filteredPickerProducts.length === 0
            ? (
              <div style={{ textAlign: 'center', color: '#999', padding: 24 }}>
                <div style={{ marginBottom: 12 }}>لا توجد نتائج</div>
                <Button icon={<AppstoreAddOutlined />} onClick={handleOpenNewProduct}
                  style={{ backgroundColor: '#CD853F', borderColor: '#CD853F', color: '#fff' }}>
                  إضافة "{pickerSearch}" كمنتج جديد
                </Button>
              </div>
            )
            : filteredPickerProducts.map(p => {
              const isLow = p.stock <= (p.min_stock ?? 5);
              return (
              <div key={p.id} onClick={() => addProductToOrder(p)} style={{
                padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid #2a1f1a',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                background: isLow ? 'rgba(255,77,79,0.07)' : 'transparent'
              }}
                onMouseEnter={e => e.currentTarget.style.background = '#3a2a20'}
                onMouseLeave={e => e.currentTarget.style.background = isLow ? 'rgba(255,77,79,0.07)' : 'transparent'}>
                <div>
                  <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                    {p.name_ar}
                    {isLow && <Tag color="error" style={{ fontSize: 11, padding: '0 4px', lineHeight: '18px' }}>مخزون ناقص</Tag>}
                  </div>
                  <div style={{ color: isLow ? '#ff7875' : '#999', fontSize: 12 }}>مخزون: {p.stock} {p.min_stock != null ? `| الحد الأدنى: ${p.min_stock}` : ''} | آخر تكلفة: {p.cost} جنيه</div>
                </div>
                <Button type="link" icon={<PlusOutlined />}>إضافة</Button>
              </div>
            );})}
        </div>
      </Modal>

      {/* New Product Creation Modal */}
      <Modal
        title={<span><AppstoreAddOutlined style={{ marginLeft: 8 }} />إضافة منتج جديد</span>}
        open={newProductModal}
        onCancel={() => setNewProductModal(false)}
        onOk={() => newProductForm.submit()}
        confirmLoading={newProductLoading}
        okText="حفظ المنتج"
        cancelText="إلغاء"
        width={500}
        destroyOnClose
      >
        <Form form={newProductForm} layout="vertical" onFinish={handleSaveNewProduct} style={{ paddingTop: 12 }}>
          <Form.Item name="name_ar" label="اسم المنتج (عربي)" rules={[{ required: true, message: 'أدخل اسم المنتج' }]}>
            <Input placeholder="مثال: كريم شعر" autoFocus />
          </Form.Item>
          <Form.Item name="name_en" label="اسم المنتج (إنجليزي)">
            <Input placeholder="Hair Cream (اختياري)" />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="price" label="سعر البيع (جنيه)" rules={[{ required: true, message: 'أدخل سعر البيع' }]}>
                <InputNumber min={0} style={{ width: '100%' }} placeholder="0" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="cost" label="سعر الشراء (جنيه)" initialValue={0}>
                <InputNumber min={0} style={{ width: '100%' }} placeholder="0" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="min_stock" label="الحد الأدنى للمخزون" initialValue={5}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="category" label="الفئة" initialValue="general">
                <Input placeholder="hair_care, tools, general..." />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="barcode" label="الباركود (اختياري)">
            <Input placeholder="أدخل الباركود إن وُجد" />
          </Form.Item>
          <div style={{ color: '#fa8c16', fontSize: 12, marginTop: -8 }}>
            ملاحظة: المخزون الأولي = 0 وسيُضاف تلقائياً من كمية هذه الفاتورة عند الحفظ.
          </div>
        </Form>
      </Modal>

      {/* Order Detail Modal */}
      <Modal
        title={`تفاصيل فاتورة الشراء — ${detailOrder?.order_number}`}
        open={detailModal}
        onCancel={() => setDetailModal(false)}
        width={700}
        footer={[
          <Button key="print" icon={<PrinterOutlined />} onClick={() => handlePrint(detailOrder, detailItems)}>طباعة</Button>,
          detailOrder?.status !== 'paid' && (
            <Button key="pay" type="primary" icon={<DollarOutlined />}
              style={{ backgroundColor: '#52c41a', borderColor: '#52c41a' }}
              onClick={() => { setDetailModal(false); handleOpenPay(detailOrder); }}>
              تسجيل دفعة
            </Button>
          ),
          <Button key="close" onClick={() => setDetailModal(false)}>إغلاق</Button>
        ]}
      >
        {detailOrder && (
          <>
            <Descriptions bordered size="small" column={2} style={{ marginBottom: 16 }}>
              <Descriptions.Item label="رقم الفاتورة">{detailOrder.order_number}</Descriptions.Item>
              <Descriptions.Item label="المورد">{detailOrder.supplier_name}</Descriptions.Item>
              <Descriptions.Item label="التاريخ">{dayjs(detailOrder.created_at).format('YYYY/MM/DD HH:mm')}</Descriptions.Item>
              <Descriptions.Item label="الحالة">
                <Tag color={statusColor[detailOrder.status]}>{statusLabel[detailOrder.status]}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="الإجمالي">{(detailOrder.total_amount || 0).toFixed(2)} جنيه</Descriptions.Item>
              <Descriptions.Item label="المدفوع">
                <span style={{ color: '#52c41a', fontWeight: 600 }}>{(detailOrder.paid_amount || 0).toFixed(2)} جنيه</span>
              </Descriptions.Item>
              <Descriptions.Item label="المتبقي" span={2}>
                <span style={{ color: detailOrder.remaining_amount > 0 ? '#ff4d4f' : '#52c41a', fontWeight: 700 }}>
                  {(detailOrder.remaining_amount || 0).toFixed(2)} جنيه
                </span>
              </Descriptions.Item>
              {detailOrder.notes && <Descriptions.Item label="ملاحظات" span={2}>{detailOrder.notes}</Descriptions.Item>}
            </Descriptions>
            <Table
              dataSource={detailItems}
              rowKey="id"
              size="small"
              pagination={false}
              columns={[
                { title: 'المنتج', dataIndex: 'product_name_ar', key: 'product_name_ar' },
                { title: 'الكمية', dataIndex: 'quantity', key: 'quantity' },
                { title: 'سعر الشراء', dataIndex: 'unit_cost', key: 'unit_cost', render: v => `${(v || 0).toFixed(2)} جنيه` },
                { title: 'الإجمالي', dataIndex: 'total_cost', key: 'total_cost', render: v => `${(v || 0).toFixed(2)} جنيه` }
              ]}
              summary={data => (
                <Table.Summary.Row>
                  <Table.Summary.Cell colSpan={3}><strong>الإجمالي</strong></Table.Summary.Cell>
                  <Table.Summary.Cell><strong>{data.reduce((s, i) => s + (i.total_cost || 0), 0).toFixed(2)} جنيه</strong></Table.Summary.Cell>
                </Table.Summary.Row>
              )}
            />
          </>
        )}
      </Modal>

      {/* Payment Modal */}
      <Modal
        title={`تسجيل دفعة — ${payOrder?.order_number}`}
        open={payModal}
        onCancel={() => setPayModal(false)}
        onOk={handleConfirmPay}
        confirmLoading={payLoading}
        okText="تسجيل الدفعة"
        cancelText="إلغاء"
        okButtonProps={{ style: { backgroundColor: '#52c41a', borderColor: '#52c41a' } }}
      >
        {payOrder && (
          <div style={{ paddingTop: 12 }}>
            <p style={{ marginBottom: 8 }}>المورد: <strong>{payOrder.supplier_name}</strong></p>
            <p style={{ marginBottom: 8 }}>إجمالي الفاتورة: <strong>{(payOrder.total_amount || 0).toFixed(2)} جنيه</strong></p>
            <p style={{ marginBottom: 12 }}>المتبقي: <strong style={{ color: '#ff4d4f' }}>{(payOrder.remaining_amount || 0).toFixed(2)} جنيه</strong></p>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', marginBottom: 6 }}>المبلغ المدفوع</label>
              <InputNumber
                value={payAmount}
                onChange={setPayAmount}
                min={0.01}
                max={payOrder.remaining_amount}
                style={{ width: '100%' }}
                size="large"
                autoFocus
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', marginBottom: 6 }}>طريقة الدفع</label>
              <Select value={payMethod} onChange={setPayMethod} style={{ width: '100%' }}>
                <Option value="cash">نقدي</Option>
                <Option value="bank">تحويل بنكي</Option>
                <Option value="check">شيك</Option>
              </Select>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 6 }}>ملاحظة (اختياري)</label>
              <Input value={payNotes} onChange={e => setPayNotes(e.target.value)} placeholder="مثال: شيك رقم 1234" />
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Purchase Order Modal */}
      <Modal
        title={`تعديل فاتورة الشراء — ${editOrderRecord?.order_number || ''}`}
        open={editOrderModal}
        onCancel={() => setEditOrderModal(false)}
        width={720}
        footer={[
          <Button key="cancel" onClick={() => setEditOrderModal(false)}>إلغاء</Button>,
          <Button key="save" type="primary" loading={editOrderSaving} onClick={handleSaveEditOrder}
            style={{ backgroundColor: '#CD853F', borderColor: '#CD853F' }}>
            حفظ التعديلات
          </Button>
        ]}
      >
        {editOrderRecord && (
          <div dir="rtl">
            <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 600 }}>المنتجات</span>
              <Button size="small" icon={<PlusOutlined />} onClick={() => setEditPickerVisible(true)}>إضافة منتج</Button>
            </div>
            <Table
              size="small"
              rowKey={(r, i) => r.product_id ?? i}
              pagination={false}
              dataSource={editOrderItems}
              columns={[
                { title: 'المنتج', dataIndex: 'product_name_ar', key: 'name' },
                {
                  title: 'الكمية', key: 'qty', width: 100,
                  render: (_, r, i) => (
                    <InputNumber min={1} size="small" value={r.quantity} style={{ width: '100%' }}
                      onChange={val => updateEditOrderItem(i, 'quantity', val)} />
                  )
                },
                {
                  title: 'سعر الشراء', key: 'cost', width: 130,
                  render: (_, r, i) => (
                    <InputNumber min={0} size="small" value={r.unit_cost} style={{ width: '100%' }}
                      onChange={val => updateEditOrderItem(i, 'unit_cost', val)} />
                  )
                },
                {
                  title: 'الإجمالي', key: 'total',
                  render: (_, r) => `${((r.quantity || 0) * (r.unit_cost || 0)).toFixed(2)} جنيه`
                },
                {
                  title: '', key: 'del', width: 40,
                  render: (_, r, i) => <Button danger size="small" icon={<DeleteOutlined />} onClick={() => removeEditOrderItem(i)} />
                }
              ]}
            />
            <Divider />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ fontWeight: 600 }}>إجمالي الفاتورة الجديد:</span>
              <Tag color="gold" style={{ fontSize: 14 }}>{editOrderTotal.toFixed(2)} جنيه</Tag>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 4 }}>ملاحظات:</label>
              <Input.TextArea rows={2} value={editOrderNotes} onChange={e => setEditOrderNotes(e.target.value)} />
            </div>
          </div>
        )}
      </Modal>

      {/* Product Picker for Edit Order */}
      <Modal
        title="اختر منتجاً"
        open={editPickerVisible}
        onCancel={() => { setEditPickerVisible(false); setEditPickerSearch(''); }}
        footer={null}
        width={480}
      >
        <Input
          placeholder="بحث عن منتج..."
          value={editPickerSearch}
          onChange={e => setEditPickerSearch(e.target.value)}
          prefix={<SearchOutlined />}
          style={{ marginBottom: 8 }}
          autoFocus
        />
        <div style={{ maxHeight: 350, overflowY: 'auto' }}>
          {filteredEditPickerProducts.map(p => {
            const isLow = p.stock <= (p.min_stock ?? 5);
            return (
            <div key={p.id} onClick={() => addProductToEditOrder(p)} style={{
              padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #2a1f1a',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              background: isLow ? 'rgba(255,77,79,0.07)' : 'transparent'
            }}
              onMouseEnter={e => e.currentTarget.style.background = '#3a2a20'}
              onMouseLeave={e => e.currentTarget.style.background = isLow ? 'rgba(255,77,79,0.07)' : 'transparent'}
            >
              <div>
                <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                  {p.name_ar}
                  {isLow && <Tag color="error" style={{ fontSize: 11, padding: '0 4px', lineHeight: '18px' }}>مخزون ناقص</Tag>}
                </div>
                <span style={{ color: isLow ? '#ff7875' : '#999', fontSize: 12 }}>مخزون: {p.stock} {p.min_stock != null ? `| الحد الأدنى: ${p.min_stock}` : ''} | تكلفة: {(p.cost || 0).toFixed(2)}</span>
              </div>
            </div>
          );})}
          {filteredEditPickerProducts.length === 0 && (
            <div style={{ textAlign: 'center', color: '#999', padding: 24 }}>لا توجد نتائج</div>
          )}
        </div>
      </Modal>

      {PasswordModal}

      <PrintPreviewModal
        html={localPreviewHtml}
        onPrint={confirmLocalPrint}
        onClose={() => setLocalPreviewHtml(null)}
        printing={false}
      />
    </div>
  );
};

export default PurchaseOrders;
