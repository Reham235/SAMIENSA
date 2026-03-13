import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Card, 
  Row, 
  Col, 
  Statistic, 
  DatePicker,
  Button,
  Table,
  Tabs,
  Progress,
  Tag,
  Typography,
  Space
} from 'antd';
import {
  DollarOutlined,
  ScissorOutlined,
  CoffeeOutlined,
  ShoppingOutlined,
  PrinterOutlined,
  ReloadOutlined,
  FileTextOutlined,
  IdcardOutlined,
  DownloadOutlined,
  RiseOutlined,
  ShopOutlined
} from '@ant-design/icons';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';
import PrintPreviewModal from '../../components/PrintPreviewModal';
import { usePrintPreview } from '../../hooks/usePrintPreview';

const { RangePicker } = DatePicker;

const Reports = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [dateRange, setDateRange] = useState([dayjs().startOf('month'), dayjs().endOf('day')]);
  const { previewHtml, previewLoading, printing, showPreview, confirmPrint, closePreview } = usePrintPreview();
  const [tablePreviewHtml, setTablePreviewHtml] = useState(null);
  
  // Statistics
  const [stats, setStats] = useState({
    totalRevenue: 0,
    servicesRevenue: 0,
    drinksRevenue: 0,
    productsRevenue: 0,
    totalInvoices: 0,
    totalPaid: 0,
    totalBalance: 0
  });

  // Details
  const [serviceDetails, setServiceDetails] = useState([]);
  const [drinkDetails, setDrinkDetails] = useState([]);
  const [productDetails, setProductDetails] = useState([]);
  const [dailyRevenue, setDailyRevenue] = useState([]);
  const [employeesReportData, setEmployeesReportData] = useState([]);
  const [productProfitData, setProductProfitData] = useState([]);
  const [supplierSpendData, setSupplierSpendData] = useState([]);

  useEffect(() => {
    if (dateRange && dateRange[0] && dateRange[1]) {
      loadReports();
    }
  }, [dateRange]);

  const loadReports = async () => {
    try {
      setLoading(true);
      const startDate = dateRange[0].format('YYYY-MM-DD 00:00:00');
      const endDate = dateRange[1].format('YYYY-MM-DD 23:59:59');

      // Get overall statistics
      const statsResult = await window.electronAPI.db.query(
        `SELECT 
          COUNT(*) as total_invoices,
          COALESCE(SUM(total), 0) as total_revenue,
          COALESCE(SUM(paid), 0) as total_paid,
          COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) as total_balance
         FROM invoices 
         WHERE created_at BETWEEN ? AND ? AND status != 'cancelled'`,
        [startDate, endDate]
      );

      // Get revenue by item type
      const itemsResult = await window.electronAPI.db.query(
        `SELECT 
          ii.item_type,
          COUNT(DISTINCT i.id) as invoice_count,
          SUM(ii.quantity) as total_quantity,
          SUM(ii.subtotal) as total_revenue
         FROM invoice_items ii
         JOIN invoices i ON ii.invoice_id = i.id
         WHERE i.created_at BETWEEN ? AND ? AND i.status != 'cancelled'
         GROUP BY ii.item_type`,
        [startDate, endDate]
      );

      // Get service details
      const servicesResult = await window.electronAPI.db.query(
        `SELECT 
          ii.item_name_ar,
          COUNT(*) as times_sold,
          SUM(ii.quantity) as total_quantity,
          SUM(ii.subtotal) as total_revenue
         FROM invoice_items ii
         JOIN invoices i ON ii.invoice_id = i.id
         WHERE i.created_at BETWEEN ? AND ? AND ii.item_type = 'service' AND i.status != 'cancelled'
         GROUP BY ii.item_name_ar
         ORDER BY total_revenue DESC`,
        [startDate, endDate]
      );

      // Get drink details
      const drinksResult = await window.electronAPI.db.query(
        `SELECT 
          ii.item_name_ar,
          COUNT(*) as times_sold,
          SUM(ii.quantity) as total_quantity,
          SUM(ii.subtotal) as total_revenue
         FROM invoice_items ii
         JOIN invoices i ON ii.invoice_id = i.id
         WHERE i.created_at BETWEEN ? AND ? AND ii.item_type = 'drink' AND i.status != 'cancelled'
         GROUP BY ii.item_name_ar
         ORDER BY total_revenue DESC`,
        [startDate, endDate]
      );

      // Get product details
      const productsResult = await window.electronAPI.db.query(
        `SELECT 
          ii.item_name_ar,
          COUNT(*) as times_sold,
          SUM(ii.quantity) as total_quantity,
          SUM(ii.subtotal) as total_revenue
         FROM invoice_items ii
         JOIN invoices i ON ii.invoice_id = i.id
         WHERE i.created_at BETWEEN ? AND ? AND ii.item_type = 'product' AND i.status != 'cancelled'
         GROUP BY ii.item_name_ar
         ORDER BY total_revenue DESC`,
        [startDate, endDate]
      );

      // Get daily revenue
      const dailyResult = await window.electronAPI.db.query(
        `SELECT 
          DATE(created_at) as date,
          COUNT(*) as invoice_count,
          SUM(total) as revenue,
          SUM(paid) as paid,
          SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END) as balance
         FROM invoices
         WHERE created_at BETWEEN ? AND ? AND status != 'cancelled'
         GROUP BY DATE(created_at)
         ORDER BY date DESC`,
        [startDate, endDate]
      );

      // Process statistics
      if (statsResult.success && statsResult.data[0]) {
        const generalStats = statsResult.data[0];
        const itemsData = itemsResult.data || [];
        
        const servicesRev = itemsData.find(item => item.item_type === 'service')?.total_revenue || 0;
        const drinksRev = itemsData.find(item => item.item_type === 'drink')?.total_revenue || 0;
        const productsRev = itemsData.find(item => item.item_type === 'product')?.total_revenue || 0;

        setStats({
          totalRevenue: generalStats.total_revenue,
          servicesRevenue: servicesRev,
          drinksRevenue: drinksRev,
          productsRevenue: productsRev,
          totalInvoices: generalStats.total_invoices,
          totalPaid: generalStats.total_paid,
          totalBalance: generalStats.total_balance
        });
      }

      setServiceDetails(servicesResult.data || []);
      setDrinkDetails(drinksResult.data || []);
      setProductDetails(productsResult.data || []);
      setDailyRevenue(dailyResult.data || []);

      // Get employee report for the period
      if (window.electronAPI.employees) {
        const empReport = await window.electronAPI.employees.getAllReport(
          dateRange[0].format('YYYY-MM-DD'),
          dateRange[1].format('YYYY-MM-DD')
        );
        setEmployeesReportData(empReport?.data || []);
      }

      // ── Product profit report ────────────────────────────────────────────
      try {
        const profitResult = await window.electronAPI.db.query(
          `SELECT
            p.id,
            p.name_ar,
            p.cost as current_cost,
            p.price as current_sell_price,
            COALESCE(SUM(ii.quantity), 0) as qty_sold,
            COALESCE(SUM(ii.subtotal), 0) as total_revenue,
            COALESCE(SUM(ii.quantity * p.cost), 0) as total_cost_current,
            COALESCE(SUM(ii.subtotal) - SUM(ii.quantity * p.cost), 0) as profit_current,
            CASE WHEN SUM(ii.subtotal) > 0
              THEN ROUND((SUM(ii.subtotal) - SUM(ii.quantity * p.cost)) / SUM(ii.subtotal) * 100, 1)
              ELSE 0 END as margin_pct
           FROM products p
           LEFT JOIN invoice_items ii ON ii.item_id = p.id AND ii.item_type = 'product'
             AND ii.invoice_id IN (
               SELECT id FROM invoices WHERE created_at BETWEEN ? AND ? AND status != 'cancelled'
             )
           WHERE p.is_active = 1
           GROUP BY p.id
           HAVING qty_sold > 0
           ORDER BY profit_current DESC`,
          [startDate, endDate]
        );
        setProductProfitData(profitResult.data || []);
      } catch(e) { setProductProfitData([]); }

      // ── Supplier spend report ──────────────────────────────────────────
      try {
        const supplierRes = await window.electronAPI.db.query(
          `SELECT s.id, s.name,
            COALESCE(SUM(po.total_amount), 0) as total_purchases,
            COALESCE(SUM(po.paid_amount), 0) as total_paid,
            COALESCE(SUM(po.remaining_amount), 0) as total_due,
            COUNT(po.id) as orders_count,
            MAX(po.created_at) as last_order_date
           FROM suppliers s
           LEFT JOIN purchase_orders po ON po.supplier_id = s.id
             AND po.created_at BETWEEN ? AND ?
           WHERE s.is_active = 1
           GROUP BY s.id
           ORDER BY total_purchases DESC`,
          [startDate, endDate]
        );
        setSupplierSpendData(supplierRes.data || []);
      } catch(e) { setSupplierSpendData([]); }
      // ────────────────────────────────────────────────────────────────────

    } catch (error) {
      console.error('Error loading reports:', error);
      toast.error('حدث خطأ أثناء تحميل التقارير');
    } finally {
      setLoading(false);
    }
  };

  const handlePrintReport = async () => {
    const data = {
      dateRange: dateRange
        ? `${dateRange[0].format('YYYY/MM/DD')} — ${dateRange[1].format('YYYY/MM/DD')}`
        : '',
      stats,
      serviceDetails
    };
    await showPreview('report', data);
  };

  const exportCSV = (filename, headers, rows) => {
    const csv = '\uFEFF' + [headers, ...rows].map(r => r.map(v => `"${v ?? ''}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
    toast.success('تم التصدير');
  };

  const exportServicesCSV = () => exportCSV(
    `خدمات_${dayjs().format('YYYY-MM-DD')}.csv`,
    ['الخدمة', 'عدد المرات', 'إجمالي الكمية', 'إجمالي الإيراد (جنيه)'],
    serviceDetails.map(r => [r.item_name_ar, r.times_sold, r.total_quantity, r.total_revenue.toFixed(2)])
  );

  const exportDrinksCSV = () => exportCSV(
    `مشروبات_${dayjs().format('YYYY-MM-DD')}.csv`,
    ['المشروب', 'عدد المرات', 'إجمالي الكمية', 'إجمالي الإيراد (جنيه)'],
    drinkDetails.map(r => [r.item_name_ar, r.times_sold, r.total_quantity, r.total_revenue.toFixed(2)])
  );

  const exportProductsCSV = () => exportCSV(
    `منتجات_${dayjs().format('YYYY-MM-DD')}.csv`,
    ['المنتج', 'عدد المرات', 'إجمالي الكمية', 'إجمالي الإيراد (جنيه)'],
    productDetails.map(r => [r.item_name_ar, r.times_sold, r.total_quantity, r.total_revenue.toFixed(2)])
  );

  const exportDailyCSV = () => exportCSV(
    `تقرير_يومي_${dayjs().format('YYYY-MM-DD')}.csv`,
    ['التاريخ', 'عدد الفواتير', 'الإيراد (جنيه)', 'المدفوع (جنيه)', 'المتبقي (جنيه)'],
    dailyRevenue.map(r => [r.date, r.invoice_count, (r.revenue||0).toFixed(2), (r.paid||0).toFixed(2), (r.balance||0).toFixed(2)])
  );

  const exportEmployeesCSV = () => exportCSV(
    `موظفون_${dayjs().format('YYYY-MM-DD')}.csv`,
    ['الموظف', 'عدد الخدمات', 'إجمالي مبيعاته', 'نصيبه 50%'],
    employeesReportData.map(r => [r.name, r.total_services||0, (r.total_sales||0).toFixed(2), (r.employee_share||0).toFixed(2)])
  );

  const printSection = (title, headers, rows) => {
    const dateStr = dateRange
      ? `${dateRange[0].format('YYYY/MM/DD')} — ${dateRange[1].format('YYYY/MM/DD')}`
      : '';
    const headerCells = headers.map(h => `<th>${h}</th>`).join('');
    const tableRows = rows.map(r => `<tr>${r.map(c => `<td>${c ?? ''}</td>`).join('')}</tr>`).join('');
    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="UTF-8"><title>${title}</title><style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Arial,sans-serif;direction:rtl;padding:20px}
h2{text-align:center;margin-bottom:4px}
.date{text-align:center;color:#666;margin-bottom:16px}
table{width:100%;border-collapse:collapse;table-layout:fixed}
th,td{border:1px solid #999;padding:8px 12px;text-align:center;word-break:break-word;overflow-wrap:break-word}
th{background:#453025;color:#FAE3BB;-webkit-print-color-adjust:exact;print-color-adjust:exact}
tr:nth-child(even){background:#f9f3e8;-webkit-print-color-adjust:exact;print-color-adjust:exact}
@media print{
  body{padding:10px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  table{page-break-inside:auto}
  tr{page-break-inside:avoid;page-break-after:auto}
  thead{display:table-header-group}
  tfoot{display:table-footer-group}
  th{background:#453025 !important;color:#FAE3BB !important;opacity:1}
  th,td{padding:5px 8px;font-size:11px}
}
</style></head><body><h2>${title}</h2><div class="date">${dateStr}</div><table><thead><tr>${headerCells}</tr></thead><tbody>${tableRows}</tbody></table></body></html>`;
    setTablePreviewHtml(html);
  };

  const confirmTablePrint = () => {
    if (!tablePreviewHtml) return;
    const win = window.open('', '_blank', 'width=850,height=650');
    if (!win) { toast.error('يرجى السماح بالنوافذ المنبثقة'); return; }
    win.document.write(tablePreviewHtml);
    win.document.close();
    win.focus();
    setTimeout(() => { win.print(); }, 400);
    setTablePreviewHtml(null);
  };

  const printServicesTable = () => printSection(
    'تقرير الحلاقة',
    ['الخدمة', 'عدد المرات', 'إجمالي الكمية', 'إجمالي الإيراد (جنيه)'],
    serviceDetails.map(r => [r.item_name_ar, r.times_sold, r.total_quantity, r.total_revenue.toFixed(2)])
  );

  const printDrinksTable = () => printSection(
    'تقرير المشروبات',
    ['المشروب', 'عدد المرات', 'إجمالي الكمية', 'إجمالي الإيراد (جنيه)'],
    drinkDetails.map(r => [r.item_name_ar, r.times_sold, r.total_quantity, r.total_revenue.toFixed(2)])
  );

  const printProductsTable = () => printSection(
    'تقرير المستحضرات',
    ['المنتج', 'عدد المرات', 'إجمالي الكمية', 'إجمالي الإيراد (جنيه)'],
    productDetails.map(r => [r.item_name_ar, r.times_sold, r.total_quantity, r.total_revenue.toFixed(2)])
  );

  const printDailyTable = () => printSection(
    'التقرير اليومي',
    ['التاريخ', 'عدد الفواتير', 'الإيراد (جنيه)', 'المدفوع (جنيه)', 'المتبقي (جنيه)'],
    dailyRevenue.map(r => [dayjs(r.date).format('YYYY/MM/DD'), r.invoice_count, (r.revenue||0).toFixed(2), (r.paid||0).toFixed(2), Math.max(0, r.balance||0).toFixed(2)])
  );

  const printEmployeesTable = () => printSection(
    'تقرير الموظفين',
    ['الموظف', 'عدد الخدمات', 'إجمالي مبيعاته', 'نصيبه (50%)'],
    employeesReportData.map(r => [r.name, r.total_services||0, (r.total_sales||0).toFixed(2), (r.employee_share||0).toFixed(2)])
  );

  const detailColumns = [
    {
      title: 'الصنف',
      dataIndex: 'item_name_ar',
      key: 'item_name_ar'
    },
    {
      title: 'عدد المرات',
      dataIndex: 'times_sold',
      key: 'times_sold'
    },
    {
      title: 'إجمالي الكمية',
      dataIndex: 'total_quantity',
      key: 'total_quantity'
    },
    {
      title: 'إجمالي الإيراد',
      dataIndex: 'total_revenue',
      key: 'total_revenue',
      render: (revenue) => `${revenue.toFixed(2)} جنيه`
    }
  ];

  const dailyColumns = [
    {
      title: 'التاريخ',
      dataIndex: 'date',
      key: 'date',
      render: (date) => dayjs(date).format('YYYY/MM/DD')
    },
    {
      title: 'عدد الفواتير',
      dataIndex: 'invoice_count',
      key: 'invoice_count'
    },
    {
      title: 'الإيراد',
      dataIndex: 'revenue',
      key: 'revenue',
      render: (revenue) => `${(revenue || 0).toFixed(2)} جنيه`
    },
    {
      title: 'المدفوع',
      dataIndex: 'paid',
      key: 'paid',
      render: (paid) => `${(paid || 0).toFixed(2)} جنيه`
    },
    {
      title: 'المتبقي',
      dataIndex: 'balance',
      key: 'balance',
      render: (balance) => {
        const displayBalance = (balance || 0) < 0 ? 0 : (balance || 0);
        return (
          <span className={displayBalance > 0 ? 'text-warning' : 'text-success'}>
            {displayBalance.toFixed(2)} جنيه
          </span>
        );
      }
    }
  ];

  const tabItems = [
    {
      key: 'services',
      label: (<span><ScissorOutlined /> الحلاقة</span>),
      children: (
        <>
          <div style={{ marginBottom: 8, textAlign: 'left', display: 'flex', gap: 8 }}>
            <Button size="small" icon={<DownloadOutlined />} onClick={exportServicesCSV}>تصدير CSV</Button>
            <Button size="small" icon={<PrinterOutlined />} onClick={printServicesTable}>طباعة</Button>
          </div>
          <Table columns={detailColumns} dataSource={serviceDetails} rowKey="item_name_ar" loading={loading} pagination={false}
            summary={(data) => (<Table.Summary fixed><Table.Summary.Row>
              <Table.Summary.Cell index={0}><strong>الإجمالي</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={1}><strong>{data.reduce((s,i)=>s+i.times_sold,0)}</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={2}><strong>{data.reduce((s,i)=>s+i.total_quantity,0)}</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={3}><strong>{data.reduce((s,i)=>s+i.total_revenue,0).toFixed(2)} جنيه</strong></Table.Summary.Cell>
            </Table.Summary.Row></Table.Summary>)}
          />
        </>
      )
    },
    {
      key: 'drinks',
      label: (<span><CoffeeOutlined /> المشروبات</span>),
      children: (
        <>
          <div style={{ marginBottom: 8, textAlign: 'left', display: 'flex', gap: 8 }}>
            <Button size="small" icon={<DownloadOutlined />} onClick={exportDrinksCSV}>تصدير CSV</Button>
            <Button size="small" icon={<PrinterOutlined />} onClick={printDrinksTable}>طباعة</Button>
          </div>
          <Table columns={detailColumns} dataSource={drinkDetails} rowKey="item_name_ar" loading={loading} pagination={false}
            summary={(data) => (<Table.Summary fixed><Table.Summary.Row>
              <Table.Summary.Cell index={0}><strong>الإجمالي</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={1}><strong>{data.reduce((s,i)=>s+i.times_sold,0)}</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={2}><strong>{data.reduce((s,i)=>s+i.total_quantity,0)}</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={3}><strong>{data.reduce((s,i)=>s+i.total_revenue,0).toFixed(2)} جنيه</strong></Table.Summary.Cell>
            </Table.Summary.Row></Table.Summary>)}
          />
        </>
      )
    },
    {
      key: 'products',
      label: (<span><ShoppingOutlined /> المستحضرات</span>),
      children: (
        <>
          <div style={{ marginBottom: 8, textAlign: 'left', display: 'flex', gap: 8 }}>
            <Button size="small" icon={<DownloadOutlined />} onClick={exportProductsCSV}>تصدير CSV</Button>
            <Button size="small" icon={<PrinterOutlined />} onClick={printProductsTable}>طباعة</Button>
          </div>
          <Table columns={detailColumns} dataSource={productDetails} rowKey="item_name_ar" loading={loading} pagination={false}
            summary={(data) => (<Table.Summary fixed><Table.Summary.Row>
              <Table.Summary.Cell index={0}><strong>الإجمالي</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={1}><strong>{data.reduce((s,i)=>s+i.times_sold,0)}</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={2}><strong>{data.reduce((s,i)=>s+i.total_quantity,0)}</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={3}><strong>{data.reduce((s,i)=>s+i.total_revenue,0).toFixed(2)} جنيه</strong></Table.Summary.Cell>
            </Table.Summary.Row></Table.Summary>)}
          />
        </>
      )
    },
    {
      key: 'daily',
      label: (<span><FileTextOutlined /> التقرير اليومي</span>),
      children: (
        <>
          <div style={{ marginBottom: 8, textAlign: 'left', display: 'flex', gap: 8 }}>
            <Button size="small" icon={<DownloadOutlined />} onClick={exportDailyCSV}>تصدير CSV</Button>
            <Button size="small" icon={<PrinterOutlined />} onClick={printDailyTable}>طباعة</Button>
          </div>
          <Table columns={dailyColumns} dataSource={dailyRevenue} rowKey="date" loading={loading} pagination={false} />
        </>
      )
    }
  ];

  // Employee report tab - appended dynamically
  const employeeTabColumns = [
    {
      title: 'الموظف',
      dataIndex: 'name',
      key: 'name',
      render: (text) => <span style={{ fontWeight: 600, color: '#FAE3BB' }}>{text}</span>
    },
    {
      title: 'عدد الخدمات',
      dataIndex: 'total_services',
      key: 'total_services',
      align: 'center'
    },
    {
      title: 'إجمالي مبيعاته',
      dataIndex: 'total_sales',
      key: 'total_sales',
      align: 'center',
      render: (v) => `${(v || 0).toFixed(2)} جنيه`
    },
    {
      title: 'نصيبه (50%)',
      dataIndex: 'employee_share',
      key: 'employee_share',
      align: 'center',
      render: (v) => (
        <span style={{ color: '#FCE999', fontWeight: 'bold', fontSize: 15 }}>
          {(v || 0).toFixed(2)} جنيه
        </span>
      )
    }
  ];

  const allTabItems = [
    ...tabItems,
    {
      key: 'employees',
      label: (<span><IdcardOutlined /> الموظفون</span>),
      children: (
        <div>
          <div style={{ marginBottom: 8, textAlign: 'left', display: 'flex', gap: 8 }}>
            <Button size="small" icon={<DownloadOutlined />} onClick={exportEmployeesCSV}>تصدير CSV</Button>
            <Button size="small" icon={<PrinterOutlined />} onClick={printEmployeesTable}>طباعة</Button>
          </div>
          {employeesReportData.length > 0 && (
            <Row gutter={16} style={{ marginBottom: 16 }}>
              <Col span={8}>
                <Statistic
                  title="إجمالي الخدمات"
                  value={employeesReportData.reduce((s, e) => s + (e.total_services || 0), 0)}
                  valueStyle={{ color: '#FCE999' }}
                />
              </Col>
              <Col span={8}>
                <Statistic
                  title="إجمالي مبيعات الخدمات"
                  value={employeesReportData.reduce((s, e) => s + (e.total_sales || 0), 0).toFixed(2)}
                  suffix="جنيه"
                  valueStyle={{ color: '#82c91e' }}
                />
              </Col>
              <Col span={8}>
                <Statistic
                  title="إجمالي نصيب الموظفين (50%)"
                  value={employeesReportData.reduce((s, e) => s + (e.employee_share || 0), 0).toFixed(2)}
                  suffix="جنيه"
                  valueStyle={{ color: '#FAE3BB', fontWeight: 'bold' }}
                />
              </Col>
            </Row>
          )}
          <Table
            columns={employeeTabColumns}
            dataSource={employeesReportData}
            rowKey="id"
            loading={loading}
            pagination={false}
            locale={{ emptyText: 'لا توجد بيانات موظفين لهذه الفترة' }}
          />
        </div>
      )
    },
    {
      key: 'profit',
      label: (<span><RiseOutlined /> الأرباح</span>),
      children: (
        <div>
          {/* Profit summary cards */}
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={8}>
              <Statistic
                title="إجمالي إيرادات المنتجات"
                value={productProfitData.reduce((s, r) => s + (r.total_revenue || 0), 0).toFixed(2)}
                suffix="جنيه"
                prefix={<DollarOutlined />}
                valueStyle={{ color: '#CD853F' }}
              />
            </Col>
            <Col xs={24} sm={8}>
              <Statistic
                title="إجمالي تكلفة المنتجات المباعة"
                value={productProfitData.reduce((s, r) => s + (r.total_cost_current || 0), 0).toFixed(2)}
                suffix="جنيه"
                valueStyle={{ color: '#ff7c7c' }}
              />
            </Col>
            <Col xs={24} sm={8}>
              <Statistic
                title="صافي ربح المنتجات"
                value={productProfitData.reduce((s, r) => s + (r.profit_current || 0), 0).toFixed(2)}
                suffix="جنيه"
                prefix={<RiseOutlined />}
                valueStyle={{ color: '#52c41a', fontWeight: 'bold' }}
              />
            </Col>
          </Row>

          {/* Per-product profit table */}
          <div style={{ marginBottom: 6, fontWeight: 600, fontSize: 14 }}>ربح كل منتج (الفترة المحددة)</div>
          <Table
            dataSource={productProfitData}
            rowKey="id"
            size="small"
            loading={loading}
            pagination={{ pageSize: 10 }}
            locale={{ emptyText: 'لا توجد مبيعات منتجات في هذه الفترة' }}
            summary={data => (
              <Table.Summary fixed>
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0}><strong>الإجمالي</strong></Table.Summary.Cell>
                  <Table.Summary.Cell index={1}><strong>{data.reduce((s, r) => s + (r.qty_sold || 0), 0)}</strong></Table.Summary.Cell>
                  <Table.Summary.Cell index={2}><strong>{data.reduce((s, r) => s + (r.total_revenue || 0), 0).toFixed(2)} جنيه</strong></Table.Summary.Cell>
                  <Table.Summary.Cell index={3}><strong>{data.reduce((s, r) => s + (r.total_cost_current || 0), 0).toFixed(2)} جنيه</strong></Table.Summary.Cell>
                  <Table.Summary.Cell index={4}>
                    <strong style={{ color: '#52c41a' }}>
                      {data.reduce((s, r) => s + (r.profit_current || 0), 0).toFixed(2)} جنيه
                    </strong>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={5} />
                </Table.Summary.Row>
              </Table.Summary>
            )}
            columns={[
              { title: 'المنتج', dataIndex: 'name_ar', key: 'name_ar', render: v => <span style={{ fontWeight: 600 }}>{v}</span> },
              { title: 'الكمية المباعة', dataIndex: 'qty_sold', key: 'qty_sold', align: 'center' },
              { title: 'إجمالي الإيراد', dataIndex: 'total_revenue', key: 'total_revenue', render: v => `${(v || 0).toFixed(2)} جنيه` },
              { title: 'إجمالي التكلفة', dataIndex: 'total_cost_current', key: 'total_cost_current', render: v => <span style={{ color: '#ff7c7c' }}>{(v || 0).toFixed(2)} جنيه</span> },
              {
                title: 'الربح الصافي', dataIndex: 'profit_current', key: 'profit_current',
                render: v => <span style={{ color: v >= 0 ? '#52c41a' : '#ff4d4f', fontWeight: 700 }}>{(v || 0).toFixed(2)} جنيه</span>
              },
              {
                title: 'هامش الربح %', dataIndex: 'margin_pct', key: 'margin_pct',
                align: 'center',
                render: v => (
                  <Tag color={v >= 30 ? 'success' : v >= 10 ? 'warning' : 'error'}>
                    {(v || 0).toFixed(1)} %
                  </Tag>
                )
              }
            ]}
          />

          {/* Supplier spend */}
          <div style={{ marginTop: 24, marginBottom: 6, fontWeight: 600, fontSize: 14 }}>إنفاق الموردين (الفترة المحددة)</div>
          <Table
            dataSource={supplierSpendData}
            rowKey="id"
            size="small"
            loading={loading}
            pagination={false}
            locale={{ emptyText: 'لا توجد بيانات موردين' }}
            summary={data => (
              <Table.Summary fixed>
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0}><strong>الإجمالي</strong></Table.Summary.Cell>
                  <Table.Summary.Cell index={1}><strong>{data.reduce((s, r) => s + (r.total_purchases || 0), 0).toFixed(2)} جنيه</strong></Table.Summary.Cell>
                  <Table.Summary.Cell index={2}><strong style={{ color: '#52c41a' }}>{data.reduce((s, r) => s + (r.total_paid || 0), 0).toFixed(2)} جنيه</strong></Table.Summary.Cell>
                  <Table.Summary.Cell index={3}><strong style={{ color: '#ff4d4f' }}>{data.reduce((s, r) => s + (r.total_due || 0), 0).toFixed(2)} جنيه</strong></Table.Summary.Cell>
                  <Table.Summary.Cell index={4} /><Table.Summary.Cell index={5} />
                </Table.Summary.Row>
              </Table.Summary>
            )}
            columns={[
              { title: 'المورد', dataIndex: 'name', key: 'name', render: v => <span style={{ fontWeight: 600 }}>{v}</span> },
              { title: 'إجمالي المشتريات', dataIndex: 'total_purchases', key: 'total_purchases', render: v => `${(v || 0).toFixed(2)} جنيه` },
              { title: 'المدفوع', dataIndex: 'total_paid', key: 'total_paid', render: v => <span style={{ color: '#52c41a' }}>{(v || 0).toFixed(2)} جنيه</span> },
              { title: 'المستحق', dataIndex: 'total_due', key: 'total_due', render: v => <span style={{ color: v > 0 ? '#ff4d4f' : '#52c41a', fontWeight: v > 0 ? 700 : 400 }}>{(v || 0).toFixed(2)} جنيه</span> },
              { title: 'عدد الفواتير', dataIndex: 'orders_count', key: 'orders_count', align: 'center' },
              { title: 'آخر فاتورة', dataIndex: 'last_order_date', key: 'last_order_date', render: v => v ? dayjs(v).format('YYYY/MM/DD') : '—' }
            ]}
          />
        </div>
      )
    }
  ];

  const calculatePercentage = (value, total) => {
    if (!total) return 0;
    return ((value / total) * 100).toFixed(1);
  };

  return (
    <div className="space-y-4">
      {/* Filters */}
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <RangePicker
            value={dateRange}
            onChange={setDateRange}
            format="YYYY/MM/DD"
            style={{ width: 300 }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <Button
              icon={<ReloadOutlined />}
              onClick={loadReports}
              loading={loading}
            >
              تحديث
            </Button>
            <Button
              type="primary"
              icon={<PrinterOutlined />}
              onClick={handlePrintReport}
              style={{ backgroundColor: '#FCE999', borderColor: '#FCE999', color: '#453025' }}
            >
              طباعة التقرير
            </Button>
          </div>
        </div>
      </Card>

      {/* Overall Statistics */}
      <Row gutter={16}>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="إجمالي الإيرادات"
              value={stats.totalRevenue.toFixed(2)}
              suffix="جنيه"
              prefix={<DollarOutlined />}
              valueStyle={{ color: '#CD853F' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="عدد الفواتير"
              value={stats.totalInvoices}
              prefix={<FileTextOutlined />}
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
              valueStyle={{ color: '#D4A017' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Revenue Breakdown */}
      <Card title="توزيع الإيرادات حسب النوع">
        <Row gutter={16}>
          <Col xs={24} md={8}>
            <Card>
              <Statistic
                title="إيرادات الحلاقة"
                value={stats.servicesRevenue.toFixed(2)}
                suffix="جنيه"
                prefix={<ScissorOutlined />}
                valueStyle={{ color: '#6B8E23' }}
              />
              <Progress 
                percent={parseFloat(calculatePercentage(stats.servicesRevenue, stats.totalRevenue))}
                strokeColor="#6B8E23"
                style={{ marginTop: 8 }}
              />
            </Card>
          </Col>
          <Col xs={24} md={8}>
            <Card>
              <Statistic
                title="إيرادات المشروبات"
                value={stats.drinksRevenue.toFixed(2)}
                suffix="جنيه"
                prefix={<CoffeeOutlined />}
                valueStyle={{ color: '#CD853F' }}
              />
              <Progress 
                percent={parseFloat(calculatePercentage(stats.drinksRevenue, stats.totalRevenue))}
                strokeColor="#CD853F"
                style={{ marginTop: 8 }}
              />
            </Card>
          </Col>
          <Col xs={24} md={8}>
            <Card>
              <Statistic
                title="إيرادات المستحضرات"
                value={stats.productsRevenue.toFixed(2)}
                suffix="جنيه"
                prefix={<ShoppingOutlined />}
                valueStyle={{ color: '#D4A017' }}
              />
              <Progress 
                percent={parseFloat(calculatePercentage(stats.productsRevenue, stats.totalRevenue))}
                strokeColor="#D4A017"
                style={{ marginTop: 8 }}
              />
            </Card>
          </Col>
        </Row>
      </Card>

      {/* Detailed Reports */}
      <Card>
        <Tabs items={allTabItems} />
      </Card>

      {/* معاينة الطباعة للتقرير الرئيسي */}
      <PrintPreviewModal
        html={previewHtml}
        onPrint={confirmPrint}
        onClose={closePreview}
        printing={printing}
      />

      {/* معاينة الطباعة للجداول */}
      <PrintPreviewModal
        html={tablePreviewHtml}
        onPrint={confirmTablePrint}
        onClose={() => setTablePreviewHtml(null)}
        printing={false}
      />
    </div>
  );
};

export default Reports;
