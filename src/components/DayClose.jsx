import React, { useState, useEffect } from 'react';
import {
  Modal,
  Row,
  Col,
  Statistic,
  Table,
  Button,
  Divider,
  Tag,
  Space,
  Typography,
  Spin
} from 'antd';
import {
  DollarOutlined,
  PrinterOutlined,
  CheckCircleOutlined
} from '@ant-design/icons';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';
import PrintPreviewModal from './PrintPreviewModal';
import { usePrintPreview } from '../hooks/usePrintPreview';

const { Title, Text } = Typography;

const DayClose = ({ open, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const { previewHtml, previewLoading, printing, showPreview, confirmPrint, closePreview } = usePrintPreview();

  useEffect(() => {
    if (open) loadData();
  }, [open]);

  const loadData = async () => {
    try {
      setLoading(true);
      const today = dayjs().format('YYYY-MM-DD');
      const startDate = `${today} 00:00:00`;
      const endDate = `${today} 23:59:59`;

      const [summaryRes, paymentRes, empRes, topSvcRes] = await Promise.all([
        window.electronAPI.db.query(
          `SELECT 
            COUNT(*) as total_invoices,
            COALESCE(SUM(total), 0) as total_revenue,
            COALESCE(SUM(paid), 0) as total_paid,
            COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) as pending_balance,
            COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) as cancelled_count
           FROM invoices WHERE created_at BETWEEN ? AND ?`,
          [startDate, endDate]
        ),
        window.electronAPI.db.query(
          `SELECT payment_method, COUNT(*) as count, COALESCE(SUM(paid), 0) as total
           FROM invoices WHERE created_at BETWEEN ? AND ?
           GROUP BY payment_method`,
          [startDate, endDate]
        ),
        window.electronAPI.db.query(
          `SELECT 
            COALESCE(e.name, 'غير محدد') as emp_name,
            COUNT(DISTINCT i.id) as invoices,
            COALESCE(SUM(i.total), 0) as revenue
           FROM invoices i
           LEFT JOIN employees e ON i.employee_id = e.id
           WHERE i.created_at BETWEEN ? AND ?
           GROUP BY i.employee_id`,
          [startDate, endDate]
        ),
        window.electronAPI.db.query(
          `SELECT ii.item_name_ar as name, COUNT(*) as count
           FROM invoice_items ii
           JOIN invoices i ON ii.invoice_id = i.id
           WHERE ii.item_type = 'service' AND i.created_at BETWEEN ? AND ?
           GROUP BY ii.item_name_ar ORDER BY count DESC LIMIT 5`,
          [startDate, endDate]
        )
      ]);

      const summary = summaryRes.data?.[0] || {};
      const payments = paymentRes.data || [];

      setData({
        today,
        totalInvoices: summary.total_invoices || 0,
        totalRevenue: summary.total_revenue || 0,
        totalPaid: summary.total_paid || 0,
        pendingBalance: summary.pending_balance || 0,
        cancelledCount: summary.cancelled_count || 0,
        cashTotal: payments.find(p => p.payment_method === 'cash')?.total || 0,
        cashCount: payments.find(p => p.payment_method === 'cash')?.count || 0,
        vodafoneTotal: payments.find(p => p.payment_method === 'vodafone_cash')?.total || 0,
        vodafoneCount: payments.find(p => p.payment_method === 'vodafone_cash')?.count || 0,
        employees: empRes.data || [],
        topServices: topSvcRes.data || []
      });
    } catch (err) {
      console.error('DayClose load error:', err);
      toast.error('فشل تحميل بيانات إغلاق اليوم');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = async () => {
    if (!data) return;
    await showPreview('dailyReport', {
      totalInvoices: data.totalInvoices,
      totalRevenue: data.totalRevenue,
      cashTotal: data.cashTotal,
      vodafoneTotal: data.vodafoneTotal,
      pendingBalance: data.pendingBalance,
      topServices: data.topServices
    });
  };

  const empColumns = [
    { title: 'الموظف', dataIndex: 'emp_name', key: 'emp_name' },
    { title: 'الفواتير', dataIndex: 'invoices', key: 'invoices', align: 'center' },
    {
      title: 'الإيراد',
      dataIndex: 'revenue',
      key: 'revenue',
      align: 'right',
      render: v => `${(v || 0).toFixed(2)} ج`
    }
  ];

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={
        <span style={{ fontSize: 18, fontWeight: 'bold' }}>
          <CheckCircleOutlined style={{ color: '#52c41a', marginLeft: 8 }} />
          إغلاق اليوم — {dayjs().format('DD/MM/YYYY')}
        </span>
      }
      width={700}
      footer={[
        <Button key="print" type="primary" icon={<PrinterOutlined />} loading={printing} onClick={handlePrint}>
          طباعة التقرير
        </Button>,
        <Button key="close" onClick={onClose}>إغلاق</Button>
      ]}
    >
      <PrintPreviewModal
        html={previewHtml}
        onPrint={confirmPrint}
        onClose={closePreview}
        printing={printing}
      />
      {loading ? (
        <div style={{ textAlign: 'center', padding: 40 }}><Spin size="large" /></div>
      ) : data ? (
        <>
          {/* Main stats */}
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={6}>
              <Statistic
                title="إجمالي الفواتير"
                value={data.totalInvoices}
                valueStyle={{ color: '#FCE999' }}
              />
            </Col>
            <Col span={6}>
              <Statistic
                title="إجمالي الإيراد"
                value={(data.totalRevenue || 0).toFixed(2)}
                suffix="ج"
                valueStyle={{ color: '#52c41a' }}
              />
            </Col>
            <Col span={6}>
              <Statistic
                title="إجمالي المحصل"
                value={(data.totalPaid || 0).toFixed(2)}
                suffix="ج"
                valueStyle={{ color: '#1890ff' }}
              />
            </Col>
            <Col span={6}>
              <Statistic
                title="آجل متبقي"
                value={(data.pendingBalance || 0).toFixed(2)}
                suffix="ج"
                valueStyle={{ color: data.pendingBalance > 0 ? '#ff4d4f' : '#52c41a' }}
              />
            </Col>
          </Row>

          <Divider style={{ margin: '12px 0' }} />

          {/* Payment breakdown */}
          <Title level={5} style={{ marginBottom: 8 }}>توزيع طرق الدفع</Title>
          <Row gutter={12} style={{ marginBottom: 16 }}>
            <Col span={12}>
              <div style={{ background: '#1f1f1f', borderRadius: 8, padding: 12, textAlign: 'center' }}>
                <div style={{ fontSize: 13, color: '#aaa', marginBottom: 4 }}>نقدي</div>
                <div style={{ fontSize: 20, fontWeight: 'bold', color: '#52c41a' }}>
                  {(data.cashTotal || 0).toFixed(2)} ج
                </div>
                <Tag color="green" style={{ marginTop: 4 }}>{data.cashCount} فاتورة</Tag>
              </div>
            </Col>
            <Col span={12}>
              <div style={{ background: '#1f1f1f', borderRadius: 8, padding: 12, textAlign: 'center' }}>
                <div style={{ fontSize: 13, color: '#aaa', marginBottom: 4 }}>فودافون كاش</div>
                <div style={{ fontSize: 20, fontWeight: 'bold', color: '#1890ff' }}>
                  {(data.vodafoneTotal || 0).toFixed(2)} ج
                </div>
                <Tag color="blue" style={{ marginTop: 4 }}>{data.vodafoneCount} فاتورة</Tag>
              </div>
            </Col>
          </Row>

          {/* Top services */}
          {data.topServices.length > 0 && (
            <>
              <Divider style={{ margin: '12px 0' }} />
              <Title level={5} style={{ marginBottom: 8 }}>أبرز الخدمات اليوم</Title>
              <Space wrap style={{ marginBottom: 12 }}>
                {data.topServices.map((s, i) => (
                  <Tag key={i} color="gold" style={{ fontSize: 13 }}>
                    {s.name}: {s.count} مرة
                  </Tag>
                ))}
              </Space>
            </>
          )}

          {/* Employees summary */}
          {data.employees.length > 0 && (
            <>
              <Divider style={{ margin: '12px 0' }} />
              <Title level={5} style={{ marginBottom: 8 }}>ملخص الموظفين</Title>
              <Table
                dataSource={data.employees}
                columns={empColumns}
                rowKey="emp_name"
                size="small"
                pagination={false}
                style={{ direction: 'rtl' }}
              />
            </>
          )}
        </>
      ) : null}
    </Modal>
  );
};

export default DayClose;
