import React, { useState } from 'react';
import { Modal, Input, Button, Form } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import toast from 'react-hot-toast';

/**
 * PageLockModal
 * Props:
 *   open        - boolean
 *   pageName    - string (label for the page)
 *   onSuccess   - () => void  called when password is correct
 *   onCancel    - () => void  called when user cancels
 */
const PageLockModal = ({ open, pageName, onSuccess, onCancel }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form] = Form.useForm();

  const handleUnlock = async (values) => {
    try {
      setLoading(true);
      setError('');
      const result = await window.electronAPI.auth.verifyPassword(values.password);
      if (result.success) {
        form.resetFields();
        onSuccess();
      } else {
        setError('كلمة السر غير صحيحة');
        form.resetFields();
      }
    } catch (err) {
      console.error('PageLock verify error:', err);
      setError('حدث خطأ غير متوقع');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    form.resetFields();
    setError('');
    onCancel();
  };

  return (
    <Modal
      open={open}
      title={
        <div className="flex items-center gap-2" dir="rtl">
          <LockOutlined className="text-accent" />
          <span>هذا القسم محمي بكلمة سر</span>
        </div>
      }
      footer={null}
      onCancel={handleCancel}
      centered
      width={380}
      bodyStyle={{ paddingTop: 12 }}
    >
      <div dir="rtl">
        <p className="text-text-secondary mb-4 text-sm">
          للوصول إلى قسم <strong className="text-accent">{pageName}</strong> يرجى إدخال كلمة السر.
        </p>

        <Form form={form} onFinish={handleUnlock} layout="vertical" size="large">
          <Form.Item
            name="password"
            rules={[{ required: true, message: 'يرجى إدخال كلمة السر' }]}
          >
            <Input.Password
              prefix={<LockOutlined className="text-accent" />}
              placeholder="كلمة السر"
              autoFocus
            />
          </Form.Item>

          {error && (
            <p className="text-red-400 text-sm mb-3 text-center">{error}</p>
          )}

          <div className="flex gap-2">
            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              className="flex-1"
              style={{ background: '#C9A96E', borderColor: '#C9A96E', color: '#1A1A1A' }}
            >
              فتح القسم
            </Button>
            <Button onClick={handleCancel} className="flex-1">
              إلغاء
            </Button>
          </div>
        </Form>
      </div>
    </Modal>
  );
};

export default PageLockModal;
