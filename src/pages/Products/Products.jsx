import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Table, Button, Modal, Form, Input, InputNumber, Tag, Descriptions, Tooltip, Space } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, WarningOutlined, PlusCircleOutlined, HistoryOutlined, DownloadOutlined, SearchOutlined, RiseOutlined } from '@ant-design/icons';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';
import { usePasswordConfirm } from '../../hooks/usePasswordConfirm';

const Products = () => {
  const { t } = useTranslation();
  const [products, setProducts] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [stockInModal, setStockInModal] = useState(false);
  const [stockInProduct, setStockInProduct] = useState(null);
  const [stockInQty, setStockInQty] = useState(1);
  const [stockInCost, setStockInCost] = useState(0);
  const [stockInNote, setStockInNote] = useState('');
  const [stockInLoading, setStockInLoading] = useState(false);
  const [bulkMinStockModal, setBulkMinStockModal] = useState(false);
  const [bulkMinStockValue, setBulkMinStockValue] = useState(5);
  const [movementsModal, setMovementsModal] = useState(false);
  const [movementsProduct, setMovementsProduct] = useState(null);
  const [movements, setMovements] = useState([]);
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [priceHistoryModal, setPriceHistoryModal] = useState(false);
  const [priceHistoryProduct, setPriceHistoryProduct] = useState(null);
  const [priceHistory, setPriceHistory] = useState([]);
  const [priceHistoryLoading, setPriceHistoryLoading] = useState(false);
  const [form] = Form.useForm();
  const { confirmWithPassword, PasswordModal } = usePasswordConfirm();
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);

  useEffect(() => {
    loadProducts();
  }, []);

  const loadProducts = async () => {
    try {
      setLoading(true);
      const result = await window.electronAPI.db.query(
        'SELECT * FROM products WHERE is_active = 1 ORDER BY name_ar'
      );

      if (result.success) {
        setProducts(result.data || []);
      }
    } catch (error) {
      console.error('Error loading products:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = () => {
    setEditingProduct(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (product) => {
    confirmWithPassword(() => {
      setEditingProduct(product);
      form.setFieldsValue(product);
      setModalVisible(true);
    });
  };

  const handleDelete = (id) => {
    confirmWithPassword(async () => {
      try {
        await window.electronAPI.db.run(
          'UPDATE products SET is_active = 0 WHERE id = ?',
          [id]
        );
        toast.success(t('messages.deleteSuccess'));
        loadProducts();
      } catch (error) {
        console.error('Error deleting product:', error);
        toast.error(t('common.error'));
      }
    });
  };

  const handleDeleteSelected = () => {
    if (selectedRowKeys.length === 0) return;
    confirmWithPassword(async () => {
      try {
        for (const id of selectedRowKeys) {
          await window.electronAPI.db.run('UPDATE products SET is_active = 0 WHERE id = ?', [id]);
        }
        toast.success(`تم حذف ${selectedRowKeys.length} منتج`);
        setSelectedRowKeys([]);
        loadProducts();
      } catch (error) {
        toast.error(t('common.error'));
      }
    });
  };

  const handleOpenStockIn = (product) => {
    setStockInProduct(product);
    setStockInQty(1);
    setStockInCost(product.cost || 0);
    setStockInNote('');
    setStockInModal(true);
  };

  const handleConfirmStockIn = async () => {
    if (!stockInQty || stockInQty <= 0) { toast.error('ادخل كمية صحيحة'); return; }
    try {
      setStockInLoading(true);
      await window.electronAPI.db.run(
        'UPDATE products SET stock = stock + ?, cost = ? WHERE id = ?',
        [stockInQty, stockInCost, stockInProduct.id]
      );
      
      const noteWithCost = `السعر: ${stockInCost} جنيه${stockInNote ? ' | ' + stockInNote : ''}`;
      
      await window.electronAPI.db.run(
        `INSERT INTO stock_movements (product_id, movement_type, quantity, reference_type, notes) VALUES (?,?,?,?,?)`,
        [stockInProduct.id, 'in', stockInQty, 'manual', noteWithCost]
      );
      toast.success(`تم إضافة ${stockInQty} وحدة لـ "${stockInProduct.name_ar}"`);
      setStockInModal(false);
      loadProducts();
    } catch (err) {
      toast.error(t('common.error'));
    } finally {
      setStockInLoading(false);
    }
  };

  const handleConfirmBulkMinStock = async () => {
    if (bulkMinStockValue === null || bulkMinStockValue < 0) {
      toast.error('ادخل قيمة صحيحة');
      return;
    }
    confirmWithPassword(async () => {
      try {
        setLoading(true);
        await window.electronAPI.db.run(
          'UPDATE products SET min_stock = ?',
          [bulkMinStockValue]
        );
        toast.success(`تم تحديث الحد الأدنى لجميع المنتجات إلى ${bulkMinStockValue} بنجاح`);
        setBulkMinStockModal(false);
        loadProducts();
      } catch (err) {
        toast.error(t('common.error'));
      } finally {
        setLoading(false);
      }
    });
  };

  const handleViewMovements = async (product) => {
    setMovementsProduct(product);
    setMovementsModal(true);
    setMovementsLoading(true);
    try {
      const res = await window.electronAPI.db.query(
        `SELECT sm.*, sm.supplier_name, sm.purchase_order_id,
                po.order_number
         FROM stock_movements sm
         LEFT JOIN purchase_orders po ON sm.purchase_order_id = po.id
         WHERE sm.product_id = ? ORDER BY sm.id DESC LIMIT 100`,
        [product.id]
      );
      setMovements(res.data || []);
    } catch (err) {
      toast.error(t('common.error'));
    } finally {
      setMovementsLoading(false);
    }
  };

  const handleViewPriceHistory = async (product) => {
    setPriceHistoryProduct(product);
    setPriceHistoryModal(true);
    setPriceHistoryLoading(true);
    try {
      const res = await window.electronAPI.db.query(
        `SELECT * FROM product_price_history WHERE product_id = ? ORDER BY id DESC LIMIT 100`,
        [product.id]
      );
      setPriceHistory(res.data || []);
    } catch (err) {
      toast.error(t('common.error'));
    } finally {
      setPriceHistoryLoading(false);
    }
  };

  const handleSubmit = async (values) => {
    try {
      setLoading(true);

      if (editingProduct) {
        // Track price/cost changes
        const oldCost = editingProduct.cost || 0;
        const oldPrice = editingProduct.price || 0;
        const newCost = values.cost || 0;
        const newPrice = values.price || 0;
        if (oldCost !== newCost || oldPrice !== newPrice) {
          try {
            await window.electronAPI.db.run(
              `INSERT INTO product_price_history (product_id, old_cost, new_cost, old_price, new_price, changed_by, notes)
               VALUES (?, ?, ?, ?, ?, 'manual', ?)`,
              [editingProduct.id, oldCost, newCost, oldPrice, newPrice, 'تعديل يدوي من صفحة المنتجات']
            );
          } catch(e) {}
        }
        await window.electronAPI.db.run(
          `UPDATE products 
           SET name_ar = ?, name_en = ?, price = ?, cost = ?, stock = ?, min_stock = ?, category = ?, barcode = ?
           WHERE id = ?`,
          [
            values.name_ar,
            values.name_en || '',
            values.price,
            values.cost || 0,
            values.stock,
            values.min_stock,
            values.category || 'general',
            values.barcode || '',
            editingProduct.id
          ]
        );
      } else {
        await window.electronAPI.db.run(
          `INSERT INTO products (name_ar, name_en, price, cost, stock, min_stock, category, barcode)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            values.name_ar,
            values.name_en || '',
            values.price,
            values.cost || 0,
            values.stock,
            values.min_stock,
            values.category || 'general',
            values.barcode || ''
          ]
        );
      }

      toast.success(t('messages.saveSuccess'));
      setModalVisible(false);
      form.resetFields();
      loadProducts();
    } catch (error) {
      console.error('Error saving product:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const columns = [
    {
      title: '#',
      key: 'index',
      width: 60,
      render: (_, record) => filteredProducts.findIndex(p => p.id === record.id) + 1,
    },
    {
      title: t('products.productName'),
      key: 'name',
      render: (_, record) => (
        <div>
          <div className="font-semibold">{record.name_ar}</div>
          <div className="text-text-muted text-sm">{record.name_en}</div>
        </div>
      )
    },
    {
      title: t('common.price'),
      dataIndex: 'price',
      key: 'price',
      render: (price) => `${price} جنيه`
    },
    {
      title: t('products.stock'),
      key: 'stock',
      render: (_, record) => {
        const isLow = record.stock <= record.min_stock;
        return (
          <div className="flex items-center gap-2">
            <span className={isLow ? 'text-error font-bold' : ''}>
              {record.stock}
            </span>
            {isLow && <WarningOutlined className="text-error" />}
          </div>
        );
      }
    },
    {
      title: t('products.minStock'),
      dataIndex: 'min_stock',
      key: 'min_stock'
    },
    {
      title: t('common.status'),
      key: 'status',
      render: (_, record) => {
        const isLow = record.stock <= record.min_stock;
        return (
          <Tag color={isLow ? 'error' : 'success'}>
            {isLow ? t('products.lowStockAlert') : t('common.active')}
          </Tag>
        );
      }
    },
    {
      title: t('common.actions'),
      key: 'actions',
      render: (_, record) => (
        <div className="flex gap-1 flex-wrap">
          <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)} size="small">{t('common.edit')}</Button>
          <Button type="link" icon={<PlusCircleOutlined />} onClick={() => handleOpenStockIn(record)} size="small" style={{ color: '#52c41a' }}>وارد</Button>
          <Button type="link" icon={<HistoryOutlined />} onClick={() => handleViewMovements(record)} size="small" style={{ color: '#1890ff' }}>حركات</Button>
          <Button type="link" icon={<RiseOutlined />} onClick={() => handleViewPriceHistory(record)} size="small" style={{ color: '#fa8c16' }}>أسعار</Button>
          <Button type="link" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record.id)} size="small">{t('common.delete')}</Button>
        </div>
      )
    }
  ];

  const lowStockCount = products.filter(p => p.stock <= p.min_stock).length;
  
  const filteredProducts = products
    .filter(p => !searchText || (p.name_ar && p.name_ar.toLowerCase().includes(searchText.toLowerCase())) || (p.name_en && p.name_en.toLowerCase().includes(searchText.toLowerCase())))
    .sort((a, b) => (b.stock || 0) - (a.stock || 0));

  return (
    <div className="space-y-4">
      {lowStockCount > 0 && (
        <Card className="border-warning">
          <div className="flex items-center gap-4">
            <WarningOutlined className="text-4xl text-warning" />
            <div>
              <h3 className="text-lg font-semibold text-warning">
                {t('products.lowStockAlert')}
              </h3>
              <p className="text-text-secondary">
                {lowStockCount} {t('products.title')}
              </p>
            </div>
          </div>
        </Card>
      )}

      <Card>
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold">{t('products.title')}</h2>
          <div className="flex gap-2">
            <Input
              placeholder={t('common.search') || "بحث..."}
              prefix={<SearchOutlined />}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ width: 250 }}
            />
            {selectedRowKeys.length > 0 && (
              <Button danger icon={<DeleteOutlined />} onClick={handleDeleteSelected}>
                حذف {selectedRowKeys.length} محدد
              </Button>
            )}
            <Button
              icon={<EditOutlined />}
              onClick={() => {
                setBulkMinStockValue(5);
                setBulkMinStockModal(true);
              }}
            >
              تحديد الحد الأدنى للكل
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleAdd}
            >
              {t('products.addProduct')}
            </Button>
          </div>
        </div>

        <Table
          columns={columns}
          dataSource={filteredProducts}
          rowKey="id"
          loading={loading}
          pagination={{ pageSize: 10 }}
          rowSelection={{
            selectedRowKeys,
            onChange: keys => setSelectedRowKeys(keys),
          }}
        />
      </Card>

      <Modal
        title={editingProduct ? t('products.editProduct') : t('products.addProduct')}
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        onOk={() => form.submit()}
        confirmLoading={loading}
        width={600}
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Form.Item name="name_ar" label={t('services.serviceNameAr')} rules={[{ required: true, message: t('messages.requiredField') }]}>
            <Input />
          </Form.Item>
          <Form.Item name="name_en" label={t('services.serviceNameEn')}>
            <Input />
          </Form.Item>
          <div className="grid grid-cols-2 gap-4">
            <Form.Item name="price" label={t('common.price')} rules={[{ required: true, message: t('messages.requiredField') }]}>
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="cost" label={t('products.cost')} initialValue={0}>
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Form.Item name="stock" label={t('products.stock')} rules={[{ required: true, message: t('messages.requiredField') }]}>
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="min_stock" label={t('products.minStock')} rules={[{ required: true, message: t('messages.requiredField') }]} initialValue={5}>
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <Form.Item name="category" label={t('services.category')}>
            <Input placeholder="hair_care, tools, etc." />
          </Form.Item>
          <Form.Item name="barcode" label={t('products.barcode')}>
            <Input />
          </Form.Item>
        </Form>
      </Modal>

      {/* Stock In Modal */}
      <Modal
        title={`إضافة وارد — ${stockInProduct?.name_ar}`}
        open={stockInModal}
        onCancel={() => setStockInModal(false)}
        onOk={handleConfirmStockIn}
        confirmLoading={stockInLoading}
        okText="إضافة"
        cancelText="إلغاء"
      >
        <div dir="rtl" style={{ paddingTop: 12 }}>
          <p style={{ marginBottom: 8 }}>المخزون الحالي: <strong style={{ color: '#52c41a' }}>{stockInProduct?.stock}</strong></p>
          
          <p style={{ marginBottom: 8 }}>الكمية الواردة:</p>
          <InputNumber value={stockInQty} onChange={setStockInQty} min={1} style={{ width: '100%', marginBottom: 12 }} size="large" autoFocus />
          
          <p style={{ marginBottom: 8 }}>سعر الشراء للقطعة (اختياري لتحديث التكلفة):</p>
          <InputNumber value={stockInCost} onChange={setStockInCost} min={0} style={{ width: '100%', marginBottom: 12 }} size="large" />

          <p style={{ marginBottom: 8 }}>ملاحظة (اختياري):</p>
          <Input value={stockInNote} onChange={e => setStockInNote(e.target.value)} placeholder="مثال: شراء من المورد" />
        </div>
      </Modal>

      {/* Movements History Modal */}
      <Modal
        title={`حركات المخزون — ${movementsProduct?.name_ar}`}
        open={movementsModal}
        onCancel={() => setMovementsModal(false)}
        footer={null}
        width={800}
      >
        <Table
          dataSource={movements}
          loading={movementsLoading}
          rowKey="id"
          pagination={{ pageSize: 10 }}
          size="small"
          columns={[
            {
              title: 'النوع',
              dataIndex: 'movement_type',
              render: t => t === 'in' ? <Tag color="success">وارد</Tag> : <Tag color="error">صادر</Tag>
            },
            { title: 'الكمية', dataIndex: 'quantity' },
            {
              title: 'المورد',
              dataIndex: 'supplier_name',
              render: v => v ? <Tag color="blue">{v}</Tag> : '—'
            },
            {
              title: 'رقم فاتورة الشراء',
              dataIndex: 'order_number',
              render: v => v ? <span style={{ fontFamily: 'monospace', color: '#CD853F' }}>{v}</span> : '—'
            },
            { title: 'المرجع', dataIndex: 'reference_type', render: v => ({ manual: 'يدوي', purchase_order: 'فاتورة شراء', invoice: 'فاتورة بيع' }[v] || v || '—') },
            { title: 'الملاحظة', dataIndex: 'notes', render: v => v || '—' },
            { title: 'التاريخ', dataIndex: 'created_at', render: v => dayjs(v).format('YYYY/MM/DD HH:mm') }
          ]}
        />
      </Modal>

      {/* Bulk Min Stock Modal */}
      <Modal
        title="تحديد الحد الأدنى للمخزون لجميع المنتجات"
        open={bulkMinStockModal}
        onCancel={() => setBulkMinStockModal(false)}
        onOk={handleConfirmBulkMinStock}
        okText="تأكيد"
        cancelText="إلغاء"
      >
        <div style={{ padding: '20px 0' }}>
          <p style={{ marginBottom: 12 }}>أدخل قيمة الحد الأدنى التي سيتم تطبيقها على جميع المنتجات دفعة واحدة:</p>
          <InputNumber
            value={bulkMinStockValue}
            onChange={setBulkMinStockValue}
            min={0}
            style={{ width: '100%' }}
            size="large"
            autoFocus
          />
        </div>
      </Modal>

      {/* Price History Modal */}
      <Modal
        title={`تاريخ أسعار الشراء والبيع — ${priceHistoryProduct?.name_ar}`}
        open={priceHistoryModal}
        onCancel={() => setPriceHistoryModal(false)}
        footer={null}
        width={750}
      >
        <Table
          dataSource={priceHistory}
          loading={priceHistoryLoading}
          rowKey="id"
          pagination={{ pageSize: 10 }}
          size="small"
          locale={{ emptyText: 'لا يوجد تاريخ أسعار لهذا المنتج حتى الآن' }}
          columns={[
            {
              title: 'نوع التغيير',
              dataIndex: 'changed_by',
              render: v => ({
                manual: <Tag color="blue">تعديل يدوي</Tag>,
                purchase_order: <Tag color="green">فاتورة شراء</Tag>
              }[v] || <Tag>{v}</Tag>)
            },
            {
              title: 'تكلفة الشراء',
              key: 'cost_change',
              render: (_, r) => (
                <span>
                  <span style={{ color: '#ff4d4f', textDecoration: 'line-through', marginLeft: 6 }}>{r.old_cost ?? '—'}</span>
                  →
                  <span style={{ color: '#52c41a', marginRight: 6 }}>{r.new_cost ?? '—'}</span>
                  {r.old_cost !== null && r.new_cost !== null && r.old_cost !== r.new_cost && (
                    <Tag color={r.new_cost > r.old_cost ? 'red' : 'green'} style={{ fontSize: 11 }}>
                      {r.new_cost > r.old_cost ? '↑' : '↓'} {Math.abs(r.new_cost - r.old_cost).toFixed(2)}
                    </Tag>
                  )}
                </span>
              )
            },
            {
              title: 'سعر البيع',
              key: 'price_change',
              render: (_, r) => (
                r.old_price !== r.new_price ? (
                  <span>
                    <span style={{ color: '#ff4d4f', textDecoration: 'line-through', marginLeft: 6 }}>{r.old_price ?? '—'}</span>
                    →
                    <span style={{ color: '#52c41a', marginRight: 6 }}>{r.new_price ?? '—'}</span>
                  </span>
                ) : <span style={{ color: '#999' }}>لم يتغير</span>
              )
            },
            { title: 'ملاحظة', dataIndex: 'notes', render: v => v || '—' },
            { title: 'التاريخ', dataIndex: 'created_at', render: v => dayjs(v).format('YYYY/MM/DD HH:mm') }
          ]}
        />
      </Modal>

      {PasswordModal}
    </div>
  );
};

export default Products;
