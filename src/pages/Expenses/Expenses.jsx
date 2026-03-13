import React, { useState, useEffect } from 'react';
import {
  Card,
  Button,
  Table,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  DatePicker,
  Statistic,
  Row,
  Col,
  Tag,
  Space,
  Popconfirm,
  Typography,
  Divider,
  Progress,
  Tooltip
} from 'antd';
import {
  PlusOutlined,
  DeleteOutlined,
  DownloadOutlined,
  ReloadOutlined,
  WalletOutlined,
  SettingOutlined
} from '@ant-design/icons';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';
import { usePasswordConfirm } from '../../hooks/usePasswordConfirm';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

const CATEGORIES = [
  { value: 'rent', label: 'إيجار' },
  { value: 'utilities', label: 'كهرباء / مياه / غاز' },
  { value: 'supplies', label: 'مستلزمات وموارد' },
  { value: 'salaries', label: 'رواتب' },
  { value: 'maintenance', label: 'صيانة' },
  { value: 'marketing', label: 'تسويق' },
  { value: 'other', label: 'أخرى' }
];

const categoryLabel = (v) => CATEGORIES.find(c => c.value === v)?.label || v;
const categoryColor = (v) => ({ rent: 'red', utilities: 'orange', supplies: 'blue', salaries: 'purple', maintenance: 'cyan', marketing: 'green', other: 'default' }[v] || 'default');

