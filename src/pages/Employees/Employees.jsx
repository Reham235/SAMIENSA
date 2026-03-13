import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Card,
  Table,
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  Switch,
  Tag,
  Space,
  Typography,
  Row,
  Col,
  Statistic,
  Divider,
  DatePicker,
  Badge,
  Tooltip
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  IdcardOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  StopOutlined,
  ReloadOutlined,
  WalletOutlined,
  DollarOutlined,
  CreditCardOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  PrinterOutlined
} from '@ant-design/icons';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';
import { usePasswordConfirm } from '../../hooks/usePasswordConfirm';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

function Employees() {
  const { t } = useTranslation();

  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(false);

  // Form modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [form] = Form.useForm();
  const [formRole, setFormRole] = useState('barber'); // tracks selected role in form
  const { confirmWithPassword, PasswordModal } = usePasswordConfirm();

  // Pay modal (for assistants)
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payModalEmployee, setPayModalEmployee] = useState(null);
  const [payForm] = Form.useForm();
  const [payLoading, setPayLoading] = useState(false);

  // Loan modal (for all employees)
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [loanEmployee, setLoanEmployee] = useState(null);
  const [loanForm] = Form.useForm();
  const [loanLoading, setLoanLoading] = useState(false);

  // Report modal
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportEmployee, setReportEmployee] = useState(null);
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportRange, setReportRange] = useState([
    dayjs().startOf('month'),
    dayjs().endOf('month')
  ]);

  // All-employees report
  const [allReportModalOpen, setAllReportModalOpen] = useState(false);
  const [allReportData, setAllReportData] = useState([]);
  const [allReportLoading, setAllReportLoading] = useState(false);
  const [allReportRange, setAllReportRange] = useState([
    dayjs().startOf('month'),
    dayjs().endOf('month')
  ]);

  useEffect(() => {
    loadEmployees();
  }, []);

  const loadEmployees = async () => {
    setLoading(true);
    try {
      const result = await window.electronAPI.employees.getAll(false);
      if (result.success) {
        setEmployees(result.data || []);
      } else {
        toast.error('حدث خطأ أثناء تحميل بيانات الموظفين');
      }
    } catch (err) {
      console.error(err);
      toast.error('حدث خطأ أثناء تحميل بيانات الموظفين');
    } finally {
      setLoading(false);
    }
  };

  // ==================== CRUD ====================

  const openAddModal = () => {
    setEditingEmployee(null);
    form.resetFields();
    form.setFieldsValue({ role: 'barber', commission_value: 50 });
    setFormRole('barber');
    setModalOpen(true);
  };

  const openEditModal = (record) => {
    confirmWithPassword(() => {
      setEditingEmployee(record);
      setFormRole(record.role || 'barber');
      form.setFieldsValue({
        name: record.name,
        phone: record.phone || '',
        role: record.role || 'barber',
        commission_value: record.commission_value ?? 50,
        daily_allowance: record.daily_allowance ?? 0,
        weekly_allowance: record.weekly_allowance ?? 0
      });
      setModalOpen(true);
    });
  };

  const handleFormSubmit = async (values) => {
    try {
      if (editingEmployee) {
        const result = await window.electronAPI.employees.update(editingEmployee.id, values);
        if (result.success) {
          toast.success(t('messages.saveSuccess'));
          setModalOpen(false);
          loadEmployees();
        } else {
          toast.error(result.error || t('common.error'));
        }
      } else {
        const result = await window.electronAPI.employees.create(values);
        if (result.success) {
          toast.success(t('messages.saveSuccess'));
          setModalOpen(false);
          loadEmployees();
        } else {
          toast.error(result.error || t('common.error'));
        }
      }
    } catch (err) {
      console.error(err);
      toast.error(t('common.error'));
    }
  };

  const handleDelete = (record) => {
    confirmWithPassword(async () => {
      try {
        const result = await window.electronAPI.employees.delete(record.id);
        if (result.success) {
          toast.success(t('messages.deleteSuccess'));
          loadEmployees();
        } else {
          toast.error(result.error || t('common.error'));
        }
      } catch (err) {
        toast.error(t('common.error'));
      }
    });
  };

  // ==================== Payment Modal (Assistants) ====================

  const openPayModal = (record) => {
    setPayModalEmployee(record);
    payForm.resetFields();
    payForm.setFieldsValue({
      payment_type: 'daily',
      payment_date: dayjs().format('YYYY-MM-DD'),
      amount: record.daily_allowance || 0
    });
    setPayModalOpen(true);
  };

  const handleAddPayment = async (values) => {
    setPayLoading(true);
    try {
      const result = await window.electronAPI.employees.addPayment(
        payModalEmployee.id,
        values.amount,
        values.payment_type,
        values.payment_date,
        values.notes || ''
      );
      if (result.success) {
        toast.success('تم تسجيل الدفعة بنجاح');
        setPayModalOpen(false);
      } else {
        toast.error(result.error || t('common.error'));
      }
    } catch (err) {
      toast.error(t('common.error'));
    } finally {
      setPayLoading(false);
    }
  };

  // ==================== Loan Modal (All Employees) ====================

  const openLoanModal = (record) => {
    setLoanEmployee(record);
    loanForm.resetFields();
    loanForm.setFieldsValue({ loan_date: dayjs().format('YYYY-MM-DD') });
    setLoanModalOpen(true);
  };

  const handleAddLoan = async (values) => {
    setLoanLoading(true);
    try {
      const result = await window.electronAPI.employees.addLoan(
        loanEmployee.id,
        values.amount,
        values.loan_date,
        values.reason || ''
      );
      if (result.success) {
        toast.success(`تم تسجيل سلفة ${values.amount} جنيه لـ ${loanEmployee.name}`);
        setLoanModalOpen(false);
      } else {
        toast.error(result.error || t('common.error'));
      }
    } catch (err) {
      toast.error(t('common.error'));
    } finally {
      setLoanLoading(false);
    }
  };

  const handleToggleActive = async (record) => {
    const newStatus = !record.is_active;
    const confirmMsg = newStatus
      ? t('employees.activateConfirm')
      : t('employees.deactivateConfirm');

    Modal.confirm({
      title: confirmMsg,
      content: record.name,
      okText: t('common.yes'),
      cancelText: t('common.no'),
      onOk: async () => {
        try {
          const result = await window.electronAPI.employees.toggleActive(record.id, newStatus);
          if (result.success) {
            toast.success(t('messages.saveSuccess'));
            loadEmployees();
          } else {
            toast.error(result.error || t('common.error'));
          }
        } catch (err) {
          toast.error(t('common.error'));
        }
      }
    });
  };

  // ==================== Reports ====================

  const openReport = (record) => {
    setReportEmployee(record);
    setReportData(null);
    setReportRange([dayjs().startOf('month'), dayjs().endOf('month')]);
    setReportModalOpen(true);
  };

  const loadReport = async () => {
    if (!reportEmployee || !reportRange || reportRange.length < 2) return;
    setReportLoading(true);
    try {
      const startDate = reportRange[0].format('YYYY-MM-DD');
      const endDate = reportRange[1].format('YYYY-MM-DD');
      const result = await window.electronAPI.employees.getReport(
        reportEmployee.id,
        startDate,
        endDate
      );
      if (result.success) {
        setReportData(result.data);
      } else {
        toast.error(result.error || t('common.error'));
      }
    } catch (err) {
      toast.error(t('common.error'));
    } finally {
      setReportLoading(false);
    }
  };

  const openAllReport = () => {
    setAllReportData([]);
    setAllReportRange([dayjs().startOf('month'), dayjs().endOf('month')]);
    setAllReportModalOpen(true);
  };

  const loadAllReport = async () => {
    if (!allReportRange || allReportRange.length < 2) return;
    setAllReportLoading(true);
    try {
      const startDate = allReportRange[0].format('YYYY-MM-DD');
      const endDate = allReportRange[1].format('YYYY-MM-DD');
      const result = await window.electronAPI.employees.getAllReport(startDate, endDate);
      if (result.success) {
        setAllReportData(result.data || []);
      } else {
        toast.error(result.error || t('common.error'));
      }
    } catch (err) {
      toast.error(t('common.error'));
    } finally {
      setAllReportLoading(false);
    }
  };

  const handlePrintEmployeeReport = () => {
    if (!reportData || !reportEmployee) return;
    const from = reportRange?.[0]?.format('YYYY-MM-DD') || '';
    const to   = reportRange?.[1]?.format('YYYY-MM-DD') || '';
    const roleMap = { barber: 'حلاق', manager: 'مدير', assistant: 'مساعد حلاق', receptionist: 'استقبال' };
    const role = roleMap[reportEmployee.role] || reportEmployee.role;

    let body = '';
    if (reportEmployee.role === 'assistant') {
      body = `
        <p><strong>المصروف اليومي:</strong> ${reportEmployee.daily_allowance || 0} جنيه</p>
        <p><strong>المصروف الأسبوعي:</strong> ${reportEmployee.weekly_allowance || 0} جنيه</p>
        <p style="font-size:20px; color:#333"><strong>إجمالي المدفوع في الفترة: ${(reportData.totalPaid || 0).toFixed(2)} جنيه</strong></p>
        <hr/>
        <h3>سجل الدفعات</h3>
        <table border="1" cellpadding="6" cellspacing="0" style="width:100%; border-collapse:collapse">
          <thead><tr><th>التاريخ</th><th>النوع</th><th>المبلغ</th><th>ملاحظات</th></tr></thead>
          <tbody>${(reportData.payments || []).map(p =>
            `<tr><td>${p.payment_date}</td><td>${p.payment_type === 'daily' ? 'يومي' : 'أسبوعي'}</td><td>${(p.amount || 0).toFixed(2)} ج</td><td>${p.notes || ''}</td></tr>`
          ).join('')}</tbody>
        </table>`;
    } else {
      const pct = reportData.commissionPct || 50;
      const net = ((reportData.employeeShare || 0) - (reportData.totalLoans || 0)).toFixed(2);
      body = `
        <p><strong>نسبة العمولة:</strong> ${pct}%</p>
        <p><strong>عدد الخدمات:</strong> ${reportData.totalServices || 0}</p>
        <p><strong>إجمالي المبيعات:</strong> ${(reportData.totalSales || 0).toFixed(2)} جنيه</p>
        <p><strong>نصيب الموظف (${pct}%):</strong> ${(reportData.employeeShare || 0).toFixed(2)} جنيه</p>
        ${reportData.totalLoans > 0 ? `<p><strong>إجمالي السلف:</strong> ${(reportData.totalLoans).toFixed(2)} جنيه</p>` : ''}
        <p style="font-size:20px; color:#333"><strong>الصافي: ${net} جنيه</strong></p>
        <hr/>
        <h3>تفاصيل الخدمات</h3>
        <table border="1" cellpadding="6" cellspacing="0" style="width:100%; border-collapse:collapse">
          <thead><tr><th>رقم الفاتورة</th><th>العميل</th><th>التاريخ</th><th>الخدمة</th><th>سعر الخدمة</th><th>نصيب الموظف</th></tr></thead>
          <tbody>${(reportData.invoices || []).map(i =>
            `<tr><td>${i.invoice_number}</td><td>${i.customer_name || 'عميل عادي'}</td><td>${i.invoice_date}</td><td>${i.service_name}</td><td>${(i.service_price||0).toFixed(2)} ج</td><td>${(i.employee_share||0).toFixed(2)} ج</td></tr>`
          ).join('')}</tbody>
        </table>`;
    }

    const win = window.open('', '_blank', 'width=800,height=600');
    win.document.write(`<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8"><title>كشف راتب — ${reportEmployee.name}</title>
      <style>body{font-family:Arial,sans-serif;padding:24px;direction:rtl}h1,h2{color:#333}table{width:100%;border-collapse:collapse}th{background:#f0f0f0}</style>
      </head><body>
      <h1>كشف راتب الموظف</h1>
      <p><strong>الاسم:</strong> ${reportEmployee.name} &nbsp;&nbsp; <strong>الدور:</strong> ${role}</p>
      <p><strong>الفترة:</strong> من ${from} إلى ${to}</p>
      <hr/>${body}
      <script>window.onload=()=>window.print();</script>
      </body></html>`);
    win.document.close();
  };

  const handlePrintAllReport = () => {
    if (!allReportData.length) return;
    const from = allReportRange?.[0]?.format('YYYY-MM-DD') || '';
    const to   = allReportRange?.[1]?.format('YYYY-MM-DD') || '';
    const roleMap = { barber: 'حلاق', manager: 'مدير', assistant: 'مساعد', receptionist: 'استقبال' };
    const totalShare = allReportData.reduce((s, e) => s + (e.employee_share || 0), 0);
    const rows = allReportData.map(e => {
      const pct = e.commission_value || (e.role === 'manager' ? 100 : 50);
      const share = e.role === 'assistant'
        ? `يومي: ${e.daily_allowance || 0} ج / أسبوعي: ${e.weekly_allowance || 0} ج`
        : `${(e.employee_share || 0).toFixed(2)} ج (${pct}%)`;
      return `<tr><td>${e.name}</td><td>${roleMap[e.role] || e.role}</td><td>${e.total_services || 0}</td><td>${(e.total_sales || 0).toFixed(2)} ج</td><td>${share}</td></tr>`;
    }).join('');

    const win = window.open('', '_blank', 'width=800,height=600');
    win.document.write(`<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8"><title>كشف رواتب جميع الموظفين</title>
      <style>body{font-family:Arial,sans-serif;padding:24px;direction:rtl}table{width:100%;border-collapse:collapse}th{background:#f0f0f0}td,th{padding:6px;border:1px solid #ccc}</style>
      </head><body>
      <h1>كشف رواتب جميع الموظفين</h1>
      <p><strong>الفترة:</strong> من ${from} إلى ${to}</p>
      <table><thead><tr><th>الاسم</th><th>الدور</th><th>الخدمات</th><th>المبيعات</th><th>النصيب</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td colspan="4" style="text-align:right;font-weight:bold">إجمالي نصيب الموظفين:</td><td style="font-weight:bold">${totalShare.toFixed(2)} ج</td></tr></tfoot>
      </table>
      <script>window.onload=()=>window.print();</script>
      </body></html>`);
    win.document.close();
  };

  // ==================== Table Columns ====================

  const handleReorder = async (index, direction) => {
    const newList = [...employees];
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= newList.length) return;
    // Swap display_order values
    const tempOrder = newList[index].display_order;
    newList[index].display_order = newList[swapIndex].display_order;
    newList[swapIndex].display_order = tempOrder;
    // Swap positions in array
    [newList[index], newList[swapIndex]] = [newList[swapIndex], newList[index]];
    setEmployees(newList);
    // Persist to DB
    const orderedList = newList.map((emp, i) => ({
      id: emp.id,
      display_order: emp.display_order
    }));
    await window.electronAPI.employees.reorder(orderedList);
  };

  const columns = [
    {
      title: 'الترتيب',
      key: 'order',
      align: 'center',
      width: 80,
      render: (_, record, index) => (
        <Space size={2}>
          <Button
            type="text"
            size="small"
            icon={<ArrowUpOutlined />}
            disabled={index === 0}
            onClick={() => handleReorder(index, 'up')}
            style={{ color: index === 0 ? '#555' : '#C3B091' }}
          />
          <Button
            type="text"
            size="small"
            icon={<ArrowDownOutlined />}
            disabled={index === employees.length - 1}
            onClick={() => handleReorder(index, 'down')}
            style={{ color: index === employees.length - 1 ? '#555' : '#C3B091' }}
          />
        </Space>
      )
    },
    {
      title: t('employees.employeeName'),
      dataIndex: 'name',
      key: 'name',
      render: (text, record) => (
        <Space>
          <IdcardOutlined style={{ color: '#C3B091' }} />
          <Text strong style={{ color: record.is_active ? '#FAE3BB' : '#888' }}>
            {text}
          </Text>
        </Space>
      )
    },
    {
      title: t('employees.employeePhone'),
      dataIndex: 'phone',
      key: 'phone',
      render: (v) => v || '-'
    },
    {
      title: t('employees.role'),
      dataIndex: 'role',
      key: 'role',
      render: (v) => {
        const map = {
          barber: { label: 'حلاق', color: 'blue' },
          manager: { label: 'مدير', color: 'purple' },
          assistant: { label: 'مساعد حلاق', color: 'cyan' },
          receptionist: { label: 'استقبال', color: 'green' }
        };
        const info = map[v] || { label: v, color: 'default' };
        return <Tag color={info.color}>{info.label}</Tag>;
      }
    },
    {
      title: 'نظام الأجر',
      key: 'salary_info',
      align: 'center',
      render: (_, record) => {
        if (record.role === 'manager') {
          return <Tag color="gold">مدير — كامل المبلغ</Tag>;
        }
        if (record.role === 'assistant') {
          const daily = record.daily_allowance || 0;
          const weekly = record.weekly_allowance || 0;
          return (
            <Space direction="vertical" size={0} style={{ fontSize: 12 }}>
              <span style={{ color: '#73d13d' }}>يومي: <strong>{daily} جنيه</strong></span>
              <span style={{ color: '#ffa940' }}>أسبوعي: <strong>{weekly} جنيه</strong></span>
            </Space>
          );
        }
        // barber or other
        return <Tag color="gold">{record.commission_value ?? 50}%</Tag>;
      }
    },
    {
      title: t('common.status'),
      dataIndex: 'is_active',
      key: 'is_active',
      align: 'center',
      render: (active) =>
        active ? (
          <Badge status="success" text={t('common.active')} />
        ) : (
          <Badge status="default" text={t('common.inactive')} />
        )
    },
    {
      title: t('common.actions'),
      key: 'actions',
      align: 'center',
      width: 200,
      render: (_, record) => (
        <Space size="small">
          <Button
            size="small"
            icon={<BarChartOutlined />}
            onClick={() => openReport(record)}
            title={t('employees.employeeReport')}
          />
          {record.role === 'assistant' && (
            <Tooltip title="تسجيل دفعة">
              <Button
                size="small"
                icon={<WalletOutlined />}
                style={{ color: '#73d13d', borderColor: '#73d13d' }}
                onClick={() => openPayModal(record)}
              />
            </Tooltip>
          )}
          <Tooltip title="تسجيل سلفة">
            <Button
              size="small"
              icon={<CreditCardOutlined />}
              style={{ color: '#ff7a00', borderColor: '#ff7a00' }}
              onClick={() => openLoanModal(record)}
            />
          </Tooltip>
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => openEditModal(record)}
          />
          <Button
            size="small"
            icon={record.is_active ? <StopOutlined /> : <CheckCircleOutlined />}
            onClick={() => handleToggleActive(record)}
            style={{ color: record.is_active ? '#ff7875' : '#52c41a' }}
          />
          <Button
            size="small"
            danger
            icon={<DeleteOutlined />}
            onClick={() => handleDelete(record)}
          />
        </Space>
      )
    }
  ];

  // All-report table columns
  const allReportColumns = [
    {
      title: t('employees.employeeName'),
      dataIndex: 'name',
      key: 'name',
      render: (text) => <Text strong>{text}</Text>
    },
    {
      title: 'الدور',
      dataIndex: 'role',
      key: 'role',
      render: (v) => {
        const map = { barber: 'حلاق', manager: 'مدير', assistant: 'مساعد', receptionist: 'استقبال' };
        return <Tag color="blue">{map[v] || v}</Tag>;
      }
    },
    {
      title: t('employees.totalServices'),
      dataIndex: 'total_services',
      key: 'total_services',
      align: 'center'
    },
    {
      title: 'إجمالي مبيعاته (خدمات فقط)',
      dataIndex: 'total_sales',
      key: 'total_sales',
      align: 'center',
      render: (v) => `${(v || 0).toFixed(2)} جنيه`
    },
    {
      title: 'نصيبه',
      dataIndex: 'employee_share',
      key: 'employee_share',
      align: 'center',
      render: (v, record) => {
        if (record.role === 'assistant') {
          return (
            <Space direction="vertical" size={0} style={{ fontSize: 12 }}>
              <span style={{ color: '#73d13d' }}>يومي: {record.daily_allowance || 0} ج</span>
              <span style={{ color: '#ffa940' }}>أسبوعي: {record.weekly_allowance || 0} ج</span>
            </Space>
          );
        }
        const pct = record.commission_value || (record.role === 'manager' ? 100 : 50);
        return (
          <Space direction="vertical" size={0}>
            <Text strong style={{ color: '#FCE999', fontSize: 15 }}>
              {(v || 0).toFixed(2)} جنيه
            </Text>
            <Text type="secondary" style={{ fontSize: 11 }}>({pct}%)</Text>
          </Space>
        );
      }
    }
  ];

  // Report detail table
  const reportDetailColumns = [
    { title: 'رقم الفاتورة', dataIndex: 'invoice_number', key: 'invoice_number' },
    { title: 'العميل', dataIndex: 'customer_name', key: 'customer_name', render: (v) => v || 'عميل عادي' },
    { title: 'التاريخ', dataIndex: 'invoice_date', key: 'invoice_date' },
    { title: 'الخدمة', dataIndex: 'service_name', key: 'service_name' },
    {
      title: 'سعر الخدمة',
      dataIndex: 'service_price',
      key: 'service_price',
      align: 'center',
      render: (v) => `${(v || 0).toFixed(2)} جنيه`
    },
    {
      title: 'نصيب الموظف',
      dataIndex: 'employee_share',
      key: 'employee_share',
      align: 'center',
      render: (v, row) => {
        const pct = reportData?.commissionPct || 50;
        return (
          <Space direction="vertical" size={0}>
            <Text style={{ color: '#C3B091' }}>{(v || 0).toFixed(2)} جنيه</Text>
            <Text type="secondary" style={{ fontSize: 11 }}>({pct}%)</Text>
          </Space>
        );
      }
    }
  ];

  // Columns for assistant payment history in individual report
  const paymentHistoryColumns = [
    { title: 'التاريخ', dataIndex: 'payment_date', key: 'payment_date' },
    {
      title: 'النوع',
      dataIndex: 'payment_type',
      key: 'payment_type',
      render: (v) => v === 'daily' ? <Tag color="green">يومي</Tag> : <Tag color="orange">أسبوعي</Tag>
    },
    {
      title: 'المبلغ',
      dataIndex: 'amount',
      key: 'amount',
      align: 'center',
      render: (v) => <Text strong style={{ color: '#73d13d' }}>{(v || 0).toFixed(2)} جنيه</Text>
    },
    { title: 'ملاحظات', dataIndex: 'notes', key: 'notes', render: (v) => v || '-' }
  ];

  // Columns for loan history in individual report
  const loanHistoryColumns = [
    { title: 'تاريخ السلفة', dataIndex: 'loan_date', key: 'loan_date' },
    {
      title: 'المبلغ',
      dataIndex: 'amount',
      key: 'amount',
      align: 'center',
      render: (v) => <Text strong style={{ color: '#ff7a00' }}>{(v || 0).toFixed(2)} جنيه</Text>
    },
    { title: 'السبب', dataIndex: 'reason', key: 'reason', render: (v) => v || '-' }
  ];

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={2} style={{ margin: 0 }}>{t('employees.title')}</Title>
        <Space>
          <Button icon={<BarChartOutlined />} onClick={openAllReport}>
            {t('employees.allEmployeesReport')}
          </Button>
          <Button icon={<ReloadOutlined />} onClick={loadEmployees} />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openAddModal}
            style={{ backgroundColor: '#C3B091', borderColor: '#C3B091', color: '#121212' }}
          >
            {t('employees.addEmployee')}
          </Button>
        </Space>
      </div>

      <Card>
        <Table
          dataSource={employees}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{ pageSize: 15 }}
          locale={{ emptyText: t('common.noData') }}
        />
      </Card>

      {/* ==================== Add / Edit Modal ==================== */}
      <Modal
        title={editingEmployee ? t('employees.editEmployee') : t('employees.addEmployee')}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        footer={null}
        width={520}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleFormSubmit}
          initialValues={{ role: 'barber', commission_value: 50 }}
          onValuesChange={(changed) => {
            if (changed.role !== undefined) {
              setFormRole(changed.role);
              // set sensible defaults when switching role
              if (changed.role === 'barber') form.setFieldsValue({ commission_value: 50 });
              if (changed.role === 'manager') form.setFieldsValue({ commission_value: 100 });
            }
          }}
        >
          <Row gutter={16}>
            <Col span={14}>
              <Form.Item
                name="name"
                label={t('employees.employeeName')}
                rules={[{ required: true, message: t('messages.requiredField') }]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col span={10}>
              <Form.Item name="phone" label={t('employees.employeePhone')}>
                <Input />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="role" label={t('employees.role')}>
            <Select>
              <Select.Option value="barber">حلاق</Select.Option>
              <Select.Option value="assistant">مساعد حلاق</Select.Option>
              <Select.Option value="receptionist">استقبال</Select.Option>
              <Select.Option value="manager">مدير</Select.Option>
            </Select>
          </Form.Item>

          {/* Barber: configurable commission percentage */}
          {(formRole === 'barber' || formRole === 'receptionist') && (
            <Form.Item
              name="commission_value"
              label={
                <span>
                  <DollarOutlined style={{ marginLeft: 4 }} />
                  نسبة العمولة (%)
                </span>
              }
              rules={[{ required: true, message: 'أدخل النسبة' }]}
              extra="نسبة مئوية يأخدها الحلاق من كل خدمة يقدمها"
            >
              <InputNumber
                min={0}
                max={100}
                formatter={(v) => `${v}%`}
                parser={(v) => v.replace('%', '')}
                style={{ width: '100%' }}
              />
            </Form.Item>
          )}

          {/* Manager: full amount note */}
          {formRole === 'manager' && (
            <div style={{ background: '#2a1a3e', borderRadius: 8, padding: '10px 14px', marginBottom: 16, border: '1px solid #722ed1' }}>
              <Text style={{ color: '#b37feb' }}>⚠️ المدير يأخد كامل المبلغ من الخدمات التي يقدمها (100%)</Text>
            </div>
          )}

          {/* Assistant: daily + weekly allowance */}
          {formRole === 'assistant' && (
            <>
              <Row gutter={16}>
                <Col span={12}>
                  <Form.Item
                    name="daily_allowance"
                    label="المصروف اليومي (جنيه)"
                    extra="مبلغ ثابت يومي"
                  >
                    <InputNumber min={0} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    name="weekly_allowance"
                    label="المصروف الأسبوعي (جنيه)"
                    extra="مبلغ ثابت أسبوعي"
                  >
                    <InputNumber min={0} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
              <div style={{ background: '#1a2a1a', borderRadius: 8, padding: '10px 14px', marginBottom: 16, border: '1px solid #389e0d' }}>
                <Text style={{ color: '#95de64', fontSize: 12 }}>ℹ️ مساعد الحلاق ليس له نسبة عمولة. يتم تسجيل المصروف اليومي/الأسبوعي يدويًا من زر المحفظة.</Text>
              </div>
            </>
          )}

          <Form.Item style={{ marginBottom: 0, marginTop: 16 }}>
            <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
              <Button onClick={() => setModalOpen(false)}>{t('common.cancel')}</Button>
              <Button
                type="primary"
                htmlType="submit"
                style={{ backgroundColor: '#C3B091', borderColor: '#C3B091', color: '#121212' }}
              >
                {t('common.save')}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      {/* ==================== Employee Report Modal ==================== */}
      <Modal
        title={`${t('employees.employeeReport')} — ${reportEmployee?.name || ''}`}
        open={reportModalOpen}
        onCancel={() => setReportModalOpen(false)}
        footer={null}
        width={820}
      >
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Space wrap>
            <RangePicker
              value={reportRange}
              onChange={(val) => setReportRange(val)}
              format="YYYY-MM-DD"
            />
            <Button
              type="primary"
              onClick={loadReport}
              loading={reportLoading}
              style={{ backgroundColor: '#C3B091', borderColor: '#C3B091', color: '#121212' }}
            >
              عرض
            </Button>
            {reportData && (
              <Button icon={<PrinterOutlined />} onClick={handlePrintEmployeeReport}>
                طباعة القسيمة
              </Button>
            )}
          </Space>

          {reportData && (
            <>
              {reportData.employee?.role === 'assistant' ? (
                // Assistant: show allowance info + payment history
                <>
                  <Row gutter={16}>
                    <Col span={8}>
                      <Statistic
                        title="المصروف اليومي"
                        value={reportData.employee?.daily_allowance || 0}
                        suffix="جنيه"
                        valueStyle={{ color: '#73d13d' }}
                      />
                    </Col>
                    <Col span={8}>
                      <Statistic
                        title="المصروف الأسبوعي"
                        value={reportData.employee?.weekly_allowance || 0}
                        suffix="جنيه"
                        valueStyle={{ color: '#ffa940' }}
                      />
                    </Col>
                    <Col span={8}>
                      <Statistic
                        title="إجمالي المدفوع في الفترة"
                        value={(reportData.totalPaid || 0).toFixed(2)}
                        suffix="جنيه"
                        valueStyle={{ color: '#FAE3BB', fontWeight: 'bold', fontSize: 22 }}
                      />
                    </Col>
                  </Row>
                  <Divider style={{ margin: '8px 0' }}>سجل الدفعات</Divider>
                  <Table
                    dataSource={reportData.payments || []}
                    columns={paymentHistoryColumns}
                    rowKey="id"
                    pagination={{ pageSize: 10 }}
                    size="small"
                    locale={{ emptyText: 'لا توجد دفعات مسجلة' }}
                  />
                  {/* Loans section */}
                  <Divider style={{ margin: '8px 0', borderColor: '#ff7a00' }}>
                    <Space style={{ color: '#ff7a00' }}>
                      <CreditCardOutlined />
                      سجل السلف
                      {reportData.totalLoans > 0 && (
                        <Tag color="orange">إجمالي: {(reportData.totalLoans).toFixed(2)} ج</Tag>
                      )}
                    </Space>
                  </Divider>
                  <Table
                    dataSource={reportData.loans || []}
                    columns={loanHistoryColumns}
                    rowKey="id"
                    pagination={false}
                    size="small"
                    locale={{ emptyText: 'لا توجد سلف في هذه الفترة' }}
                  />
                </>
              ) : (
                // Barber / Manager: show commission
                <>
                  <Row gutter={16}>
                    <Col span={6}>
                      <Statistic
                        title={t('employees.totalServices')}
                        value={reportData.totalServices}
                        valueStyle={{ color: '#FCE999' }}
                      />
                    </Col>
                    <Col span={6}>
                      <Statistic
                        title="إجمالي مبيعاته"
                        value={(reportData.totalSales || 0).toFixed(2)}
                        suffix="ج"
                        valueStyle={{ color: '#82c91e' }}
                      />
                    </Col>
                    <Col span={6}>
                      <Statistic
                        title={`العمولة (${reportData.commissionPct || 50}%)`}
                        value={(reportData.employeeShare || 0).toFixed(2)}
                        suffix="ج"
                        valueStyle={{ color: '#FAE3BB', fontWeight: 'bold' }}
                      />
                    </Col>
                    <Col span={6}>
                      <Statistic
                        title="الصافي (بعد السلف)"
                        value={((reportData.employeeShare || 0) - (reportData.totalLoans || 0)).toFixed(2)}
                        suffix="ج"
                        valueStyle={{ color: ((reportData.employeeShare || 0) - (reportData.totalLoans || 0)) >= 0 ? '#52c41a' : '#f5222d', fontWeight: 'bold' }}
                      />
                    </Col>
                  </Row>
                  <Divider style={{ margin: '8px 0' }}>تفاصيل الفواتير</Divider>
                  <Table
                    dataSource={reportData.invoices || []}
                    columns={reportDetailColumns}
                    rowKey={(row, i) => i}
                    pagination={{ pageSize: 10 }}
                    size="small"
                    locale={{ emptyText: t('common.noData') }}
                  />
                  {/* Loans section */}
                  {(reportData.loans?.length > 0 || true) && (
                    <>
                      <Divider style={{ margin: '8px 0', borderColor: '#ff7a00' }}>
                        <Space style={{ color: '#ff7a00' }}>
                          <CreditCardOutlined />
                          سجل السلف
                          {reportData.totalLoans > 0 && (
                            <Tag color="orange">إجمالي: {(reportData.totalLoans).toFixed(2)} ج</Tag>
                          )}
                        </Space>
                      </Divider>
                      <Table
                        dataSource={reportData.loans || []}
                        columns={loanHistoryColumns}
                        rowKey="id"
                        pagination={false}
                        size="small"
                        locale={{ emptyText: 'لا توجد سلف في هذه الفترة' }}
                      />
                    </>
                  )}
                </>
              )}
            </>
          )}
        </Space>
      </Modal>

      {/* ==================== All Employees Report Modal ==================== */}
      <Modal
        title={t('employees.allEmployeesReport')}
        open={allReportModalOpen}
        onCancel={() => setAllReportModalOpen(false)}
        footer={null}
        width={900}
      >
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Space wrap>
            <RangePicker
              value={allReportRange}
              onChange={(val) => setAllReportRange(val)}
              format="YYYY-MM-DD"
            />
            <Button
              type="primary"
              onClick={loadAllReport}
              loading={allReportLoading}
              style={{ backgroundColor: '#C3B091', borderColor: '#C3B091', color: '#121212' }}
            >
              عرض
            </Button>
            {allReportData.length > 0 && (
              <Button icon={<PrinterOutlined />} onClick={handlePrintAllReport}>
                طباعة الكشف
              </Button>
            )}
          </Space>

          {allReportData.length > 0 && (
            <>
              {/* Summary Row */}
              <Row gutter={16}>
                <Col span={8}>
                  <Statistic
                    title="إجمالي الخدمات"
                    value={allReportData.reduce((s, e) => s + (e.total_services || 0), 0)}
                    valueStyle={{ color: '#FCE999' }}
                  />
                </Col>
                <Col span={8}>
                  <Statistic
                    title="إجمالي المبيعات (خدمات فقط)"
                    value={allReportData.reduce((s, e) => s + (e.total_sales || 0), 0).toFixed(2)}
                    suffix="جنيه"
                    valueStyle={{ color: '#82c91e' }}
                  />
                </Col>
                <Col span={8}>
                  <Statistic
                    title="إجمالي نصيب الموظفين (خدمات فقط)"
                    value={allReportData.reduce((s, e) => s + (e.employee_share || 0), 0).toFixed(2)}
                    suffix="جنيه"
                    valueStyle={{ color: '#FAE3BB', fontWeight: 'bold' }}
                  />
                </Col>
              </Row>

              <Table
                dataSource={allReportData}
                columns={allReportColumns}
                rowKey="id"
                pagination={false}
                size="small"
                locale={{ emptyText: t('common.noData') }}
              />
            </>
          )}

          {allReportData.length === 0 && !allReportLoading && (
            <Text type="secondary" style={{ display: 'block', textAlign: 'center', padding: '24px 0' }}>
              اختر الفترة الزمنية وانقر "عرض"
            </Text>
          )}
        </Space>
      </Modal>
      {PasswordModal}

      {/* ==================== Pay Modal (Assistants) ==================== */}
      <Modal
        title={
          <Space>
            <WalletOutlined style={{ color: '#73d13d' }} />
            <span>تسجيل دفعة — {payModalEmployee?.name}</span>
          </Space>
        }
        open={payModalOpen}
        onCancel={() => setPayModalOpen(false)}
        footer={null}
        width={440}
      >
        {payModalEmployee && (
          <div style={{ background: '#1a2a1a', borderRadius: 8, padding: '8px 12px', marginBottom: 16 }}>
            <Space split="|">
              <Text style={{ color: '#73d13d', fontSize: 12 }}>يومي: <strong>{payModalEmployee.daily_allowance || 0} ج</strong></Text>
              <Text style={{ color: '#ffa940', fontSize: 12 }}>أسبوعي: <strong>{payModalEmployee.weekly_allowance || 0} ج</strong></Text>
            </Space>
          </div>
        )}
        <Form
          form={payForm}
          layout="vertical"
          onFinish={handleAddPayment}
        >
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="payment_type"
                label="نوع الدفعة"
                rules={[{ required: true }]}
              >
                <Select
                  onChange={(val) => {
                    const emp = payModalEmployee;
                    if (val === 'daily') payForm.setFieldsValue({ amount: emp?.daily_allowance || 0 });
                    else payForm.setFieldsValue({ amount: emp?.weekly_allowance || 0 });
                  }}
                >
                  <Select.Option value="daily">يومي</Select.Option>
                  <Select.Option value="weekly">أسبوعي</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="payment_date"
                label="التاريخ"
                rules={[{ required: true }]}
              >
                <Input type="date" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="amount"
            label="المبلغ (جنيه)"
            rules={[{ required: true, message: 'أدخل المبلغ' }]}
          >
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="notes" label="ملاحظات (اختياري)">
            <Input />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0, marginTop: 8 }}>
            <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
              <Button onClick={() => setPayModalOpen(false)}>إلغاء</Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={payLoading}
                style={{ backgroundColor: '#73d13d', borderColor: '#73d13d', color: '#000' }}
              >
                تسجيل الدفعة
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
      {/* ==================== Loan Modal (All Employees) ==================== */}
      <Modal
        title={
          <Space>
            <CreditCardOutlined style={{ color: '#ff7a00' }} />
            <span>تسجيل سلفة — {loanEmployee?.name}</span>
          </Space>
        }
        open={loanModalOpen}
        onCancel={() => setLoanModalOpen(false)}
        footer={null}
        width={420}
      >
        <Form
          form={loanForm}
          layout="vertical"
          onFinish={handleAddLoan}
        >
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="amount"
                label="مبلغ السلفة (جنيه)"
                rules={[{ required: true, message: 'أدخل المبلغ' }]}
              >
                <InputNumber min={1} style={{ width: '100%' }} placeholder="0" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="loan_date"
                label="تاريخ السلفة"
                rules={[{ required: true }]}
              >
                <Input type="date" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="reason" label="السبب / الملاحظات (اختياري)">
            <Input placeholder="مثال: ظروف شخصية، مصاريف طارئة..." />
          </Form.Item>
          <div style={{ background: '#2a1a0a', borderRadius: 8, padding: '8px 12px', marginBottom: 12, border: '1px solid #d46b08' }}>
            <Text style={{ color: '#ffa940', fontSize: 12 }}>⚠️ سيتم تسجيل السلفة في سجل الموظف وستظهر في تقريره الشهري.</Text>
          </div>
          <Form.Item style={{ marginBottom: 0 }}>
            <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
              <Button onClick={() => setLoanModalOpen(false)}>إلغاء</Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={loanLoading}
                style={{ backgroundColor: '#ff7a00', borderColor: '#ff7a00', color: '#fff' }}
              >
                تسجيل السلفة
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>    </div>
  );
}

export default Employees;
