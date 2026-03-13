import React, { useState, useEffect, useCallback } from 'react';
import {
  Card, Table, Button, Input, Modal, Form, Space,
  Typography, Tag, Tooltip, Statistic, Row, Col
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined,
  SearchOutlined, ShopOutlined, PhoneOutlined,
  HistoryOutlined
} from '@ant-design/icons';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { usePasswordConfirm } from '../../hooks/usePasswordConfirm';

const { Title, Text } = Typography;
const { Search } = Input;

export default function WholesaleClients() {
  const navigate = useNavigate();
  const { confirmWithPassword, PasswordModal } = usePasswordConfirm();
  const [clients, setClients]       = useState([]);
  const [loading, setLoading]       = useState(false);
  const [searchText, setSearchText] = useState('');
  const [modalOpen, setModalOpen]   = useState(false);
  const [editClient, setEditClient] = useState(null);
  const [form] = Form.useForm();

  const loadClients = useCallback(async (search = '') => {
    setLoading(true);
    try {
      const res = await window.electronAPI.wholesale.getClients(search);
      setClients(res || []);
    } catch {
      toast.error('خطأ في تحميل العملاء');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadClients(); }, [loadClients]);

  const handleSearch = (value) => {
    setSearchText(value);
    loadClients(value);
  };

  const openAdd = () => {
    setEditClient(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openEdit = (client) => {
    confirmWithPassword(() => {
      setEditClient(client);
      form.setFieldsValue(client);
      setModalOpen(true);
    });
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      const data = editClient ? { ...values, id: editClient.id } : values;
      const res = await window.electronAPI.wholesale.saveClient(data);
      if (res.success) {
        toast.success(editClient ? 'تم تحديث العميل' : 'تم إضافة العميل');
        setModalOpen(false);
        loadClients(searchText);
      } else {
        toast.error(res.error || 'حدث خطأ');
      }
    } catch {
      // form validation error
    }
  };

  const handleDelete = (client) => {
    confirmWithPassword(() => {
      Modal.confirm({
        title: 'حذف العميل',
        content: `هل تريد حذف "${client.name}"؟`,
        okText: 'حذف',
        okType: 'danger',
        cancelText: 'إلغاء',
        onOk: async () => {
          const res = await window.electronAPI.wholesale.deleteClient(client.id);
          if (res.success) {
            toast.success('تم الحذف');
            loadClients(searchText);
          } else {
            toast.error(res.error || 'لا يمكن الحذف');
          }
        }
      });
    });
  };

  const columns = [
    {
      title: 'الاسم',
      dataIndex: 'name',
      key: 'name',
      render: (text) => <Text strong>{text}</Text>
    },
    {
      title: 'اسم الصالون',
      dataIndex: 'salon_name',
      key: 'salon_name',
      render: (v) => v ? <Tag icon={<ShopOutlined />} color="blue">{v}</Tag> : <Text type="secondary">—</Text>
    },
    {
      title: 'الهاتف',
      dataIndex: 'phone',
      key: 'phone',
      render: (v) => v ? <span><PhoneOutlined /> {v}</span> : <Text type="secondary">—</Text>
    },
    {
      title: 'العنوان',
      dataIndex: 'address',
      key: 'address',
      render: (v) => v || <Text type="secondary">—</Text>
    },
    {
      title: 'إجمالي المشتريات',
      dataIndex: 'total_purchases',
      key: 'total_purchases',
      align: 'center',
      render: (v) => <Tag color="green">{(v || 0).toFixed(2)}</Tag>
    },
    {
      title: 'الإجراءات',
      key: 'actions',
      align: 'center',
      render: (_, record) => (
        <Space>
          <Tooltip title="سجل الفواتير">
            <Button
              size="small"
              icon={<HistoryOutlined />}
              onClick={() => navigate(`/wholesale/history?client=${record.id}&name=${encodeURIComponent(record.name)}`)}
            />
          </Tooltip>
          <Tooltip title="تعديل">
            <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(record)} />
          </Tooltip>
          <Tooltip title="حذف">
            <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record)} />
          </Tooltip>
        </Space>
      )
    }
  ];

  return (
    <div style={{ padding: '16px' }}>
      <Card
        title={
          <Space>
            <ShopOutlined style={{ fontSize: 20 }} />
            <Title level={4} style={{ margin: 0 }}>عملاء الجملة</Title>
          </Space>
        }
        extra={
          <Space>
            <Search
              placeholder="ابحث بالاسم أو الهاتف أو الصالون"
              onSearch={handleSearch}
              onChange={(e) => !e.target.value && loadClients('')}
              style={{ width: 280 }}
              prefix={<SearchOutlined />}
              allowClear
            />
            <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>
              إضافة عميل
            </Button>
          </Space>
        }
      >
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={8}>
            <Statistic
              title="إجمالي العملاء"
              value={clients.length}
              prefix={<ShopOutlined />}
            />
          </Col>
          <Col span={8}>
            <Statistic
              title="إجمالي المشتريات"
              value={clients.reduce((s, c) => s + (c.total_purchases || 0), 0).toFixed(2)}
              suffix="ج.م"
            />
          </Col>
        </Row>

        <Table
          columns={columns}
          dataSource={clients}
          rowKey="id"
          loading={loading}
          pagination={{ pageSize: 15, showSizeChanger: false }}
          size="middle"
        />
      </Card>

      <Modal
        title={editClient ? 'تعديل بيانات العميل' : 'إضافة عميل جملة جديد'}
        open={modalOpen}
        onOk={handleSave}
        onCancel={() => setModalOpen(false)}
        okText="حفظ"
        cancelText="إلغاء"
        width={500}
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label="اسم صاحب الصالون"
            rules={[{ required: true, message: 'الاسم مطلوب' }]}
          >
            <Input placeholder="الاسم الكامل" />
          </Form.Item>
          <Form.Item name="salon_name" label="اسم الصالون / المحل">
            <Input placeholder="اسم الصالون أو المحل" />
          </Form.Item>
          <Form.Item name="phone" label="رقم الهاتف">
            <Input placeholder="01XXXXXXXXX" />
          </Form.Item>
          <Form.Item name="address" label="العنوان">
            <Input placeholder="المدينة / العنوان" />
          </Form.Item>
          <Form.Item name="notes" label="ملاحظات">
            <Input.TextArea rows={2} placeholder="أي ملاحظات إضافية" />
          </Form.Item>
        </Form>
      </Modal>
      {PasswordModal}
    </div>
  );
}
