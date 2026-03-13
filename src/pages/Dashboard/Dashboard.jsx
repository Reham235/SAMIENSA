import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card, Row, Col, Statistic, Button, Divider, Tag } from 'antd';
import {
  DollarOutlined,
  FileTextOutlined,
  WarningOutlined,
  ClockCircleOutlined,
  ScissorOutlined,
  TeamOutlined,
  CalendarOutlined,
  ReloadOutlined,
  CheckCircleOutlined
} from '@ant-design/icons';
import toast from 'react-hot-toast';
import DayClose from '../../components/DayClose';

const Dashboard = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [stats, setStats] = useState({
    todaySales: 0,
    todayInvoices: 0,
    todayServicesSales: 0,
    monthSales: 0,
    monthInvoices: 0,
    newCustomersToday: 0,
    totalCustomers: 0,
    lowStock: 0,
    pendingBalance: 0,
    todayPaid: 0,
    todayCompleted: 0,
    todayPending: 0
  });
  const [lowStockProducts, setLowStockProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dayCloseOpen, setDayCloseOpen] = useState(false);

  const loadDashboardData = useCallback(async () => {
    try {
      setLoading(true);

      if (!window.electronAPI?.db) {
        setLoading(false);
        return;
      }

      const today = new Date().toISOString().split('T')[0];
      const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
        .toISOString().split('T')[0];

      // فواتير اليوم (مكتملة + معلقة — باستثناء الملغاة)
      const todayInvResult = await window.electronAPI.db.get(
        `SELECT
           COUNT(*)                                              AS invoice_count,
           COALESCE(SUM(total), 0)                              AS total_sales,
           COALESCE(SUM(paid),  0)                              AS total_paid,
           SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END)  AS completed_count,
           SUM(CASE WHEN status='pending'   THEN 1 ELSE 0 END)  AS pending_count
         FROM invoices
         WHERE DATE(created_at) = ? AND status != 'cancelled'`,
        [today]
      );

      // إجمالي مبيعات الخدمات اليوم
      const todayServicesResult = await window.electronAPI.db.get(
        `SELECT COALESCE(SUM(ii.subtotal), 0) AS services_sales
         FROM invoice_items ii
         JOIN invoices i ON i.id = ii.invoice_id
         WHERE DATE(i.created_at) = ?
           AND i.status != 'cancelled'
           AND ii.item_type = 'service'`,
        [today]
      );

      // فواتير الشهر الحالي
      const monthInvResult = await window.electronAPI.db.get(
        `SELECT
           COUNT(*)                AS invoice_count,
           COALESCE(SUM(total), 0) AS total_sales
         FROM invoices
         WHERE DATE(created_at) >= ? AND status != 'cancelled'`,
        [firstOfMonth]
      );

      // عملاء جدد اليوم
      const newCustResult = await window.electronAPI.db.get(
        `SELECT COUNT(*) AS count FROM customers WHERE DATE(created_at) = ?`,
        [today]
      );

      // إجمالي العملاء
      const totalCustResult = await window.electronAPI.db.get(
        `SELECT COUNT(*) AS count FROM customers`
      );

      // منتجات ناقصة
      const lowStockResult = await window.electronAPI.db.get(
        `SELECT COUNT(*) AS count FROM products WHERE stock <= min_stock AND is_active = 1`
      );

      // أسماء المنتجات الناقصة
      const lowStockListResult = await window.electronAPI.db.query(
        `SELECT name_ar, stock, min_stock FROM products WHERE stock <= min_stock AND is_active = 1 ORDER BY stock ASC LIMIT 10`
      );

      // رصيد مستحق (فقط الفواتير الفعلية المعلقة، وليس الملغاة أو المحذوفة)
      const balanceResult = await window.electronAPI.db.get(
        `SELECT COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) AS total FROM invoices WHERE balance > 0 AND status = 'pending'`
      );

      const d = todayInvResult?.data   || {};
      const m = monthInvResult?.data   || {};

      setStats({
        todaySales:         parseFloat(d.total_sales)    || 0,
        todayInvoices:      parseInt(d.invoice_count)    || 0,
        todayPaid:          parseFloat(d.total_paid)     || 0,
        todayCompleted:     parseInt(d.completed_count)  || 0,
        todayPending:       parseInt(d.pending_count)    || 0,
        todayServicesSales: parseFloat(todayServicesResult?.data?.services_sales) || 0,
        monthSales:         parseFloat(m.total_sales)    || 0,
        monthInvoices:      parseInt(m.invoice_count)    || 0,
        newCustomersToday:  parseInt(newCustResult?.data?.count)   || 0,
        totalCustomers:     parseInt(totalCustResult?.data?.count) || 0,
        lowStock:           parseInt(lowStockResult?.data?.count)  || 0,
        pendingBalance:     parseFloat(balanceResult?.data?.total) || 0
      });
      setLowStockProducts(lowStockListResult?.data || []);
    } catch (error) {
      console.error('Error loading dashboard data:', error);
      toast.error('حدث خطأ أثناء تحميل البيانات');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const todayCards = [
    {
      title: 'مبيعات اليوم',
      value: stats.todaySales.toFixed(2),
      suffix: ' جنيه',
      icon: <DollarOutlined />,
      color: '#CD853F',
      sub: `مقبوض: ${stats.todayPaid.toFixed(2)} جنيه`
    },
    {
      title: 'فواتير اليوم',
      value: stats.todayInvoices,
      icon: <FileTextOutlined />,
      color: '#6B8E23',
      sub: (
        <span>
          <Tag color="green"  style={{ fontSize: 10 }}>{stats.todayCompleted} مكتملة</Tag>
          {stats.todayPending > 0 && (
            <Tag color="orange" style={{ fontSize: 10 }}>{stats.todayPending} معلقة</Tag>
          )}
        </span>
      )
    },
    {
      title: 'إيرادات الخدمات اليوم',
      value: stats.todayServicesSales.toFixed(2),
      suffix: ' جنيه',
      icon: <ScissorOutlined />,
      color: '#C3B091',
      sub: 'الحلاقة فقط'
    },
    {
      title: 'رصيد مستحق',
      value: stats.pendingBalance.toFixed(2),
      suffix: ' جنيه',
      icon: <ClockCircleOutlined />,
      color: '#D4A017',
      sub: 'فواتير معلقة'
    }
  ];

  const monthCards = [
    {
      title: 'مبيعات الشهر',
      value: stats.monthSales.toFixed(2),
      suffix: ' جنيه',
      icon: <DollarOutlined />,
      color: '#82c91e',
      sub: `${stats.monthInvoices} فاتورة`
    },
    {
      title: 'إجمالي العملاء',
      value: stats.totalCustomers,
      icon: <TeamOutlined />,
      color: '#FCE999',
      sub: `${stats.newCustomersToday} جديد اليوم`
    },
    {
      title: 'منتجات ناقصة',
      value: stats.lowStock,
      icon: <WarningOutlined />,
      color: stats.lowStock > 0 ? '#FF6B6B' : '#6B8E23',
      sub: stats.lowStock > 0 ? 'تحتاج إعادة تعبئة' : 'المخزون جيد'
    }
  ];

  const StatCard = ({ card }) => (
    <Card
      loading={loading}
      className="card"
      style={{ borderColor: card.color, position: 'relative', overflow: 'hidden' }}
    >
      <div style={{ position: 'absolute', top: 12, left: 12, fontSize: 36, opacity: 0.15, color: card.color }}>
        {card.icon}
      </div>
      <Statistic
        title={<span style={{ color: '#aaa', fontSize: 13 }}>{card.title}</span>}
        value={card.value}
        suffix={card.suffix}
        valueStyle={{ color: card.color, fontSize: '26px', fontWeight: 'bold' }}
      />
      {card.sub && (
        <div style={{ marginTop: 6, fontSize: 12, color: '#888' }}>{card.sub}</div>
      )}
    </Card>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: '#FAE3BB' }}>
            لوحة المعلومات
          </h2>
          <span style={{ color: '#888', fontSize: 13 }}>
            {new Date().toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button
            icon={<CheckCircleOutlined />}
            onClick={() => setDayCloseOpen(true)}
            style={{ background: '#52c41a', borderColor: '#52c41a', color: '#fff' }}
            size="small"
          >
            إغلاق اليوم
          </Button>
          <Button icon={<ReloadOutlined />} onClick={loadDashboardData} loading={loading} size="small">
            تحديث
          </Button>
        </div>
      </div>

      {/* إحصائيات اليوم */}
      <div>
        <Divider orientation="right" style={{ color: '#C3B091', borderColor: '#444', margin: '0 0 12px' }}>
          <ScissorOutlined style={{ marginLeft: 6 }} /> إحصائيات اليوم
        </Divider>
        <Row gutter={[16, 16]}>
          {todayCards.map((card, i) => (
            <Col xs={24} sm={12} xl={6} key={i}>
              <StatCard card={card} />
            </Col>
          ))}
        </Row>
      </div>

      {/* الشهر الحالي والمخزون */}
      <div>
        <Divider orientation="right" style={{ color: '#C3B091', borderColor: '#444', margin: '0 0 12px' }}>
          <FileTextOutlined style={{ marginLeft: 6 }} /> الشهر الحالي والمخزون
        </Divider>
        <Row gutter={[16, 16]}>
          {monthCards.map((card, i) => (
            <Col xs={24} sm={12} xl={8} key={i}>
              <StatCard card={card} />
            </Col>
          ))}
        </Row>
      </div>

      {/* إجراءات سريعة */}
      <Card title={t('dashboard.quickActions')} className="card">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <button
            className="card-touch flex flex-col items-center justify-center h-32 gap-3"
            onClick={() => navigate('/invoice')}
          >
            <FileTextOutlined className="text-4xl text-accent" />
            <span className="font-semibold">{t('nav.invoice')}</span>
          </button>
          <button
            className="card-touch flex flex-col items-center justify-center h-32 gap-3"
            onClick={() => navigate('/queue')}
          >
            <TeamOutlined className="text-4xl text-accent" />
            <span className="font-semibold">{t('nav.queue')}</span>
          </button>
          <button
            className="card-touch flex flex-col items-center justify-center h-32 gap-3"
            onClick={() => navigate('/appointments')}
          >
            <CalendarOutlined className="text-4xl text-accent" />
            <span className="font-semibold">{t('nav.appointments')}</span>
          </button>
          <button
            className="card-touch flex flex-col items-center justify-center h-32 gap-3"
            onClick={() => navigate('/reports')}
          >
            <FileTextOutlined className="text-4xl text-accent" />
            <span className="font-semibold">{t('nav.reports')}</span>
          </button>
        </div>
      </Card>

      {/* تنبيه نقص المخزون */}
      {stats.lowStock > 0 && (
        <Card className="card" style={{ borderColor: '#FF6B6B' }}>
          <div className="flex items-start gap-4">
            <WarningOutlined style={{ fontSize: 36, color: '#FF6B6B', marginTop: 4 }} />
            <div style={{ flex: 1 }}>
              <h3 style={{ margin: 0, color: '#FF6B6B', fontSize: 16, fontWeight: 600 }}>
                {t('messages.lowStockWarning')} — {stats.lowStock} منتج
              </h3>
              <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {lowStockProducts.map((p, i) => (
                  <Tag key={i} color="error" style={{ fontSize: 12 }}>
                    {p.name_ar}: {p.stock}/{p.min_stock}
                  </Tag>
                ))}
              </div>
            </div>
            <Button danger style={{ marginRight: 'auto', flexShrink: 0 }} onClick={() => navigate('/products')}>
              عرض المنتجات
            </Button>
          </div>
        </Card>
      )}

      <DayClose open={dayCloseOpen} onClose={() => setDayCloseOpen(false)} />
    </div>
  );
};

export default Dashboard;
