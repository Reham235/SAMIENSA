import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Card, Table, Button, Modal, Form, Input, Descriptions, InputNumber, Tag, DatePicker } from 'antd';
import { PlusOutlined, EyeOutlined, EditOutlined, DeleteOutlined, DollarOutlined, PrinterOutlined, CalendarOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';
import { usePasswordConfirm } from '../../hooks/usePasswordConfirm';
import { usePrintPreview } from '../../hooks/usePrintPreview';
import PrintPreviewModal from '../../components/PrintPreviewModal';

const Customers = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [detailModal, setDetailModal] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerInvoices, setCustomerInvoices] = useState([]);
  const [customerPayments, setCustomerPayments] = useState([]);
  const [invoiceDetailsModal, setInvoiceDetailsModal] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [selectedInvoiceItems, setSelectedInvoiceItems] = useState([]);
  const [balanceModal, setBalanceModal] = useState(false);
  const [collectAmount, setCollectAmount] = useState(0);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [form] = Form.useForm();
  const { confirmWithPassword, PasswordModal } = usePasswordConfirm();
  const { previewHtml, printing, showPreview, confirmPrint, closePreview } = usePrintPreview();

  useEffect(() => {
    loadCustomers();
  }, []);

  const loadCustomers = async () => {
    try {
      setLoading(true);
      const result = await window.electronAPI.db.query(
        `SELECT *, 
         (SELECT COUNT(*) FROM invoices WHERE customer_id = customers.id) as invoice_count,
         (SELECT COALESCE(SUM(balance), 0) FROM invoices WHERE customer_id = customers.id AND balance > 0) as pending_balance
         FROM customers ORDER BY created_at DESC`
      );

      if (result.success) {
        setCustomers(result.data || []);
      }
    } catch (error) {
      console.error('Error loading customers:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const filteredCustomers = customers.filter(c =>
    !searchText ||
    c.name?.toLowerCase().includes(searchText.toLowerCase()) ||
    c.phone?.includes(searchText)
  );

  const handleAdd = () => {
    setEditingCustomer(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (customer) => {
    confirmWithPassword(() => {
      setEditingCustomer(customer);
      form.setFieldsValue({
        ...customer,
        birth_date: customer.birth_date ? dayjs(customer.birth_date) : null
      });
      setModalVisible(true);
    });
  };

  const handleDelete = (customer) => {
    confirmWithPassword(async () => {
      try {
        const result = await window.electronAPI.customer.deleteWithInvoices(customer.id);
        if (result && result.success) {
          toast.success(t('messages.deleteSuccess'));
          loadCustomers();
        } else {
          toast.error(result?.error || t('common.error'));
        }
      } catch (err) {
        toast.error(t('common.error'));
      }
    });
  };

  const handleSubmit = async (values) => {
    try {
      setLoading(true);
      // Check for duplicate name
      const dupCheck = await window.electronAPI.db.query(
        `SELECT id FROM customers WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND id != ?`,
        [values.name, editingCustomer ? editingCustomer.id : -1]
      );
      if (dupCheck.success && dupCheck.data && dupCheck.data.length > 0) {
        toast.error('يوجد عميل بنفس الاسم بالفعل');
        setLoading(false);
        return;
      }
      let result;
      if (editingCustomer) {
        result = await window.electronAPI.db.run(
          `UPDATE customers SET name=?, phone=?, email=?, address=?, notes=?, birth_date=? WHERE id=?`,
          [values.name, values.phone || null, values.email || null, values.address || null, values.notes || null, values.birth_date ? values.birth_date.format('YYYY-MM-DD') : null, editingCustomer.id]
        );
      } else {
        result = await window.electronAPI.db.run(
          `INSERT INTO customers (name, phone, email, address, notes, birth_date) VALUES (?, ?, ?, ?, ?, ?)`,
          [values.name, values.phone || null, values.email || null, values.address || null, values.notes || null, values.birth_date ? values.birth_date.format('YYYY-MM-DD') : null]
        );
      }
      if (result && !result.success) {
        toast.error(result.error || t('common.error'));
        return;
      }
      toast.success(t('messages.saveSuccess'));
      setModalVisible(false);
      form.resetFields();
      setEditingCustomer(null);
      loadCustomers();
    } catch (error) {
      console.error('Error saving customer:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleCollectBalance = (customer) => {
    setSelectedCustomer(customer);
    setCollectAmount(customer.pending_balance || 0);
    setBalanceModal(true);
  };

  const handleConfirmCollect = async () => {
    if (!collectAmount || collectAmount <= 0) {
      toast.error('ادخل مبلغاً صحيحاً');
      return;
    }
    try {
      setBalanceLoading(true);
      // Get pending invoices for this customer ordered by oldest first
      const invoicesRes = await window.electronAPI.db.query(
        `SELECT id, balance FROM invoices WHERE customer_id = ? AND balance > 0 ORDER BY created_at ASC`,
        [selectedCustomer.id]
      );
      let remaining = parseFloat(collectAmount);
      for (const inv of (invoicesRes.data || [])) {
        if (remaining <= 0) break;
        const pay = Math.min(remaining, inv.balance);
        const newBalance = parseFloat((inv.balance - pay).toFixed(2));
        const newStatus = newBalance === 0 ? 'completed' : 'pending';
        await window.electronAPI.db.run(
          `UPDATE invoices SET paid = paid + ?, balance = ?, status = ? WHERE id = ?`,
          [pay, newBalance, newStatus, inv.id]
        );
        await window.electronAPI.db.run(
          `INSERT INTO customer_payments (customer_id, invoice_id, amount, payment_method, notes, created_at) VALUES (?,?,?,?,?, datetime('now','localtime'))`,
          [selectedCustomer.id, inv.id, pay, 'cash', 'تحصيل رصيد']
        );
        remaining = parseFloat((remaining - pay).toFixed(2));
      }
      toast.success('تم تحصيل الرصيد بنجاح');
      setBalanceModal(false);
      loadCustomers();
    } catch (err) {
      console.error(err);
      toast.error('حدث خطأ غير متوقع');
    } finally {
      setBalanceLoading(false);
    }
  };

  const handleViewDetails = async (customer) => {
    try {
      setSelectedCustomer(customer);
      setLoading(true);

      const [invoicesResult, paymentsResult] = await Promise.all([
        window.electronAPI.db.query(
          `SELECT i.*, 
         (SELECT GROUP_CONCAT(DISTINCT employee_name) FROM invoice_items WHERE invoice_id = i.id AND employee_name IS NOT NULL AND employee_name != '') as employee_names
         FROM invoices i
         WHERE i.customer_id = ? 
         ORDER BY i.created_at DESC`,
          [customer.id]
        ),
        window.electronAPI.db.query(
          `SELECT cp.*, i.invoice_number FROM customer_payments cp
           LEFT JOIN invoices i ON cp.invoice_id = i.id
           WHERE cp.customer_id = ?
           ORDER BY cp.created_at DESC`,
          [customer.id]
        )
      ]);

      if (invoicesResult.success) {
        setCustomerInvoices(invoicesResult.data || []);
      }
      setCustomerPayments(paymentsResult.success ? (paymentsResult.data || []) : []);

      setDetailModal(true);
    } catch (error) {
      console.error('Error loading customer details:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleViewInvoiceDetails = async (invoice) => {
    try {
      setLoading(true);
      setSelectedInvoice(invoice);

      const itemsResult = await window.electronAPI.db.query(
        `SELECT * FROM invoice_items WHERE invoice_id = ?`,
        [invoice.id]
      );

      if (itemsResult.success) {
        setSelectedInvoiceItems(itemsResult.data || []);
      }
      setInvoiceDetailsModal(true);
    } catch (error) {
      console.error('Error loading invoice details:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handlePrintInvoice = async (invoiceId) => {
    try {
      await showPreview('invoice', { invoiceId });
    } catch (e) {
      toast.error('حدث خطأ أثناء تحميل المعاينة');
    }
  };

  const handlePrintCustomerRecord = async () => {
    if (!selectedCustomer) return;
    try {
      await showPreview('customerRecord', { customerId: selectedCustomer.id });
    } catch (e) {
      toast.error('حدث خطأ أثناء تحميل المعاينة');
    }
  };

  const handlePrintAllCustomers = async () => {
    try {
      await showPreview('customersList');
    } catch (e) {
      toast.error('حدث خطأ أثناء تحميل المعاينة');
    }
  };

  const columns = [
    {
      title: t('customers.customerName'),
      dataIndex: 'name',
      key: 'name',
      render: (name) => <span className="font-semibold">{name}</span>
    },
    {
      title: t('customers.customerPhone'),
      dataIndex: 'phone',
      key: 'phone'
    },
    {
      title: t('customers.totalVisits'),
      dataIndex: 'invoice_count',
      key: 'invoice_count'
    },
    {
      title: t('customers.totalSpent'),
      dataIndex: 'total_spent',
      key: 'total_spent',
      render: (total) => `${(total || 0).toFixed(2)} جنيه`
    },
    {
      title: t('common.balance'),
      dataIndex: 'pending_balance',
      key: 'pending_balance',
      render: (balance) => (
        <span className={balance > 0 ? 'text-warning font-bold' : ''}>
          {(balance || 0).toFixed(2)} جنيه
        </span>
      )
    },
    {
      title: t('common.actions'),
      key: 'actions',
      render: (_, record) => (
        <div className="flex gap-1 flex-wrap">
          <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewDetails(record)} size="small">عرض</Button>
          <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)} size="small">تعديل</Button>
          {record.pending_balance > 0 && (
            <Button type="link" icon={<DollarOutlined />} onClick={() => handleCollectBalance(record)} size="small" style={{ color: '#CD853F' }}>تحصيل</Button>
          )}
          <Button type="link" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record)} size="small">حذف</Button>
        </div>
      )
    }
  ];

  const handleDeleteInvoice = (invoiceId) => {
    confirmWithPassword(async () => {
      try {
        const result = await window.electronAPI.invoice.delete(invoiceId);
        if (result && result.success) {
          toast.success(t('messages.deleteSuccess', 'تم الحذف بنجاح'));
          // Reload customer specifics
          if (selectedCustomer) {
            handleViewDetails(selectedCustomer); // re-fetch specific details and list
          }
          loadCustomers(); // refresh the main table data
        } else {
          toast.error(result?.error || t('common.error'));
        }
      } catch (err) {
        toast.error(t('common.error'));
      }
    });
  };

  const invoiceColumns = [
    {
      title: t('invoice.invoiceNumber'),
      dataIndex: 'invoice_number',
      key: 'invoice_number'
    },
    {
      title: 'الموظف',
      dataIndex: 'employee_names',
      key: 'employee_names',
      render: (names) => names || '-'
    },
    {
      title: t('common.date'),
      dataIndex: 'created_at',
      key: 'created_at',
      render: (date) => new Date(date).toLocaleDateString('ar-EG')
    },
    {
      title: t('common.total'),
      dataIndex: 'total',
      key: 'total',
      render: (total) => `${total.toFixed(2)} جنيه`
    },
    {
      title: t('common.paid'),
      dataIndex: 'paid',
      key: 'paid',
      render: (paid) => `${paid.toFixed(2)} جنيه`
    },
    {
      title: t('common.balance'),
      dataIndex: 'balance',
      key: 'balance',
      render: (balance) => {
        const displayBalance = balance < 0 ? 0 : balance;
        return (
          <span className={displayBalance > 0 ? 'text-warning' : 'text-success'}>
            {displayBalance.toFixed(2)} جنيه
          </span>
        );
      }
    },
    {
      title: t('common.actions'),
      key: 'actions',
      render: (_, record) => (
        <div className="flex gap-1 flex-wrap">
          <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewInvoiceDetails(record)} size="small">
            {t('common.details', 'تفاصيل')}
          </Button>
          <Button 
            type="link" 
            icon={<EditOutlined />} 
            onClick={() => {
              confirmWithPassword(() => {
                navigate('/invoice', { state: { editInvoice: record } });
              }, 'تعديل الفاتورة');
            }} 
            disabled={record.status === 'cancelled'}
            size="small"
          >
            تعديل
          </Button>
          <Button type="link" danger icon={<DeleteOutlined />} onClick={() => handleDeleteInvoice(record.id)} size="small">
            حذف
          </Button>
        </div>
      )
    }
  ];

  return (
    <div>
      <Card>
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold">{t('customers.title')} ({customers.length})</h2>
          <div className="flex gap-2">
            <Input.Search
              placeholder="بحث بالاسم أو الهاتف"
              value={searchText}
              onChange={e => setSearchText(e.target.value)}
              style={{ width: 220 }}
              allowClear
            />
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
              {t('customers.addCustomer')}
            </Button>
            <Button icon={<PrinterOutlined />} onClick={handlePrintAllCustomers}>
              طباعة الكل
            </Button>
          </div>
        </div>

        <Table
          columns={columns}
          dataSource={filteredCustomers}
          rowKey="id"
          loading={loading}
          pagination={{ pageSize: 10 }}
        />
      </Card>

      {/* Add / Edit Customer Modal */}
      <Modal
        title={editingCustomer ? 'تعديل عميل' : t('customers.addCustomer')}
        open={modalVisible}
        onCancel={() => { setModalVisible(false); setEditingCustomer(null); }}
        onOk={() => form.submit()}
        confirmLoading={loading}
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Form.Item
            name="name"
            label={t('customers.customerName')}
            rules={[{ required: true, message: t('messages.requiredField') }]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="phone"
            label={t('customers.customerPhone')}
          >
            <Input />
          </Form.Item>

          <Form.Item name="address" label={t('common.address')}>
            <Input.TextArea rows={2} />
          </Form.Item>

          <Form.Item name="notes" label={t('common.notes')}>
            <Input.TextArea rows={3} />
          </Form.Item>

          <Form.Item
            name="birth_date"
            label={<span><CalendarOutlined style={{ marginLeft: 4, color: '#FCE999' }} />تاريخ الميلاد (اختياري)</span>}
          >
            <DatePicker
              style={{ width: '100%' }}
              format="DD/MM/YYYY"
              placeholder="اختر تاريخ الميلاد"
              disabledDate={(d) => d && d.isAfter(dayjs())}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Customer Details Modal */}
      <Modal
        title={t('customers.title')}
        open={detailModal}
        onCancel={() => setDetailModal(false)}
        footer={
          <Button icon={<PrinterOutlined />} onClick={handlePrintCustomerRecord}>
            طباعة بطاقة العميل
          </Button>
        }
        width={800}
      >
        {selectedCustomer && (
          <div className="space-y-6">
            <Descriptions bordered column={2}>
              <Descriptions.Item label={t('customers.customerName')}>
                {selectedCustomer.name}
              </Descriptions.Item>
              <Descriptions.Item label={t('customers.customerPhone')}>
                {selectedCustomer.phone}
              </Descriptions.Item>
              <Descriptions.Item label={t('customers.totalVisits')}>
                {selectedCustomer.invoice_count || 0}
              </Descriptions.Item>
              <Descriptions.Item label={t('customers.totalSpent')}>
                {(selectedCustomer.total_spent || 0).toFixed(2)} جنيه
              </Descriptions.Item>
              <Descriptions.Item label={t('customers.loyaltyPoints')}>
                {selectedCustomer.loyalty_points || 0}
              </Descriptions.Item>
              {selectedCustomer.birth_date && (() => {
                const bd = dayjs(selectedCustomer.birth_date);
                const today = dayjs();
                const age = today.diff(bd, 'year');
                const isBirthdayToday = bd.format('MM-DD') === today.format('MM-DD');
                return (
                  <Descriptions.Item label="تاريخ الميلاد" span={2} key="bday">
                    <span style={{ color: isBirthdayToday ? '#FCE999' : 'inherit' }}>
                      {isBirthdayToday && '🎂 '}{bd.format('DD/MM/YYYY')}
                      <span style={{ color: '#888', marginRight: 8, fontSize: 12 }}>(العمر: {age} سنة)</span>
                      {isBirthdayToday && <Tag color="gold" style={{ marginRight: 8 }}>عيد ميلاد سعيد! 🎉</Tag>}
                    </span>
                  </Descriptions.Item>
                );
              })()}
            </Descriptions>

            <div>
              <h3 className="text-lg font-semibold mb-3">
                {t('customers.invoiceHistory')}
              </h3>
              <Table
                columns={invoiceColumns}
                dataSource={customerInvoices}
                rowKey="id"
                pagination={{ pageSize: 5 }}
                size="small"
              />
            </div>

            {customerPayments.length > 0 && (
              <div>
                <h3 className="text-lg font-semibold mb-3" style={{ color: '#D4A017' }}>
                  💰 سجل تحصيلات الرصيد
                </h3>
                <Table
                  rowKey="id"
                  size="small"
                  pagination={{ pageSize: 5 }}
                  dataSource={customerPayments}
                  columns={[
                    {
                      title: 'تاريخ ووقت التحصيل',
                      dataIndex: 'created_at',
                      key: 'created_at',
                      render: (d) => {
                        const dt = new Date(d);
                        return `${dt.toLocaleDateString('ar-EG')} – ${dt.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}`;
                      }
                    },
                    {
                      title: 'رقم الفاتورة',
                      dataIndex: 'invoice_number',
                      key: 'invoice_number',
                      render: (n) => n || '—'
                    },
                    {
                      title: 'المبلغ المحصل',
                      dataIndex: 'amount',
                      key: 'amount',
                      render: (a) => <span style={{ color: '#4ade80', fontWeight: 700 }}>{a.toFixed(2)} جنيه</span>
                    },
                    {
                      title: 'طريقة الدفع',
                      dataIndex: 'payment_method',
                      key: 'payment_method',
                      render: (m) => m === 'cash' ? 'نقدي' : m === 'vodafone_cash' ? 'فودافون' : m
                    },
                    {
                      title: 'ملاحظات',
                      dataIndex: 'notes',
                      key: 'notes',
                      render: (n) => n || '—'
                    },
                  ]}
                />
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Collect Balance Modal */}
      <Modal
        title={`تحصيل رصيد — ${selectedCustomer?.name}`}
        open={balanceModal}
        onCancel={() => setBalanceModal(false)}
        onOk={handleConfirmCollect}
        confirmLoading={balanceLoading}
        okText="تحصيل"
        cancelText="إلغاء"
      >
        <div dir="rtl" style={{ paddingTop: 12 }}>
          <p style={{ marginBottom: 8 }}>الرصيد الكلي: <strong style={{ color: '#D4A017' }}>{(selectedCustomer?.pending_balance || 0).toFixed(2)} جنيه</strong></p>
          <p style={{ marginBottom: 12 }}>ادخل المبلغ المحصل:</p>
          <InputNumber
            value={collectAmount}
            onChange={setCollectAmount}
            min={0.01}
            max={selectedCustomer?.pending_balance || 999999}
            step={0.5}
            style={{ width: '100%' }}
            size="large"
            autoFocus
          />
        </div>
      </Modal>

      {/* Invoice Details Modal */}
      <Modal
        title={`تفاصيل الفاتورة: ${selectedInvoice?.invoice_number}`}
        open={invoiceDetailsModal}
        onCancel={() => setInvoiceDetailsModal(false)}
        footer={
          <Button icon={<EyeOutlined />} onClick={() => selectedInvoice && handlePrintInvoice(selectedInvoice.id)}>
            معاينة الطباعة
          </Button>
        }
        width={700}
      >
        <Table
          dataSource={selectedInvoiceItems}
          rowKey="id"
          pagination={false}
          columns={[
            {
              title: 'الصنف',
              dataIndex: 'item_name_ar',
              key: 'item_name_ar'
            },
            {
              title: 'السعر',
              dataIndex: 'unit_price',
              key: 'unit_price',
              render: (price) => `${price} جنيه`
            },
            {
              title: 'الكمية',
              dataIndex: 'quantity',
              key: 'quantity'
            },
            {
              title: 'الإجمالي',
              dataIndex: 'subtotal',
              key: 'subtotal',
              render: (total) => `${total} جنيه`
            }
          ]}
        />
      </Modal>
      {PasswordModal}
      
      <PrintPreviewModal
        html={previewHtml}
        onPrint={confirmPrint}
        onClose={closePreview}
        printing={printing}
      />
    </div>
  );
};

export default Customers;