const Expenses = () => {
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [dateRange, setDateRange] = useState([dayjs().startOf('month'), dayjs().endOf('day')]);
  const [summary, setSummary] = useState({ total: 0, count: 0 });
  const [form] = Form.useForm();
  const [budgetForm] = Form.useForm();
  const [budgets, setBudgets] = useState({});
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const { confirmWithPassword, PasswordModal } = usePasswordConfirm();

  useEffect(() => {
    loadExpenses();
    loadBudgets();
  }, [dateRange]);

  const loadBudgets = async () => {
    try {
      const result = await window.electronAPI.db.get(
        `SELECT value FROM settings WHERE key = 'expenses_monthly_budget'`
      );
      if (result?.data?.value) {
        const parsed = JSON.parse(result.data.value);
        setBudgets(parsed || {});
        budgetForm.setFieldsValue(parsed || {});
      }
    } catch {}
  };

  const saveBudgets = async (values) => {
    try {
      const clean = {};
      Object.entries(values).forEach(([k, v]) => { if (v > 0) clean[k] = v; });
      await window.electronAPI.db.run(
        `INSERT OR REPLACE INTO settings (key, value) VALUES ('expenses_monthly_budget', ?)`,
        [JSON.stringify(clean)]
      );
      setBudgets(clean);
      setBudgetModalOpen(false);
      toast.success('تم حفظ الميزانية الشهرية');
    } catch {
      toast.error('فشل حفظ الميزانية');
    }
  };

  // Category totals for budget comparison (current period)
  const categoryTotals = CATEGORIES.map(cat => {
    const spent = expenses.filter(e => e.category === cat.value).reduce((s, e) => s + (e.amount || 0), 0);
    const budget = budgets[cat.value] || 0;
    const pct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : null;
    return { ...cat, spent, budget, pct };
  }).filter(c => c.spent > 0 || c.budget > 0);

  const loadExpenses = async () => {
    try {
      setLoading(true);
      const startDate = dateRange[0].format('YYYY-MM-DD');
      const endDate = dateRange[1].format('YYYY-MM-DD');

      const result = await window.electronAPI.db.query(
        `SELECT * FROM expenses WHERE date BETWEEN ? AND ? ORDER BY date DESC, id DESC`,
        [startDate, endDate]
      );

      const rows = result.data || [];
      setExpenses(rows);

      const total = rows.reduce((sum, r) => sum + (r.amount || 0), 0);
      setSummary({ total, count: rows.length });
    } catch (err) {
      console.error('Load expenses error:', err);
      toast.error('فشل تحميل المصروفات');
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async (values) => {
    try {
      setSubmitting(true);
      await window.electronAPI.db.run(
        `INSERT INTO expenses (amount, category, description, paid_to, date) VALUES (?, ?, ?, ?, ?)`,
        [
          values.amount,
          values.category,
          values.description || '',
          values.paid_to || '',
          values.date ? values.date.format('YYYY-MM-DD') : dayjs().format('YYYY-MM-DD')
        ]
      );
      toast.success('تم إضافة المصروف');
      setModalOpen(false);
      form.resetFields();
      loadExpenses();
    } catch (err) {
      console.error('Add expense error:', err);
      toast.error('فشل إضافة المصروف');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (id) => {
    confirmWithPassword(async () => {
      try {
        await window.electronAPI.db.run(`DELETE FROM expenses WHERE id = ?`, [id]);
        toast.success('تم الحذف');
        loadExpenses();
      } catch (err) {
        toast.error('فشل الحذف');
      }
    });
  };

  const handleExportCSV = () => {
    const bom = '\uFEFF';
    const headers = ['التاريخ', 'الفئة', 'المبلغ (جنيه)', 'الوصف', 'المدفوع لـ'];
    const rows = expenses.map(r => [
      r.date,
      categoryLabel(r.category),
      (r.amount || 0).toFixed(2),
      r.description || '',
      r.paid_to || ''
    ]);
    const csv = bom + [headers, ...rows].map(row => row.map(v => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `مصروفات_${dateRange[0].format('YYYY-MM-DD')}_${dateRange[1].format('YYYY-MM-DD')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('تم التصدير');
  };

  const columns = [
    {
      title: 'التاريخ',
      dataIndex: 'date',
      key: 'date',
      width: 110,
      render: d => dayjs(d).format('DD/MM/YYYY')
    },
    {
      title: 'الفئة',
      dataIndex: 'category',
      key: 'category',
      render: v => <Tag color={categoryColor(v)}>{categoryLabel(v)}</Tag>
    },
    {
      title: 'المبلغ',
      dataIndex: 'amount',
      key: 'amount',
      align: 'right',
      render: v => <Text strong style={{ color: '#ff4d4f' }}>{(v || 0).toFixed(2)} ج</Text>
    },
    {
      title: 'الوصف',
      dataIndex: 'description',
      key: 'description',
      render: v => v || <Text type="secondary">—</Text>
    },
    {
      title: 'المدفوع لـ',
      dataIndex: 'paid_to',
      key: 'paid_to',
      render: v => v || <Text type="secondary">—</Text>
    },
    {
      title: 'حذف',
      key: 'actions',
      width: 80,
      render: (_, record) => (
        <Popconfirm
          title="هل أنت متأكد من حذف هذا المصروف؟"
          onConfirm={() => handleDelete(record.id)}
          okText="نعم"
          cancelText="لا"
        >
          <Button danger size="small" icon={<DeleteOutlined />} />
        </Popconfirm>
      )
    }
  ];

  return (
    <div style={{ padding: 24 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Title level={2} style={{ margin: 0 }}>
          <WalletOutlined /> المصروفات
        </Title>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={loadExpenses}>تحديث</Button>
          <Button icon={<DownloadOutlined />} onClick={handleExportCSV}>تصدير CSV</Button>
          <Button icon={<SettingOutlined />} onClick={() => setBudgetModalOpen(true)}>ميزانية شهرية</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { form.resetFields(); setModalOpen(true); }}>
            إضافة مصروف
          </Button>
        </Space>
      </div>

      {/* Date filter */}
      <Card className="card" style={{ marginBottom: 16 }}>
        <Space wrap>
          <Text>الفترة:</Text>
          <RangePicker
            value={dateRange}
            onChange={v => v && setDateRange(v)}
            format="DD/MM/YYYY"
          />
        </Space>
      </Card>

      {/* Summary */}
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12}>
          <Card className="card">
            <Statistic
              title="إجمالي المصروفات"
              value={(summary.total || 0).toFixed(2)}
              suffix="جنيه"
              valueStyle={{ color: '#ff4d4f', fontSize: 28, fontWeight: 'bold' }}
              prefix={<WalletOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12}>
          <Card className="card">
            <Statistic
              title="عدد السجلات"
              value={summary.count}
              valueStyle={{ color: '#FCE999', fontSize: 28, fontWeight: 'bold' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Budget Breakdown */}
      {categoryTotals.length > 0 && (
        <Card className="card" style={{ marginBottom: 16 }} title="متابعة الميزانية الشهرية">
          <Row gutter={[12, 12]}>
            {categoryTotals.map(cat => (
              <Col key={cat.value} xs={24} sm={12} md={8}>
                <div style={{
                  padding: '10px 14px', borderRadius: 8,
                  background: cat.pct === null ? 'rgba(255,255,255,0.04)' : cat.pct >= 90 ? 'rgba(255,77,79,0.08)' : cat.pct >= 70 ? 'rgba(250,173,20,0.08)' : 'rgba(82,196,26,0.06)',
                  border: `1px solid ${cat.pct === null ? 'rgba(255,255,255,0.1)' : cat.pct >= 90 ? 'rgba(255,77,79,0.3)' : cat.pct >= 70 ? 'rgba(250,173,20,0.3)' : 'rgba(82,196,26,0.25)'}`
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Tag color={categoryColor(cat.value)}>{cat.label}</Tag>
                    <Text style={{ fontSize: 13, fontWeight: 700, color: '#ff4d4f' }}>{cat.spent.toFixed(2)} ج</Text>
                  </div>
                  {cat.budget > 0 ? (
                    <>
                      <Progress
                        percent={cat.pct}
                        size="small"
                        strokeColor={cat.pct >= 90 ? '#ff4d4f' : cat.pct >= 70 ? '#faad14' : '#52c41a'}
                        trailColor="rgba(255,255,255,0.1)"
                      />
                      <Text style={{ fontSize: 11, color: '#888' }}>من {cat.budget.toFixed(2)} ج</Text>
                    </>
                  ) : (
                    <Text style={{ fontSize: 11, color: '#666' }}>لم تُحدد ميزانية</Text>
                  )}
                </div>
              </Col>
            ))}
          </Row>
        </Card>
      )}

      {/* Table */}
      <Card className="card">
        <Table
          dataSource={expenses}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{ pageSize: 20, showTotal: (total) => `${total} سجل` }}
          size="small"
          style={{ direction: 'rtl' }}
          summary={() => (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0} colSpan={2}>
                <Text strong>الإجمالي</Text>
              </Table.Summary.Cell>
              <Table.Summary.Cell index={2} align="right">
                <Text strong style={{ color: '#ff4d4f' }}>{(summary.total || 0).toFixed(2)} ج</Text>
              </Table.Summary.Cell>
              <Table.Summary.Cell index={3} colSpan={3} />
            </Table.Summary.Row>
          )}
        />
      </Card>

      {/* Add modal */}
      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        title={<span><PlusOutlined /> إضافة مصروف جديد</span>}
        footer={null}
        destroyOnClose
      >
        <Form form={form} layout="vertical" onFinish={handleAdd} dir="rtl">
          <Form.Item label="المبلغ (جنيه)" name="amount" rules={[{ required: true, message: 'أدخل المبلغ' }]}>
            <InputNumber min={0.01} style={{ width: '100%' }} precision={2} placeholder="0.00" />
          </Form.Item>
          <Form.Item label="الفئة" name="category" rules={[{ required: true, message: 'اختر الفئة' }]} initialValue="other">
            <Select options={CATEGORIES.map(c => ({ value: c.value, label: c.label }))} />
          </Form.Item>
          <Form.Item label="الوصف" name="description">
            <Input placeholder="وصف المصروف (اختياري)" />
          </Form.Item>
          <Form.Item label="المدفوع لـ" name="paid_to">
            <Input placeholder="اسم الجهة أو الشخص (اختياري)" />
          </Form.Item>
          <Form.Item label="التاريخ" name="date" initialValue={dayjs()}>
            <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0, textAlign: 'left' }}>
            <Space>
              <Button onClick={() => setModalOpen(false)}>إلغاء</Button>
              <Button type="primary" htmlType="submit" loading={submitting}>حفظ</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
      {PasswordModal}

      {/* Budget Modal */}
      <Modal
        open={budgetModalOpen}
        onCancel={() => setBudgetModalOpen(false)}
        title={<span><SettingOutlined /> تحديد الميزانية الشهرية لكل فئة</span>}
        footer={null}
        destroyOnClose
      >
        <Form form={budgetForm} layout="vertical" onFinish={saveBudgets} dir="rtl">
          {CATEGORIES.map(cat => (
            <Form.Item
              key={cat.value}
              name={cat.value}
              label={<Tag color={categoryColor(cat.value)}>{cat.label}</Tag>}
            >
              <InputNumber
                min={0}
                style={{ width: '100%' }}
                placeholder="0 = بدون حد"
                addonAfter="جنيه/شهر"
              />
            </Form.Item>
          ))}
          <Form.Item style={{ marginBottom: 0, textAlign: 'left' }}>
            <Space>
              <Button onClick={() => setBudgetModalOpen(false)}>إلغاء</Button>
              <Button type="primary" htmlType="submit">حفظ الميزانية</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Expenses;
