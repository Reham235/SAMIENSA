import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { 
  Card, 
  Table, 
  Button, 
  Tag, 
  Space, 
  Modal, 
  Descriptions,
  DatePicker,
  Select,
  Input,
  Statistic,
  Row,
  Col
} from 'antd';
import { 
  EyeOutlined, 
  PrinterOutlined, 
  SearchOutlined,
  DollarOutlined,
  FileTextOutlined,
  ClockCircleOutlined,
  StopOutlined,
  DownloadOutlined,
  DeleteOutlined,
  EditOutlined
} from '@ant-design/icons';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';
import { usePasswordConfirm } from '../../hooks/usePasswordConfirm';
import { usePrintPreview } from '../../hooks/usePrintPreview';
import PrintPreviewModal from '../../components/PrintPreviewModal';

const { RangePicker } = DatePicker;
const { Option } = Select;

const InvoiceHistory = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState([]);
  const [filteredInvoices, setFilteredInvoices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [detailModal, setDetailModal] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [invoiceItems, setInvoiceItems] = useState([]);
  
  // Filters
  const [dateRange, setDateRange] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);
  const { confirmWithPassword, PasswordModal } = usePasswordConfirm();
  const { previewHtml, printing, showPreview, confirmPrint, closePreview } = usePrintPreview();
  
  // Statistics
  const [stats, setStats] = useState({
    totalInvoices: 0,
    totalRevenue: 0,
    totalPaid: 0,
    totalBalance: 0
  });

  useEffect(() => {
    loadInvoices();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [invoices, dateRange, statusFilter, searchText]);

  const loadInvoices = async () => {
    try {
      setLoading(true);
      const result = await window.electronAPI.db.query(
        `SELECT * FROM invoices ORDER BY created_at DESC`
      );

      if (result.success) {
        const data = result.data || [];
        setInvoices(data);
        calculateStats(data);
      }
    } catch (error) {
      console.error('Error loading invoices:', error);
      toast.error('حدث خطأ أثناء تحميل الفواتير');
    } finally {
      setLoading(false);
    }
  };

  const calculateStats = (data) => {
    const stats = {
      totalInvoices: data.length,
      totalRevenue: data.reduce((sum, inv) => sum + (inv.total || 0), 0),
      totalPaid: data.reduce((sum, inv) => sum + (inv.paid || 0), 0),
      totalBalance: data.reduce((sum, inv) => sum + (inv.balance || 0), 0)
    };
    setStats(stats);
  };

  const applyFilters = () => {
    let filtered = [...invoices];

    // Date range filter
    if (dateRange && dateRange[0] && dateRange[1]) {
      const startDate = dateRange[0].startOf('day');
      const endDate = dateRange[1].endOf('day');
      filtered = filtered.filter(inv => {
        const invDate = dayjs(inv.created_at);
        return invDate.isAfter(startDate) && invDate.isBefore(endDate);
      });
    }

    // Status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter(inv => {
        if (statusFilter === 'paid') return inv.balance === 0 && inv.status !== 'cancelled';
        if (statusFilter === 'pending') return inv.balance > 0 && inv.status !== 'cancelled';
        if (statusFilter === 'cancelled') return inv.status === 'cancelled';
        return true;
      });
    }

    // Search filter
    if (searchText) {
      filtered = filtered.filter(inv => 
        inv.invoice_number?.toLowerCase().includes(searchText.toLowerCase()) ||
        inv.customer_name?.toLowerCase().includes(searchText.toLowerCase()) ||
        inv.customer_phone?.includes(searchText)
      );
    }

    setFilteredInvoices(filtered);
    calculateStats(filtered);
  };

  const handleViewDetails = async (invoice) => {
    try {
      setSelectedInvoice(invoice);
      setLoading(true);

      const itemsResult = await window.electronAPI.db.query(
        `SELECT * FROM invoice_items WHERE invoice_id = ?`,
        [invoice.id]
      );

      if (itemsResult.success) {
        setInvoiceItems(itemsResult.data || []);
      }

      setDetailModal(true);
    } catch (error) {
      console.error('Error loading invoice details:', error);
      toast.error('حدث خطأ أثناء تحميل تفاصيل الفاتورة');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = async (invoiceId) => {
    try {
      await showPreview('invoice', { invoiceId });
    } catch (error) {
      console.error('Error printing:', error);
      toast.error('حدث خطأ أثناء تحميل المعاينة');
    }
  };

  const handleCancelInvoice = (invoice) => {
    confirmWithPassword(async () => {
      try {
        setCancelLoading(true);
        const result = await window.electronAPI.invoice.cancel(invoice.id);
        if (result.success) {
          toast.success('تم إلغاء الفاتورة بنجاح');
          setDetailModal(false);
          loadInvoices();
        } else {
          toast.error(result.error || 'حدث خطأ');
        }
      } catch (err) {
        toast.error('حدث خطأ غير متوقع');
      } finally {
        setCancelLoading(false);
      }
    });
  };

  const handleExportCSV = () => {
    const headers = ['رقم الفاتورة','التاريخ','العميل','الهاتف','الإجمالي','المدفوع','المتبقي','طريقة الدفع','الحالة'];
    const rows = filteredInvoices.map(inv => [
      inv.invoice_number,
      dayjs(inv.created_at).format('YYYY/MM/DD HH:mm'),
      inv.customer_name || 'عميل عادي',
      inv.customer_phone || '',
      inv.total.toFixed(2),
      inv.paid.toFixed(2),
      inv.balance.toFixed(2),
      inv.payment_method === 'cash' ? 'نقدي' : 'فودافون كاش',
      inv.status === 'cancelled' ? 'ملغاة' : inv.balance === 0 ? 'مكتملة' : 'معلقة'
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `فواتير_${dayjs().format('YYYY-MM-DD')}.csv`;
    a.click(); URL.revokeObjectURL(url);
    toast.success('تم تصدير الفواتير');
  };

  const handleDeleteInvoice = (invoiceId) => {
    confirmWithPassword(async () => {
      try {
        const result = await window.electronAPI.invoice.delete(invoiceId);
        if (result && result.success) {
          toast.success('تم حذف الفاتورة بنجاح وتحديث البيانات');
          loadInvoices();
          loadStats();
          if (detailModal) setDetailModal(false);
        } else {
          toast.error(result?.error || 'حدث خطأ أثناء الحذف');
        }
      } catch (err) {
        toast.error('حدث خطأ أثناء الحذف');
      }
    });
  };

  const columns = [
    {
      title: 'رقم الفاتورة',
      dataIndex: 'invoice_number',
      key: 'invoice_number',
      width: 120
    },
    {
      title: 'التاريخ',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 150,
      render: (date) => dayjs(date).format('YYYY/MM/DD HH:mm')
    },
    {
      title: 'العميل',
      key: 'customer',
      width: 150,
      render: (_, record) => (
        <div>
          <div>{record.customer_name || 'عميل عادي'}</div>
          {record.customer_phone && (
            <div className="text-xs text-gray-500">{record.customer_phone}</div>
          )}
        </div>
      )
    },
    {
      title: 'الإجمالي',
      dataIndex: 'total',
      key: 'total',
      width: 100,
      render: (total) => `${total.toFixed(2)} جنيه`
    },
    {
      title: 'المدفوع',
      dataIndex: 'paid',
      key: 'paid',
      width: 100,
      render: (paid) => `${paid.toFixed(2)} جنيه`
    },
    {
      title: 'المتبقي',
      dataIndex: 'balance',
      key: 'balance',
      width: 100,
      render: (balance) => {
        const displayBalance = balance < 0 ? 0 : balance;
        return (
          <span className={displayBalance > 0 ? 'text-warning font-bold' : 'text-success'}>
            {displayBalance.toFixed(2)} جنيه
          </span>
        );
      }
    },
    {
      title: 'طريقة الدفع',
      dataIndex: 'payment_method',
      key: 'payment_method',
      width: 100,
      render: (method) => {
        const methods = {
          cash: 'نقدي',
          vodafone_cash: 'فودافون كاش'
        };
        return methods[method] || method;
      }
    },
    {
      title: 'الحالة',
      key: 'status',
      width: 90,
      render: (_, record) => {
        if (record.status === 'cancelled') return <Tag color="error">ملغاة</Tag>;
        if (record.balance === 0) return <Tag color="success">مكتملة</Tag>;
        return <Tag color="warning">متبقي</Tag>;
      }
    },
    {
      title: 'الإجراءات',
      key: 'actions',
      width: 150,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button
            type="link"
            icon={<EyeOutlined />}
            onClick={() => handleViewDetails(record)}
            size="small"
          >
            عرض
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
          <Button
            type="link"
            danger
            icon={<DeleteOutlined />}
            onClick={() => handleDeleteInvoice(record.id)}
            size="small"
          >
            حذف
          </Button>
        </Space>
      )
    }
  ];

  const itemColumns = [
    {
      title: 'الصنف',
      dataIndex: 'item_name_ar',
      key: 'item_name_ar'
    },
    {
      title: 'النوع',
      dataIndex: 'item_type',
      key: 'item_type',
      render: (type) => {
        const types = {
          service: 'خدمة',
          drink: 'مشروب',
          product: 'منتج'
        };
        return types[type] || type;
      }
    },
    {
      title: 'الكمية',
      dataIndex: 'quantity',
      key: 'quantity'
    },
    {
      title: 'السعر',
      dataIndex: 'unit_price',
      key: 'unit_price',
      render: (price) => `${price.toFixed(2)} جنيه`
    },
    {
      title: 'المجموع',
      dataIndex: 'subtotal',
      key: 'subtotal',
      render: (subtotal) => `${subtotal.toFixed(2)} جنيه`
    }
  ];

  return (
    <div className="space-y-4">
      {/* Statistics */}
      <Row gutter={16}>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="إجمالي الفواتير"
              value={stats.totalInvoices}
              prefix={<FileTextOutlined />}
              valueStyle={{ color: '#CD853F' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="إجمالي الإيرادات"
              value={stats.totalRevenue.toFixed(2)}
              suffix="جنيه"
              prefix={<DollarOutlined />}
              valueStyle={{ color: '#6B8E23' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="المبالغ المدفوعة"
              value={stats.totalPaid.toFixed(2)}
              suffix="جنيه"
              prefix={<DollarOutlined />}
              valueStyle={{ color: '#6B8E23' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="المبالغ المتبقية"
              value={stats.totalBalance.toFixed(2)}
              suffix="جنيه"
              prefix={<ClockCircleOutlined />}
              valueStyle={{ color: '#D4A017' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Filters */}
      <Card>
        <Space wrap style={{ marginBottom: 16 }}>
          <RangePicker
            placeholder={['من تاريخ', 'إلى تاريخ']}
            onChange={setDateRange}
            style={{ width: 300 }}
          />
          <Select
            placeholder="حالة الفاتورة"
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 150 }}
          >
            <Option value="all">الكل</Option>
            <Option value="paid">مكتملة</Option>
            <Option value="pending">متبقي</Option>
            <Option value="cancelled">ملغاة</Option>
          </Select>
          <Input
            placeholder="بحث برقم الفاتورة أو العميل"
            prefix={<SearchOutlined />}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 300 }}
          />
          <Button icon={<DownloadOutlined />} onClick={handleExportCSV}>
            تصدير CSV
          </Button>
        </Space>

        <Table
          columns={columns}
          dataSource={filteredInvoices}
          rowKey="id"
          loading={loading}
          pagination={{ 
            pageSize: 20,
            showSizeChanger: true,
            showTotal: (total) => `إجمالي ${total} فاتورة`
          }}
          scroll={{ x: 1200 }}
        />
      </Card>

      {/* Invoice Detail Modal */}
      <Modal
        title={`تفاصيل الفاتورة ${selectedInvoice?.invoice_number || ''}`}
        open={detailModal}
        onCancel={() => setDetailModal(false)}
        footer={[
          selectedInvoice?.status !== 'cancelled' && (
            <Button
              key="cancel"
              danger
              icon={<StopOutlined />}
              loading={cancelLoading}
              onClick={() => handleCancelInvoice(selectedInvoice)}
            >
              إلغاء الفاتورة
            </Button>
          ),
          <Button key="print" icon={<EyeOutlined />} onClick={() => handlePrint(selectedInvoice?.id)}>
            معاينة الطباعة
          </Button>,
          <Button key="close" onClick={() => setDetailModal(false)}>
            إغلاق
          </Button>
        ].filter(Boolean)}
        width={800}
      >
        {selectedInvoice && (
          <>
            <Descriptions bordered column={2} size="small">
              <Descriptions.Item label="رقم الفاتورة">
                {selectedInvoice.invoice_number}
              </Descriptions.Item>
              <Descriptions.Item label="التاريخ">
                {dayjs(selectedInvoice.created_at).format('YYYY/MM/DD HH:mm')}
              </Descriptions.Item>
              <Descriptions.Item label="العميل">
                {selectedInvoice.customer_name || 'عميل عادي'}
              </Descriptions.Item>
              <Descriptions.Item label="الهاتف">
                {selectedInvoice.customer_phone || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="طريقة الدفع">
                {selectedInvoice.payment_method === 'cash' ? 'نقدي' : 'فودافون كاش'}
              </Descriptions.Item>
              <Descriptions.Item label="الحالة">
                <Tag color={selectedInvoice.balance === 0 ? 'success' : 'warning'}>
                  {selectedInvoice.balance === 0 ? 'مكتملة' : 'متبقي'}
                </Tag>
              </Descriptions.Item>
            </Descriptions>

            <div style={{ marginTop: 16 }}>
              <h3>الأصناف:</h3>
              <Table
                columns={itemColumns}
                dataSource={invoiceItems}
                rowKey="id"
                pagination={false}
                size="small"
              />
            </div>

            <div style={{ marginTop: 16, padding: 16, backgroundColor: '#3D2A1F', borderRadius: 8 }}>
              <Row gutter={16}>
                <Col span={12}>
                  <div><strong>المجموع الفرعي:</strong></div>
                  <div><strong>الخصم:</strong></div>
                  <div style={{ fontSize: 16, marginTop: 8 }}><strong>الإجمالي:</strong></div>
                  <div><strong>المدفوع:</strong></div>
                  <div style={{ fontSize: 16, color: selectedInvoice.balance > 0 ? '#D4A017' : '#6B8E23' }}>
                    <strong>المتبقي:</strong>
                  </div>
                </Col>
                <Col span={12} style={{ textAlign: 'left' }}>
                  <div>{selectedInvoice.subtotal.toFixed(2)} جنيه</div>
                  <div>
                    {selectedInvoice.discount_amount ? 
                      `${selectedInvoice.discount_amount.toFixed(2)} جنيه` : 
                      '0.00 جنيه'
                    }
                  </div>
                  <div style={{ fontSize: 16, marginTop: 8 }}>
                    <strong>{selectedInvoice.total.toFixed(2)} جنيه</strong>
                  </div>
                  <div>{selectedInvoice.paid.toFixed(2)} جنيه</div>
                  <div style={{ fontSize: 16, color: selectedInvoice.balance > 0 ? '#D4A017' : '#6B8E23' }}>
                    <strong>{selectedInvoice.balance.toFixed(2)} جنيه</strong>
                  </div>
                </Col>
              </Row>
            </div>

            {selectedInvoice.notes && (
              <div style={{ marginTop: 16 }}>
                <strong>ملاحظات:</strong>
                <div style={{ padding: 8, backgroundColor: '#453025', borderRadius: 4, marginTop: 4 }}>
                  {selectedInvoice.notes}
                </div>
              </div>
            )}
          </>
        )}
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

export default InvoiceHistory;
