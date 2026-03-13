import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Card,
  Button,
  Modal,
  Form,
  Input,
  Select,
  DatePicker,
  TimePicker,
  Table,
  Tag,
  Space,
  message,
  Row,
  Col,
  Statistic,
  Tabs,
  Popconfirm,
  Badge,
  Alert,
  Typography,
  Divider
} from 'antd';
import {
  CalendarOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  UserOutlined,
  PhoneOutlined,
  ScissorOutlined,
  SearchOutlined,
  ReloadOutlined,
  WarningOutlined,
  BellOutlined
} from '@ant-design/icons';
import { Calendar, dayjsLocalizer } from 'react-big-calendar';
import dayjs from 'dayjs';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import '../../styles/calendar.css';
import 'dayjs/locale/ar';
import { usePasswordConfirm } from '../../hooks/usePasswordConfirm';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

dayjs.locale('ar');
const localizer = dayjsLocalizer(dayjs);

const Appointments = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [appointments, setAppointments] = useState([]);
  const [filteredAppointments, setFilteredAppointments] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [services, setServices] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [stats, setStats] = useState({});
  const [modalVisible, setModalVisible] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState(null);
  const [selectedDate, setSelectedDate] = useState(dayjs());
  const [viewMode, setViewMode] = useState('calendar'); // 'calendar' or 'list'
  const [calendarView, setCalendarView] = useState('month'); // 'month', 'week', 'day'
  const [form] = Form.useForm();
  const { confirmWithPassword, PasswordModal } = usePasswordConfirm();

  // تحميل البيانات
  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      
      // تحميل المواعيد
      const appointmentsData = await window.electron.invoke('appointments:getAll', {});
      setAppointments(appointmentsData || []);
      setFilteredAppointments(appointmentsData || []);
      
      // تحميل العملاء والخدمات
      const customersData = await window.electron.invoke('customers:getAll');
      setCustomers(customersData || []);
      
      const servicesData = await window.electron.invoke('services:getAll');
      setServices(servicesData || []);

      // تحميل الموظفين
      const empData = await window.electron.invoke('employees:getAll', true);
      setEmployees(empData || []);
      
      // تحميل الإحصائيات
      const today = dayjs().format('YYYY-MM-DD');
      const endOfMonth = dayjs().endOf('month').format('YYYY-MM-DD');
      const statsData = await window.electron.invoke('appointments:getStats', today, endOfMonth);
      setStats(statsData || {});
    } catch (error) {
      console.error('Error loading appointments:', error);
      message.error('فشل تحميل المواعيد');
    } finally {
      setLoading(false);
    }
  };

  // إضافة/تحديث موعد
  const handleSubmit = async (values) => {
    try {
      setLoading(true);
      
      // تحضير البيانات
      const appointmentData = {
        customer_name: values.customer_name,
        customer_phone: values.customer_phone || '',
        appointment_date: values.appointment_date.format('YYYY-MM-DD'),
        appointment_time: values.appointment_time.format('HH:mm'),
        service_name: values.service_name,
        duration_minutes: values.duration_minutes || 30,
        notes: values.notes || '',
        employee_id: values.employee_id || null
      };
      
      // إضافة بيانات العميل والخدمة إذا تم اختيارها
      if (values.customer_id) {
        const customer = customers.find(c => c.id === values.customer_id);
        if (customer) {
          appointmentData.customer_id = customer.id;
          appointmentData.customer_name = customer.name;
          appointmentData.customer_phone = customer.phone;
        }
      }
      
      if (values.service_id) {
        const service = services.find(s => s.id === values.service_id);
        if (service) {
          appointmentData.service_id = service.id;
          appointmentData.service_name = service.name_ar;
        }
      }
      
      // التحقق من التوفر
      const isAvailable = await window.electron.invoke(
        'appointments:checkAvailability',
        appointmentData.appointment_date,
        appointmentData.appointment_time,
        appointmentData.duration_minutes,
        editingAppointment?.id
      );
      
      if (!isAvailable) {
        message.warning('عذراً، هذا الموعد غير متاح. يوجد موعد آخر في نفس الوقت.');
        return;
      }
      
      // إنشاء أو تحديث
      if (editingAppointment) {
        appointmentData.status = values.status || editingAppointment.status;
        await window.electron.invoke('appointments:update', editingAppointment.id, appointmentData);
        message.success('تم تحديث الموعد بنجاح');
      } else {
        await window.electron.invoke('appointments:create', appointmentData);
        message.success('تم إضافة الموعد بنجاح');
      }
      
      setModalVisible(false);
      setEditingAppointment(null);
      form.resetFields();
      loadData();
    } catch (error) {
      console.error('Error saving appointment:', error);
      message.error('فشل حفظ الموعد');
    } finally {
      setLoading(false);
    }
  };

  // حذف موعد
  const handleDelete = (appointmentId) => {
    confirmWithPassword(async () => {
      try {
        setLoading(true);
        await window.electron.invoke('appointments:delete', appointmentId);
        message.success('تم حذف الموعد');
        loadData();
      } catch (error) {
        console.error('Error deleting appointment:', error);
        message.error('فشل حذف الموعد');
      } finally {
        setLoading(false);
      }
    });
  };

  // تغيير حالة الموعد
  const handleStatusChange = async (appointmentId, status) => {
    try {
      setLoading(true);
      await window.electron.invoke('appointments:updateStatus', appointmentId, status);
      message.success('تم تحديث حالة الموعد');
      loadData();
    } catch (error) {
      console.error('Error updating status:', error);
      message.error('فشل تحديث الحالة');
    } finally {
      setLoading(false);
    }
  };

  // فتح نافذة التعديل
  const handleEdit = (appointment) => {
    confirmWithPassword(() => {
      setEditingAppointment(appointment);
      form.setFieldsValue({
      customer_id: appointment.customer_id,
      customer_name: appointment.customer_name,
      customer_phone: appointment.customer_phone,
      appointment_date: dayjs(appointment.appointment_date),
      appointment_time: dayjs(appointment.appointment_time, 'HH:mm'),
      service_id: appointment.service_id,
      service_name: appointment.service_name,
      duration_minutes: appointment.duration_minutes,
        status: appointment.status,
        notes: appointment.notes,
        employee_id: appointment.employee_id || undefined
      });
      setModalVisible(true);
    });
  };

  // فتح نافذة إضافة موعد جديد
  const handleAddNew = (slotInfo = null) => {
    setEditingAppointment(null);
    form.resetFields();
    
    // إذا تم النقر على تاريخ في التقويم
    if (slotInfo) {
      form.setFieldsValue({
        appointment_date: dayjs(slotInfo.start),
        appointment_time: dayjs(slotInfo.start)
      });
    }
    
    setModalVisible(true);
  };

  // البحث والفلترة
  const handleSearch = (value) => {
    if (!value) {
      setFilteredAppointments(appointments);
      return;
    }
    
    const filtered = appointments.filter(apt =>
      apt.customer_name.toLowerCase().includes(value.toLowerCase()) ||
      apt.customer_phone.includes(value) ||
      apt.service_name.toLowerCase().includes(value.toLowerCase())
    );
    setFilteredAppointments(filtered);
  };

  const handleFilterByStatus = (status) => {
    if (!status || status === 'all') {
      setFilteredAppointments(appointments);
      return;
    }
    
    const filtered = appointments.filter(apt => apt.status === status);
    setFilteredAppointments(filtered);
  };

  // تحويل المواعيد لتنسيق التقويم
  const calendarEvents = appointments.map(apt => {
    const startTime = dayjs(`${apt.appointment_date} ${apt.appointment_time}`);
    const endTime = startTime.add(apt.duration_minutes, 'minute');
    
    return {
      id: apt.id,
      title: `${apt.customer_name} - ${apt.service_name}`,
      start: startTime.toDate(),
      end: endTime.toDate(),
      resource: apt
    };
  });

  // تنسيق الأحداث في التقويم
  const eventStyleGetter = (event) => {
    const status = event.resource.status;
    let backgroundColor = '#CD853F';
    
    switch (status) {
      case 'confirmed':
        backgroundColor = '#6B8E23';
        break;
      case 'completed':
        backgroundColor = '#CD853F';
        break;
      case 'cancelled':
        backgroundColor = '#C9B99C';
        break;
      case 'no_show':
        backgroundColor = '#8B4513';
        break;
      default:
        backgroundColor = '#D4A017';
    }
    
    return {
      style: {
        backgroundColor,
        borderRadius: '5px',
        opacity: 0.8,
        color: 'white',
        border: '0px',
        display: 'block'
      }
    };
  };

  // عند اختيار عميل
  const handleCustomerSelect = (customerId) => {
    const customer = customers.find(c => c.id === customerId);
    if (customer) {
      form.setFieldsValue({
        customer_name: customer.name,
        customer_phone: customer.phone
      });
    }
  };

  // عند اختيار خدمة
  const handleServiceSelect = (serviceId) => {
    const service = services.find(s => s.id === serviceId);
    if (service) {
      form.setFieldsValue({
        service_name: service.name_ar,
        duration_minutes: 30 // يمكن تخزين المدة في جدول الخدمات
      });
    }
  };

  // حالات المواعيد
  const getStatusTag = (status) => {
    const statusConfig = {
      scheduled: { color: 'warning', icon: <ClockCircleOutlined />, text: 'مجدول' },
      confirmed: { color: 'success', icon: <CheckCircleOutlined />, text: 'مؤكد' },
      completed: { color: 'processing', icon: <CheckCircleOutlined />, text: 'مكتمل' },
      cancelled: { color: 'default', icon: <CloseCircleOutlined />, text: 'ملغي' },
      no_show: { color: 'error', icon: <WarningOutlined />, text: 'لم يحضر' }
    };
    
    const config = statusConfig[status] || statusConfig.scheduled;
    return <Tag icon={config.icon} color={config.color}>{config.text}</Tag>;
  };

  // أعمدة جدول المواعيد
  const columns = [
    {
      title: 'التاريخ',
      dataIndex: 'appointment_date',
      key: 'appointment_date',
      render: (date) => dayjs(date).format('YYYY/MM/DD')
    },
    {
      title: 'الوقت',
      dataIndex: 'appointment_time',
      key: 'appointment_time',
      render: (time) => dayjs(time, 'HH:mm').format('hh:mm A')
    },
    {
      title: 'العميل',
      key: 'customer',
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <Text strong><UserOutlined /> {record.customer_name}</Text>
          {record.customer_phone && (
            <Text type="secondary" style={{ fontSize: '12px' }}>
              <PhoneOutlined /> {record.customer_phone}
            </Text>
          )}
        </Space>
      )
    },
    {
      title: 'الخدمة',
      dataIndex: 'service_name',
      key: 'service_name',
      render: (service, record) => (
        <Space>
          <ScissorOutlined />
          <Text>{service}</Text>
          <Tag>{record.duration_minutes} دقيقة</Tag>
        </Space>
      )
    },
    {
      title: 'الموظف',
      dataIndex: 'employee_id',
      key: 'employee_id',
      render: (empId) => {
        if (!empId) return <span style={{ color: '#888' }}>—</span>;
        const emp = employees.find(e => e.id === empId);
        return emp ? <Tag color="blue">{emp.name}</Tag> : empId;
      }
    },
    {
      title: 'الحالة',
      dataIndex: 'status',
      key: 'status',
      render: (status) => getStatusTag(status)
    },
    {
      title: 'إجراءات',
      key: 'actions',
      render: (_, record) => (
        <Space size="small">
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          >
            تعديل
          </Button>
          {record.status === 'scheduled' && (
            <Button
              type="link"
              size="small"
              onClick={() => handleStatusChange(record.id, 'confirmed')}
            >
              تأكيد
            </Button>
          )}
          {(record.status === 'scheduled' || record.status === 'confirmed') && (
            <Button
              type="link"
              size="small"
              onClick={() => handleStatusChange(record.id, 'completed')}
            >
              إكمال
            </Button>
          )}
          <Popconfirm
            title="هل أنت متأكد من الحذف؟"
            onConfirm={() => handleDelete(record.id)}
            okText="نعم"
            cancelText="لا"
          >
            <Button
              type="link"
              danger
              size="small"
              icon={<DeleteOutlined />}
            >
              حذف
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div style={{ padding: '24px' }}>
      {/* العنوان والأزرار */}
      <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={2}>
          <CalendarOutlined /> نظام المواعيد
        </Title>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={loadData}>
            تحديث
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => handleAddNew()}>
            موعد جديد
          </Button>
        </Space>
      </div>

      {/* الإحصائيات */}
      <Row gutter={16} style={{ marginBottom: '24px' }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="إجمالي المواعيد"
              value={stats.total || 0}
              prefix={<CalendarOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="مواعيد مجدولة"
              value={stats.scheduled || 0}
              valueStyle={{ color: '#D4A017' }}
              prefix={<ClockCircleOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="مواعيد مكتملة"
              value={stats.completed || 0}
              valueStyle={{ color: '#6B8E23' }}
              prefix={<CheckCircleOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="ملغاة / لم يحضر"
              value={(stats.cancelled || 0) + (stats.noShow || 0)}
              valueStyle={{ color: '#8B4513' }}
              prefix={<CloseCircleOutlined />}
            />
          </Card>
        </Col>
      </Row>

      {/* الفلاتر */}
      <Card style={{ marginBottom: '16px' }}>
        <Space size="large">
          <Input.Search
            placeholder="بحث باسم العميل، الهاتف، أو الخدمة..."
            allowClear
            style={{ width: 300 }}
            onSearch={handleSearch}
            prefix={<SearchOutlined />}
          />
          <Select
            placeholder="فلترة حسب الحالة"
            style={{ width: 150 }}
            allowClear
            onChange={handleFilterByStatus}
          >
            <Select.Option value="all">الكل</Select.Option>
            <Select.Option value="scheduled">مجدول</Select.Option>
            <Select.Option value="confirmed">مؤكد</Select.Option>
            <Select.Option value="completed">مكتمل</Select.Option>
            <Select.Option value="cancelled">ملغي</Select.Option>
            <Select.Option value="no_show">لم يحضر</Select.Option>
          </Select>
          <Select
            value={viewMode}
            onChange={setViewMode}
            style={{ width: 120 }}
          >
            <Select.Option value="calendar">
              <CalendarOutlined /> التقويم
            </Select.Option>
            <Select.Option value="list">
              📋 القائمة
            </Select.Option>
          </Select>
        </Space>
      </Card>

      {/* عرض التقويم أو القائمة */}
      <Card>
        {viewMode === 'calendar' ? (
          <div style={{ height: '600px' }}>
            <Calendar
              localizer={localizer}
              events={calendarEvents}
              startAccessor="start"
              endAccessor="end"
              style={{ height: '100%' }}
              eventPropGetter={eventStyleGetter}
              onSelectEvent={(event) => handleEdit(event.resource)}
              onSelectSlot={handleAddNew}
              selectable
              view={calendarView}
              onView={setCalendarView}
              views={['month', 'week', 'day', 'agenda']}
              messages={{
                next: 'التالي',
                previous: 'السابق',
                today: 'اليوم',
                month: 'شهر',
                week: 'أسبوع',
                day: 'يوم',
                agenda: 'جدول',
                date: 'التاريخ',
                time: 'الوقت',
                event: 'الموعد',
                noEventsInRange: 'لا توجد مواعيد في هذا النطاق',
                showMore: (total) => `+${total} المزيد`
              }}
            />
          </div>
        ) : (
          <Table
            columns={columns}
            dataSource={filteredAppointments}
            rowKey="id"
            loading={loading}
            pagination={{ pageSize: 10 }}
          />
        )}
      </Card>

      {/* نافذة إضافة/تعديل موعد */}
      <Modal
        title={
          editingAppointment ? (
            <><EditOutlined /> تعديل موعد</>
          ) : (
            <><PlusOutlined /> إضافة موعد جديد</>
          )
        }
        open={modalVisible}
        onCancel={() => {
          setModalVisible(false);
          setEditingAppointment(null);
          form.resetFields();
        }}
        onOk={() => form.submit()}
        okText={editingAppointment ? 'تحديث' : 'إضافة'}
        cancelText="إلغاء"
        width={700}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
        >
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                label="اختر عميل موجود (اختياري)"
                name="customer_id"
              >
                <Select
                  placeholder="ابحث عن عميل"
                  showSearch
                  allowClear
                  filterOption={(input, option) =>
                    option.children.toLowerCase().includes(input.toLowerCase())
                  }
                  onChange={handleCustomerSelect}
                >
                  {customers.map(customer => (
                    <Select.Option key={customer.id} value={customer.id}>
                      {customer.name} - {customer.phone}
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="اسم العميل"
                name="customer_name"
                rules={[{ required: true, message: 'يرجى إدخال اسم العميل' }]}
              >
                <Input prefix={<UserOutlined />} placeholder="أدخل اسم العميل" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                label="رقم الهاتف (اختياري)"
                name="customer_phone"
              >
                <Input prefix={<PhoneOutlined />} placeholder="01xxxxxxxxx" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="التاريخ"
                name="appointment_date"
                rules={[{ required: true, message: 'يرجى اختيار التاريخ' }]}
              >
                <DatePicker
                  style={{ width: '100%' }}
                  format="YYYY/MM/DD"
                  placeholder="اختر التاريخ"
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                label="الوقت"
                name="appointment_time"
                rules={[{ required: true, message: 'يرجى اختيار الوقت' }]}
              >
                <TimePicker
                  style={{ width: '100%' }}
                  format="hh:mm A"
                  placeholder="اختر الوقت"
                  minuteStep={15}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="المدة (دقيقة)"
                name="duration_minutes"
                initialValue={30}
                rules={[{ required: true, message: 'يرجى إدخال المدة' }]}
              >
                <Select>
                  <Select.Option value={15}>15 دقيقة</Select.Option>
                  <Select.Option value={30}>30 دقيقة</Select.Option>
                  <Select.Option value={45}>45 دقيقة</Select.Option>
                  <Select.Option value={60}>ساعة</Select.Option>
                  <Select.Option value={90}>ساعة ونصف</Select.Option>
                  <Select.Option value={120}>ساعتين</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                label="الخدمة"
                name="service_id"
              >
                <Select
                  placeholder="اختر خدمة"
                  showSearch
                  filterOption={(input, option) =>
                    option.children.toLowerCase().includes(input.toLowerCase())
                  }
                  onChange={handleServiceSelect}
                >
                  {services.map(service => (
                    <Select.Option key={service.id} value={service.id}>
                      {service.name_ar} - {service.price} جنيه
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="أو اكتب اسم الخدمة"
                name="service_name"
                rules={[{ required: true, message: 'يرجى إدخال أو اختيار الخدمة' }]}
              >
                <Input prefix={<ScissorOutlined />} placeholder="أدخل اسم الخدمة" />
              </Form.Item>
            </Col>
          </Row>

          {editingAppointment && (
            <Form.Item
              label="الحالة"
              name="status"
            >
              <Select>
                <Select.Option value="scheduled">مجدول</Select.Option>
                <Select.Option value="confirmed">مؤكد</Select.Option>
                <Select.Option value="completed">مكتمل</Select.Option>
                <Select.Option value="cancelled">ملغي</Select.Option>
                <Select.Option value="no_show">لم يحضر</Select.Option>
              </Select>
            </Form.Item>
          )}

          <Form.Item
            label="الموظف المسؤول (اختياري)"
            name="employee_id"
          >
            <Select placeholder="اختر الموظف" allowClear showSearch
              filterOption={(input, option) => option.children.toLowerCase().includes(input.toLowerCase())}
            >
              {employees.map(emp => (
                <Select.Option key={emp.id} value={emp.id}>{emp.name}</Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item
            label="ملاحظات (اختياري)"
            name="notes"
          >
            <Input.TextArea rows={3} placeholder="أي ملاحظات خاصة..." />
          </Form.Item>
        </Form>
      </Modal>
      {PasswordModal}
    </div>
  );
};

export default Appointments;
