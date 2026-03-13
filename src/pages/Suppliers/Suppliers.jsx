import React, { useEffect, useState } from 'react';
import { Card, Table, Button, Modal, Form, Input, Tag, Space, Statistic, Row, Col, Tooltip, Descriptions } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, SearchOutlined, ShopOutlined, DollarOutlined, FileTextOutlined, HistoryOutlined } from '@ant-design/icons';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { usePasswordConfirm } from '../../hooks/usePasswordConfirm';

const Suppliers = () => {
  const navigate = useNavigate();
  const [suppliers, setSuppliers] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [transactionsModal, setTransactionsModal] = useState(false);
  const [transactionsSupplier, setTransactionsSupplier] = useState(null);
  const [transactions, setTransactions] = useState({ orders: [], payments: [] });
  const [transactionsLoading, setTransactionsLoading] = useState(false);
  const [form] = Form.useForm();
  const { confirmWithPassword, PasswordModal } = usePasswordConfirm();

  useEffect(() => {
    loadSuppliers();
  }, []);

  const loadSuppliers = async () => {
    try {
      setLoading(true);
      const result = await window.electronAPI.db.query(
        `SELECT s.*,
          COALESCE((SELECT SUM(remaining_amount) FROM purchase_orders WHERE supplier_id = s.id AND status != 'paid'), 0) as total_due,
          COALESCE((SELECT SUM(total_amount) FROM purchase_orders WHERE supplier_id = s.id), 0) as total_purchases,
          COALESCE((SELECT SUM(paid_amount) FROM purchase_orders WHERE supplier_id = s.id), 0) as total_paid,
          (SELECT COUNT(*) FROM purchase_orders WHERE supplier_id = s.id) as orders_count
         FROM suppliers s
         WHERE s.is_active = 1
         ORDER BY s.name`
      );
      if (result.success) setSuppliers(result.data || []);
    } catch (error) {
      toast.error('حدث خطأ أثناء تحميل الموردين');
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = () => {
    setEditingSupplier(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (supplier) => {
    confirmWithPassword(() => {
      setEditingSupplier(supplier);
      form.setFieldsValue(supplier);
      setModalVisible(true);
    });
  };

  const handleDelete = (id) => {
    confirmWithPassword(async () => {
      try {
        await window.electronAPI.db.run('UPDATE suppliers SET is_active = 0 WHERE id = ?', [id]);
        toast.success('تم حذف المورد');
        loadSuppliers();
      } catch (error) {
        toast.error('حدث خطأ أثناء الحذف');
      }
    });
  };

  const handleViewTransactions = async (supplier) => {
    setTransactionsSupplier(supplier);
    setTransactionsModal(true);
    setTransactionsLoading(true);
    try {
      const ordersRes = await window.electronAPI.db.query(
        `SELECT * FROM purchase_orders WHERE supplier_id = ? ORDER BY created_at DESC`,
        [supplier.id]
      );
      const paymentsRes = await window.electronAPI.db.query(
        `SELECT sp.*, po.order_number FROM supplier_payments sp
         LEFT JOIN purchase_orders po ON sp.purchase_order_id = po.id
         WHERE sp.supplier_id = ? ORDER BY sp.created_at DESC`,
        [supplier.id]
      );
      setTransactions({
        orders: ordersRes.data || [],
        payments: paymentsRes.data || []
      });
    } catch (err) {
      toast.error('حدث خطأ أثناء تحميل المعاملات');
    } finally {
      setTransactionsLoading(false);
    }
  };

  const handleSubmit = async (values) => {
    try {
      setLoading(true);
      if (editingSupplier) {
        await window.electronAPI.db.run(
          `UPDATE suppliers SET name = ?, phone = ?, email = ?, address = ?, notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [values.name, values.phone || '', values.email || '', values.address || '', values.notes || '', editingSupplier.id]
        );
      } else {
        await window.electronAPI.db.run(
          `INSERT INTO suppliers (name, phone, email, address, notes) VALUES (?, ?, ?, ?, ?)`,
          [values.name, values.phone || '', values.email || '', values.address || '', values.notes || '']
        );
      }
      toast.success('تم الحفظ بنجاح');
      setModalVisible(false);
      form.resetFields();
      loadSuppliers();
    } catch (error) {
      toast.error('حدث خطأ أثناء الحفظ');
    } finally {
      setLoading(false);
    }
  };

  const filteredSuppliers = suppliers.filter(s =>
    s.name?.includes(searchText) ||
    s.phone?.includes(searchText) ||
    s.email?.includes(searchText)
  );

  const totalDueAll = suppliers.reduce((sum, s) => sum + (s.total_due || 0), 0);
  const totalPurchasesAll = suppliers.reduce((sum, s) => sum + (s.total_purchases || 0), 0);

  const columns = [
    {
      title: '#',
      key: 'index',
      width: 50,
      render: (_, __, idx) => idx + 1
    },
    {
      title: 'اسم المورد',
      dataIndex: 'name',
      key: 'name',
      render: (name) => <span style={{ fontWeight: 600 }}>{name}</span>
    },
    {
      title: 'الهاتف',
      dataIndex: 'phone',
      key: 'phone',
      render: v => v || '—'
    },
    {
      title: 'إجمالي المشتريات',
      dataIndex: 'total_purchases',
      key: 'total_purchases',
      render: v => `${(v || 0).toFixed(2)} جنيه`
    },
    {
      title: 'المدفوع',
      dataIndex: 'total_paid',
      key: 'total_paid',
      render: v => <span style={{ color: '#52c41a' }}>{(v || 0).toFixed(2)} جنيه</span>
    },
    {
      title: 'المستحق',
      dataIndex: 'total_due',
      key: 'total_due',
      render: v => (
        <span style={{ color: v > 0 ? '#ff4d4f' : '#52c41a', fontWeight: v > 0 ? 700 : 400 }}>
          {(v || 0).toFixed(2)} جنيه
          {v > 0 && <Tag color="error" style={{ marginRight: 6 }}>مستحق</Tag>}
        </span>
      )
    },
    {
      title: 'عدد الفواتير',
      dataIndex: 'orders_count',
      key: 'orders_count',
      render: v => v || 0
    },
    {
      title: 'الإجراءات',
      key: 'actions',
      render: (_, record) => (
        <Space>
          <Tooltip title="فواتير الشراء">
            <Button size="small" icon={<FileTextOutlined />} onClick={() => navigate('/suppliers/purchases', { state: { supplierId: record.id, supplierName: record.name } })}>
              فواتير
            </Button>
          </Tooltip>
          <Tooltip title="سجل المعاملات">
            <Button size="small" icon={<HistoryOutlined />} onClick={() => handleViewTransactions(record)} />
          </Tooltip>
          <Tooltip title="تعديل">
            <Button size="small" icon={<EditOutlined />} onClick={() => handleEdit(record)} />
          </Tooltip>
          <Tooltip title="حذف">
            <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record.id)} />
          </Tooltip>
        </Space>
      )
    }
  ];

  const orderStatusColor = { paid: 'success', partial: 'warning', unpaid: 'error' };
  const orderStatusLabel = { paid: 'مسددة', partial: 'جزئية', unpaid: 'غير مسددة' };

  return (
    <div className="space-y-4">
      {/* Summary cards */}
      <Row gutter={16}>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic title="عدد الموردين" value={suppliers.length} prefix={<ShopOutlined />} valueStyle={{ color: '#CD853F' }} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic title="إجمالي المشتريات" value={totalPurchasesAll.toFixed(2)} suffix="جنيه" prefix={<DollarOutlined />} valueStyle={{ color: '#6B8E23' }} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic title="إجمالي المستحق" value={totalDueAll.toFixed(2)} suffix="جنيه" prefix={<DollarOutlined />} valueStyle={{ color: totalDueAll > 0 ? '#ff4d4f' : '#52c41a' }} />
          </Card>
        </Col>
      </Row>

      <Card
        title={<span><ShopOutlined style={{ marginLeft: 8 }} />إدارة الموردين</span>}
        extra={
          <Space>
            <Input
              placeholder="بحث بالاسم أو الهاتف..."
              prefix={<SearchOutlined />}
              value={searchText}
              onChange={e => setSearchText(e.target.value)}
              style={{ width: 220 }}
            />
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
              إضافة مورد
            </Button>
          </Space>
        }
      >
        <Table
          columns={columns}
          dataSource={filteredSuppliers}
          rowKey="id"
          loading={loading}
          pagination={{ pageSize: 10 }}
          locale={{ emptyText: 'لا يوجد موردين' }}
        />
      </Card>

      {/* Add/Edit Modal */}
      <Modal
        title={editingSupplier ? 'تعديل مورد' : 'إضافة مورد جديد'}
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        onOk={() => form.submit()}
        confirmLoading={loading}
        okText="حفظ"
        cancelText="إلغاء"
        width={500}
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit} style={{ paddingTop: 12 }}>
          <Form.Item name="name" label="اسم المورد" rules={[{ required: true, message: 'أدخل اسم المورد' }]}>
            <Input placeholder="اسم الشركة أو الشخص" autoFocus />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="phone" label="الهاتف">
                <Input placeholder="رقم الهاتف" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="email" label="البريد الإلكتروني">
                <Input placeholder="الإيميل (اختياري)" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="address" label="العنوان">
            <Input placeholder="العنوان (اختياري)" />
          </Form.Item>
          <Form.Item name="notes" label="ملاحظات">
            <Input.TextArea rows={2} placeholder="أي ملاحظات إضافية" />
          </Form.Item>
        </Form>
      </Modal>

      {/* Transactions Modal */}
      <Modal
        title={`سجل معاملات — ${transactionsSupplier?.name}`}
        open={transactionsModal}
        onCancel={() => setTransactionsModal(false)}
        footer={null}
        width={800}
      >
        <div style={{ marginBottom: 16 }}>
          <strong>فواتير الشراء:</strong>
          <Table
            dataSource={transactions.orders}
            loading={transactionsLoading}
            rowKey="id"
            size="small"
            pagination={{ pageSize: 5 }}
            style={{ marginTop: 8 }}
            columns={[
              { title: 'رقم الفاتورة', dataIndex: 'order_number', key: 'order_number' },
              { title: 'الإجمالي', dataIndex: 'total_amount', key: 'total_amount', render: v => `${(v||0).toFixed(2)} جنيه` },
              { title: 'المدفوع', dataIndex: 'paid_amount', key: 'paid_amount', render: v => <span style={{ color: '#52c41a' }}>{(v||0).toFixed(2)} جنيه</span> },
              { title: 'المتبقي', dataIndex: 'remaining_amount', key: 'remaining_amount', render: v => <span style={{ color: v > 0 ? '#ff4d4f' : '#52c41a' }}>{(v||0).toFixed(2)} جنيه</span> },
              { title: 'الحالة', dataIndex: 'status', key: 'status', render: s => <Tag color={orderStatusColor[s] || 'default'}>{orderStatusLabel[s] || s}</Tag> },
              { title: 'التاريخ', dataIndex: 'created_at', key: 'created_at', render: v => dayjs(v).format('YYYY/MM/DD') }
            ]}
          />
        </div>
        <div>
          <strong>الدفعات المسددة:</strong>
          <Table
            dataSource={transactions.payments}
            loading={transactionsLoading}
            rowKey="id"
            size="small"
            pagination={{ pageSize: 5 }}
            style={{ marginTop: 8 }}
            columns={[
              { title: 'رقم الفاتورة', dataIndex: 'order_number', key: 'order_number', render: v => v || '—' },
              { title: 'المبلغ', dataIndex: 'amount', key: 'amount', render: v => <span style={{ color: '#52c41a', fontWeight: 600 }}>{(v||0).toFixed(2)} جنيه</span> },
              { title: 'طريقة الدفع', dataIndex: 'payment_method', key: 'payment_method', render: v => ({ cash: 'نقدي', bank: 'تحويل بنكي', check: 'شيك' }[v] || v) },
              { title: 'ملاحظة', dataIndex: 'notes', key: 'notes', render: v => v || '—' },
              { title: 'التاريخ', dataIndex: 'created_at', key: 'created_at', render: v => dayjs(v).format('YYYY/MM/DD HH:mm') }
            ]}
          />
        </div>
      </Modal>

      {PasswordModal}
    </div>
  );
};

export default Suppliers;
