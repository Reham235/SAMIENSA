import React, { useState } from 'react';
import { Form, Input, Button, Card } from 'antd';
import { LockOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import SalonLogo from '../../components/SalonLogo';

const MAX_ATTEMPTS = 3;

const DevPasswordScreen = () => {
  const { activateWithDevPassword } = useAuth();
  const [loading, setLoading] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [form] = Form.useForm();

  const handleActivate = async (values) => {
    if (attempts >= MAX_ATTEMPTS) return;
    try {
      setLoading(true);
      const result = await activateWithDevPassword(values.password);
      if (result.success) {
        toast.success('تم تفعيل البرنامج بنجاح');
      } else {
        const newAttempts = attempts + 1;
        setAttempts(newAttempts);
        form.resetFields();
        const remaining = MAX_ATTEMPTS - newAttempts;
        if (remaining > 0) {
          toast.error(`كلمة المرور غير صحيحة. المحاولات المتبقية: ${remaining}`);
        } else {
          toast.error('تم تجاوز عدد المحاولات. يرجى إعادة تشغيل البرنامج.');
        }
      }
    } catch (error) {
      console.error('Activation error:', error);
      toast.error('حدث خطأ غير متوقع');
    } finally {
      setLoading(false);
    }
  };

  const locked = attempts >= MAX_ATTEMPTS;

  return (
    <div
      className="flex items-center justify-center h-screen bg-primary"
      dir="rtl"
    >
      <div className="w-full max-w-sm px-4">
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
            <SafetyCertificateOutlined className="text-4xl text-accent mb-2" />
            <h2 className="text-xl font-bold text-white">تفعيل البرنامج</h2>
            <p className="text-text-secondary text-sm mt-1">
              أدخل كلمة مرور المطور لتفعيل البرنامج على هذا الجهاز
            </p>
          </div>

          <Form
            form={form}
            layout="vertical"
            onFinish={handleActivate}
            size="large"
          >
            <Form.Item
              name="password"
              label={<span className="text-text-secondary">كلمة مرور التفعيل</span>}
              rules={[{ required: true, message: 'يرجى إدخال كلمة المرور' }]}
            >
              <Input.Password
                prefix={<LockOutlined className="text-accent" />}
                placeholder="أدخل كلمة مرور التفعيل"
                className="bg-background border-gray-600 text-white"
                disabled={locked}
                autoFocus
              />
            </Form.Item>

            {attempts > 0 && !locked && (
              <p className="text-red-400 text-sm mb-3 text-center">
                المحاولات المتبقية: {MAX_ATTEMPTS - attempts}
              </p>
            )}

            {locked && (
              <p className="text-red-500 text-sm mb-3 text-center font-bold">
                تم قفل التفعيل. يرجى إعادة تشغيل البرنامج.
              </p>
            )}

            <Form.Item className="mb-0 mt-2">
              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
                disabled={locked}
                className="w-full h-12 text-base font-semibold"
                style={{ background: '#C9A96E', borderColor: '#C9A96E', color: '#1A1A1A' }}
              >
                تفعيل البرنامج
              </Button>
            </Form.Item>
          </Form>
        </Card>
      </div>
    </div>
  );
};

export default DevPasswordScreen;
