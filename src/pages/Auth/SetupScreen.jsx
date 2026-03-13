import React, { useState } from 'react';
import { Form, Input, Button, Card } from 'antd';
import { LockOutlined, KeyOutlined } from '@ant-design/icons';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import SalonLogo from '../../components/SalonLogo';

const SetupScreen = () => {
  const { setupPassword } = useAuth();
  const [loading, setLoading] = useState(false);
  const [form] = Form.useForm();

  const handleSetup = async (values) => {
    if (values.password !== values.confirmPassword) {
      toast.error('كلمتا السر غير متطابقتين');
      return;
    }
    if (values.password.length < 4) {
      toast.error('كلمة السر يجب أن تكون 4 أحرف على الأقل');
      return;
    }
    try {
      setLoading(true);
      const result = await setupPassword(values.password);
      if (result.success) {
        toast.success('تم إنشاء كلمة السر بنجاح');
      } else {
        toast.error('حدث خطأ أثناء إنشاء كلمة السر');
      }
    } catch (error) {
      console.error('Setup error:', error);
      toast.error('حدث خطأ غير متوقع');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex items-center justify-center h-screen bg-primary"
      dir="rtl"
    >
      <div className="w-full max-w-md px-4">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center mb-3">
            <SalonLogo size={90} color="#FCE999" />
          </div>
          <h1 className="text-3xl font-bold text-accent">DOCTOR SALON</h1>
          <p className="text-text-secondary mt-1">نظام إدارة صالون الحلاقة</p>
        </div>

        <Card
          className="bg-background-card border-gray-700 shadow-2xl"
          style={{ borderRadius: 16 }}
        >
          <div className="text-center mb-6">
            <KeyOutlined className="text-4xl text-accent mb-2" />
            <h2 className="text-xl font-bold text-white">إعداد كلمة السر</h2>
            <p className="text-text-secondary text-sm mt-1">
              هذه هي المرة الأولى لتشغيل البرنامج. يرجى إنشاء كلمة سر للدخول.
            </p>
          </div>

          <Form
            form={form}
            layout="vertical"
            onFinish={handleSetup}
            size="large"
          >
            <Form.Item
              name="password"
              label={<span className="text-text-secondary">كلمة السر</span>}
              rules={[
                { required: true, message: 'يرجى إدخال كلمة السر' },
                { min: 4, message: 'كلمة السر يجب أن تكون 4 أحرف على الأقل' },
              ]}
            >
              <Input.Password
                prefix={<LockOutlined className="text-accent" />}
                placeholder="أدخل كلمة السر"
                className="bg-background border-gray-600 text-white"
              />
            </Form.Item>

            <Form.Item
              name="confirmPassword"
              label={<span className="text-text-secondary">تأكيد كلمة السر</span>}
              rules={[
                { required: true, message: 'يرجى تأكيد كلمة السر' },
              ]}
            >
              <Input.Password
                prefix={<LockOutlined className="text-accent" />}
                placeholder="أعد إدخال كلمة السر"
                className="bg-background border-gray-600 text-white"
              />
            </Form.Item>

            <Form.Item className="mb-0 mt-4">
              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
                className="w-full h-12 text-base font-semibold"
                style={{ background: '#C9A96E', borderColor: '#C9A96E', color: '#1A1A1A' }}
              >
                إنشاء كلمة السر والدخول
              </Button>
            </Form.Item>
          </Form>
        </Card>
      </div>
    </div>
  );
};

export default SetupScreen;
