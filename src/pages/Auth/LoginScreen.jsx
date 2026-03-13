import React, { useState } from 'react';
import { Form, Input, Button, Card } from 'antd';
import { LockOutlined, LoginOutlined } from '@ant-design/icons';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import SalonLogo from '../../components/SalonLogo';

const MAX_ATTEMPTS = 5;

const LoginScreen = () => {
  const { login } = useAuth();
  const [loading, setLoading] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [form] = Form.useForm();

  const handleLogin = async (values) => {
    if (attempts >= MAX_ATTEMPTS) {
      toast.error('تم تجاوز عدد المحاولات المسموح به');
      return;
    }
    try {
      setLoading(true);
      const result = await login(values.password);
      if (result.success) {
        toast.success('مرحباً بك!');
      } else {
        const remaining = MAX_ATTEMPTS - (attempts + 1);
        setAttempts((prev) => prev + 1);
        form.resetFields();
        if (remaining > 0) {
          toast.error(`كلمة السر غير صحيحة. المحاولات المتبقية: ${remaining}`);
        } else {
          toast.error('تم تجاوز عدد المحاولات. يرجى إعادة تشغيل البرنامج.');
        }
      }
    } catch (error) {
      console.error('Login error:', error);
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
            <LockOutlined className="text-4xl text-accent mb-2" />
            <h2 className="text-xl font-bold text-white">تسجيل الدخول</h2>
            <p className="text-text-secondary text-sm mt-1">أدخل كلمة السر للمتابعة</p>
          </div>

          <Form
            form={form}
            layout="vertical"
            onFinish={handleLogin}
            size="large"
          >
            <Form.Item
              name="password"
              label={<span className="text-text-secondary">كلمة السر</span>}
              rules={[{ required: true, message: 'يرجى إدخال كلمة السر' }]}
            >
              <Input.Password
                prefix={<LockOutlined className="text-accent" />}
                placeholder="أدخل كلمة السر"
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
                تم قفل الدخول. يرجى إعادة تشغيل البرنامج.
              </p>
            )}

            <Form.Item className="mb-0 mt-2">
              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
                disabled={locked}
                icon={<LoginOutlined />}
                className="w-full h-12 text-base font-semibold"
                style={{ background: '#C9A96E', borderColor: '#C9A96E', color: '#1A1A1A' }}
              >
                دخول
              </Button>
            </Form.Item>
          </Form>
        </Card>
      </div>
    </div>
  );
};

export default LoginScreen;
