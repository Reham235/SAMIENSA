import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Modal, Input, Button } from 'antd';
import { LockOutlined } from '@ant-design/icons';

/**
 * usePasswordConfirm
 * ------------------
 * A reusable hook that gates any action behind a password prompt.
 *
 * Usage:
 *   const { confirmWithPassword, PasswordModal } = usePasswordConfirm();
 *
 *   // in a handler:
 *   confirmWithPassword(() => { /* do the protected action *\/ });
 *
 *   // in JSX:
 *   return <> ... {PasswordModal} </>;
 */
export const usePasswordConfirm = () => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      // Wait for modal open animation to finish before focusing
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const confirmWithPassword = useCallback((action) => {
    setPassword('');
    setError('');
    setPendingAction(() => action);   // store as thunk to avoid React treating fn as state updater
    setOpen(true);
  }, []);

  const handleConfirm = async () => {
    if (!password) {
      setError('يرجى إدخال كلمة المرور');
      return;
    }
    try {
      setLoading(true);
      setError('');
      const result = await window.electronAPI.auth.verifyPassword(password);
      if (result.success) {
        setOpen(false);
        setPassword('');
        // run the protected action after closing
        if (typeof pendingAction === 'function') pendingAction();
      } else {
        setError('كلمة المرور غير صحيحة');
      }
    } catch {
      setError('حدث خطأ، حاول مرة أخرى');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setOpen(false);
    setPassword('');
    setError('');
  };

  const PasswordModal = (
    <Modal
      open={open}
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} dir="rtl">
          <LockOutlined style={{ color: 'var(--accent)' }} />
          <span>تأكيد كلمة المرور</span>
        </div>
      }
      footer={null}
      onCancel={handleCancel}
      centered
      width={360}
      destroyOnClose
    >
      <div dir="rtl" style={{ paddingTop: 8 }}>
        <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 12 }}>
          أدخل كلمة المرور للمتابعة
        </p>
        <Input.Password
          ref={inputRef}
          prefix={<LockOutlined />}
          placeholder="كلمة المرور"
          value={password}
          onChange={(e) => { setPassword(e.target.value); setError(''); }}
          onPressEnter={handleConfirm}
          size="large"
          style={{ marginBottom: 8 }}
        />
        {error && (
          <p style={{ color: 'var(--error)', fontSize: 13, marginBottom: 8 }}>{error}</p>
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <Button
            type="primary"
            onClick={handleConfirm}
            loading={loading}
            style={{ flex: 1, background: 'var(--accent)', borderColor: 'var(--accent)', color: '#1A1A1A', fontWeight: 600 }}
          >
            تأكيد
          </Button>
          <Button onClick={handleCancel} style={{ flex: 1 }}>
            إلغاء
          </Button>
        </div>
      </div>
    </Modal>
  );

  return { confirmWithPassword, PasswordModal };
};
