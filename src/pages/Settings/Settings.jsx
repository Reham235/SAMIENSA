import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Form, Input, Button, Select, InputNumber, Switch, Tabs, Modal, Alert, Space, Divider, DatePicker, Radio } from 'antd';
import { SaveOutlined, FolderOpenOutlined, PrinterOutlined, DeleteOutlined, WarningOutlined, ExclamationCircleOutlined, LockOutlined, UnlockOutlined, KeyOutlined, ClockCircleOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

const ALL_PAGES = [
  { key: '/', label: 'لوحة المعلومات' },
  { key: '/invoice', label: 'الفواتير' },
  { key: '/invoice/history', label: 'سجل الفواتير' },
  { key: '/services', label: 'الخدمات' },
  { key: '/products', label: 'المنتجات' },
  { key: '/suppliers', label: 'الموردون' },
  { key: '/suppliers/purchases', label: 'فواتير الشراء' },
  { key: '/wholesale', label: 'بيع الجملة - فاتورة' },
  { key: '/wholesale/clients', label: 'عملاء الجملة' },
  { key: '/wholesale/history', label: 'سجل فواتير الجملة' },
  { key: '/customers', label: 'العملاء' },
  { key: '/queue', label: 'الطابور' },
  { key: '/appointments', label: 'المواعيد' },
  { key: '/employees', label: 'الموظفين' },
  { key: '/expenses', label: 'المصروفات' },
  { key: '/reports', label: 'التقارير' },
  { key: '/settings', label: 'الإعدادات' },
];

const Settings = () => {
  const { t } = useTranslation();
  const { refreshProtectedPages } = useAuth();
  const { currentThemeId, setTheme } = useTheme();
  const [loading, setLoading] = useState(false);
  const [securityLoading, setSecurityLoading] = useState(false);
  const selectedTheme = currentThemeId;
  const [protectedPagesState, setProtectedPagesState] = useState([]);
  const [datetimeMode, setDatetimeMode] = useState('auto');
  const [manualDatetime, setManualDatetime] = useState(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const clockRef = useRef(null);

  useEffect(() => {
    if (datetimeMode === 'auto') {
      clockRef.current = setInterval(() => setCurrentTime(new Date()), 1000);
      return () => clearInterval(clockRef.current);
    } else {
      clearInterval(clockRef.current);
    }
  }, [datetimeMode]);
  const [verifyModal, setVerifyModal] = useState({ open: false, title: '', onSuccess: null });
  const [verifyPassword, setVerifyPassword] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [printers, setPrinters] = useState([]);
  const [salonLogo, setSalonLogo] = useState(null);
  const [salonForm] = Form.useForm();
  const [printerForm] = Form.useForm();
  const [backupForm] = Form.useForm();
  const [generalForm] = Form.useForm();
  const [changePassForm] = Form.useForm();
  const [cashierPassForm] = Form.useForm();

  useEffect(() => {
    loadSettings();
    loadPrinters();
    loadProtectedPages();
  }, []);

  const loadProtectedPages = async () => {
    try {
      const result = await window.electronAPI.auth.getProtectedPages();
      if (result.success) {
        setProtectedPagesState(result.data || []);
      }
    } catch (error) {
      console.error('Error loading protected pages:', error);
    }
  };

  const handleChangePassword = async (values) => {
    if (values.newPassword !== values.confirmPassword) {
      toast.error('كلمة السر الجديدة وتأكيدها غير متطابقتين');
      return;
    }
    try {
      setSecurityLoading(true);
      const result = await window.electronAPI.auth.changePassword(
        values.currentPassword,
        values.newPassword,
        'admin'
      );
      if (result.success) {
        toast.success('تم تغيير كلمة السر بنجاح');
        changePassForm.resetFields();
      } else if (result.error === 'wrong_password') {
        toast.error('كلمة السر الحالية للمدير غير صحيحة');
      } else {
        toast.error('حدث خطأ أثناء تغيير كلمة السر');
      }
    } catch (error) {
      console.error('Change password error:', error);
      toast.error('حدث خطأ غير متوقع');
    } finally {
      setSecurityLoading(false);
    }
  };

  const handleChangeCashierPassword = async (values) => {
    if (values.newCashierPassword !== values.confirmCashierPassword) {
      toast.error('كلمة السر الجديدة للكاشير وتأكيدها غير متطابقتين');
      return;
    }
    try {
      setSecurityLoading(true);
      const result = await window.electronAPI.auth.changePassword(
        values.currentAdminPassword,
        values.newCashierPassword,
        'cashier'
      );
      if (result.success) {
        toast.success('تم تغيير كلمة سر الكاشير بنجاح');
        cashierPassForm.resetFields();
      } else if (result.error === 'wrong_password') {
        toast.error('كلمة السر الحالية للمدير غير صحيحة');
      } else {
        toast.error('حدث خطأ أثناء تغيير كلمة سر الكاشير');
      }
    } catch (error) {
      console.error('Change cashier password error:', error);
      toast.error('حدث خطأ غير متوقع');
    } finally {
      setSecurityLoading(false);
    }
  };

  const openVerifyModal = (title, onSuccess) => {
    setVerifyPassword('');
    setVerifyError('');
    setVerifyModal({ open: true, title, onSuccess });
  };

  const handleVerifyConfirm = async () => {
    if (!verifyPassword) {
      setVerifyError('يرجى إدخال كلمة السر');
      return;
    }
    try {
      setVerifyLoading(true);
      setVerifyError('');
      const result = await window.electronAPI.auth.verifyPassword(verifyPassword);
      if (result.success) {
        setVerifyModal({ open: false, title: '', onSuccess: null });
        setVerifyPassword('');
        verifyModal.onSuccess && verifyModal.onSuccess();
      } else {
        setVerifyError('كلمة السر غير صحيحة');
      }
    } catch (err) {
      setVerifyError('حدث خطأ غير متوقع');
    } finally {
      setVerifyLoading(false);
    }
  };

  const togglePageProtection = async (pageKey, checked) => {
    if (!checked) {
      // Turning OFF — require password first
      openVerifyModal('تأكيد إلغاء حماية القسم', async () => {
        try {
          const updated = protectedPagesState.filter((k) => k !== pageKey);
          setProtectedPagesState(updated);
          await window.electronAPI.auth.setProtectedPages(updated);
          await refreshProtectedPages();
          toast.success('تم فتح القسم');
        } catch (error) {
          console.error('Toggle page protection error:', error);
          toast.error('حدث خطأ');
        }
      });
    } else {
      // Turning ON — no password needed
      try {
        const updated = [...protectedPagesState, pageKey];
        setProtectedPagesState(updated);
        await window.electronAPI.auth.setProtectedPages(updated);
        await refreshProtectedPages();
        toast.success('تم قفل القسم');
      } catch (error) {
        console.error('Toggle page protection error:', error);
        toast.error('حدث خطأ');
      }
    }
  };

  const handleUnlockAll = () => {
    openVerifyModal('فتح جميع الأقسام دفعة واحدة', async () => {
      try {
        setProtectedPagesState([]);
        await window.electronAPI.auth.setProtectedPages([]);
        await refreshProtectedPages();
        toast.success('تم فتح جميع الأقسام');
      } catch (error) {
        console.error('Unlock all error:', error);
        toast.error('حدث خطأ');
      }
    });
  };

  const handleLockAll = async () => {
    try {
      const allKeys = ALL_PAGES.map((p) => p.key);
      setProtectedPagesState(allKeys);
      await window.electronAPI.auth.setProtectedPages(allKeys);
      await refreshProtectedPages();
      toast.success('تم قفل جميع الأقسام');
    } catch (error) {
      console.error('Lock all error:', error);
      toast.error('حدث خطأ');
    }
  };

  const loadSettings = async () => {
    try {
      const result = await window.electronAPI.settings.getAll();
      if (result.success) {
        const settings = result.data;
        
        salonForm.setFieldsValue({
          salon_name_ar: settings.salon_name_ar,
          salon_name_en: settings.salon_name_en,
          salon_address: settings.salon_address,
          salon_phone: settings.salon_phone
        });

        if (settings.salon_logo) {
          setSalonLogo(settings.salon_logo);
        }

        printerForm.setFieldsValue({
          printer_name: settings.printer_name,
          printer_paper_width: settings.printer_paper_width,
          printer_font_size: settings.printer_font_size || 'md',
          printer_logo_size: settings.printer_logo_size || 'md',
          printer_top_padding: settings.printer_top_padding || '0',
          printer_content_align: settings.printer_content_align || 'right',
          printer_copies: parseInt(settings.printer_copies)
        });

        backupForm.setFieldsValue({
          backup_enabled: settings.backup_enabled === '1',
          backup_interval: settings.backup_interval,
          backup_path: settings.backup_path,
          last_backup_date: settings.last_backup_date
        });

        generalForm.setFieldsValue({
          default_language: settings.default_language,
          sound_enabled: settings.sound_enabled === '1',
          queue_min_service_mins: settings.queue_min_service_mins ? parseInt(settings.queue_min_service_mins) : 45
        });

        const dtMode = settings.datetime_mode || 'auto';
        setDatetimeMode(dtMode);
        if (settings.manual_datetime) {
          setManualDatetime(dayjs(settings.manual_datetime));
        }

        // theme is managed by ThemeContext — no local state needed
      }
    } catch (error) {
      console.error('Error loading settings:', error);
      toast.error(t('common.error'));
    }
  };

  const loadPrinters = async () => {
    try {
      const result = await window.electronAPI.printer.list();
      if (result.success) {
        setPrinters(result.data || []);
      }
    } catch (error) {
      console.error('Error loading printers:', error);
    }
  };

  const handleSaveSalonInfo = async (values) => {
    try {
      setLoading(true);
      
      await window.electronAPI.settings.set('salon_name_ar', values.salon_name_ar);
      await window.electronAPI.settings.set('salon_name_en', values.salon_name_en);
      await window.electronAPI.settings.set('salon_address', values.salon_address || '');
      await window.electronAPI.settings.set('salon_phone', values.salon_phone || '');
      if (salonLogo) {
        await window.electronAPI.settings.set('salon_logo', salonLogo);
      }

      toast.success(t('messages.saveSuccess'));
    } catch (error) {
      console.error('Error saving salon info:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleSavePrinterSettings = async (values) => {
    try {
      setLoading(true);

      await window.electronAPI.settings.set('printer_name', values.printer_name || '');
      await window.electronAPI.settings.set('printer_paper_width', values.printer_paper_width);
      await window.electronAPI.settings.set('printer_font_size', values.printer_font_size || 'md');
      await window.electronAPI.settings.set('printer_logo_size', values.printer_logo_size || 'md');
      await window.electronAPI.settings.set('printer_top_padding', values.printer_top_padding || '0');
      await window.electronAPI.settings.set('printer_content_align', values.printer_content_align || 'right');
      await window.electronAPI.settings.set('printer_copies', values.printer_copies.toString());

      toast.success(t('messages.saveSuccess'));
    } catch (error) {
      console.error('Error saving printer settings:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleTestPrint = async () => {
    try {
      setLoading(true);
      const result = await window.electronAPI.printer.test();
      
      if (result.success) {
        toast.success(t('messages.printSuccess'));
      } else {
        toast.error(result.error || t('common.error'));
      }
    } catch (error) {
      console.error('Error testing printer:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveBackupSettings = async (values) => {
    try {
      setLoading(true);

      await window.electronAPI.settings.set('backup_enabled', values.backup_enabled ? '1' : '0');
      await window.electronAPI.settings.set('backup_interval', values.backup_interval);
      
      if (values.backup_path) {
        await window.electronAPI.settings.set('backup_path', values.backup_path);
      }

      // Schedule backup
      if (values.backup_enabled) {
        await window.electronAPI.backup.schedule(values.backup_interval);
      }

      toast.success(t('messages.saveSuccess'));
    } catch (error) {
      console.error('Error saving backup settings:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleSelectBackupFolder = async () => {
    try {
      const path = await window.electronAPI.dialog.selectFolder();
      if (path) {
        backupForm.setFieldsValue({ backup_path: path });
      }
    } catch (error) {
      console.error('Error selecting folder:', error);
    }
  };

  const handleBackupNow = async () => {
    try {
      setLoading(true);
      const backupPath = backupForm.getFieldValue('backup_path');
      
      if (!backupPath) {
        toast.error(t('settings.selectBackupFolder'));
        return;
      }

      const result = await window.electronAPI.backup.create(backupPath);
      
      if (result.success) {
        toast.success(t('messages.backupSuccess'));
        loadSettings();
      } else {
        toast.error(result.error || t('common.error'));
      }
    } catch (error) {
      console.error('Error creating backup:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleRestoreBackup = async () => {
    try {
      const filePath = await window.electronAPI.dialog.selectFile();
      
      if (!filePath) return;

      setLoading(true);
      const result = await window.electronAPI.backup.restore(filePath);
      
      if (result.success) {
        toast.success(t('messages.restoreSuccess'));
        setTimeout(() => window.location.reload(), 1500);
      } else {
        toast.error(result.error || t('common.error'));
      }
    } catch (error) {
      console.error('Error restoring backup:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveGeneralSettings = async (values) => {
    try {
      setLoading(true);

      await window.electronAPI.settings.set('default_language', values.default_language);
      await window.electronAPI.settings.set('sound_enabled', values.sound_enabled ? '1' : '0');
      await window.electronAPI.settings.set('queue_min_service_mins', String(values.queue_min_service_mins || 45));
      await window.electronAPI.settings.set('datetime_mode', datetimeMode);
      if (datetimeMode === 'manual' && manualDatetime) {
        await window.electronAPI.settings.set('manual_datetime', manualDatetime.toISOString());
      } else {
        await window.electronAPI.settings.set('manual_datetime', '');
      }

      toast.success(t('messages.saveSuccess'));
      
      // Reload if language changed
      setTimeout(() => window.location.reload(), 1000);
    } catch (error) {
      console.error('Error saving general settings:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleClearAllData = () => {
    Modal.confirm({
      title: '⚠️ تحذير: مسح جميع البيانات',
      icon: <ExclamationCircleOutlined style={{ color: '#FF6B6B' }} />,
      content: (
        <div>
          <Alert
            message="هذا الإجراء خطير جداً!"
            description="سيتم مسح جميع البيانات بشكل نهائي ولا يمكن التراجع عنه"
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
          />
          <p style={{ marginBottom: 8 }}>سيتم حذف:</p>
          <ul style={{ color: '#FF6B6B', paddingRight: 20 }}>
            <li>جميع الفواتير</li>
            <li>جميع العملاء</li>
            <li>جميع الخدمات والمشروبات</li>
            <li>جميع المنتجات</li>
            <li>جميع المواعيد</li>
            <li>سجل الطابور</li>
            <li>جميع الموظفين وعمولاتهم</li>
          </ul>
          <p style={{ marginTop: 16, fontWeight: 'bold', color: '#FF6B6B' }}>
            ⚠️ تأكد من عمل نسخة احتياطية قبل المتابعة!
          </p>
        </div>
      ),
      okText: 'متابعة',
      cancelText: 'إلغاء',
      okButtonProps: { danger: true },
      onOk: () => showFinalConfirmation()
    });
  };

  const showFinalConfirmation = () => {
    openVerifyModal('تأكيد مسح جميع البيانات نهائياً', () => {
      executeClearData();
    });
  };

  const executeClearData = async () => {
    try {
      setLoading(true);
      
      // حذف جميع البيانات من الجداول (بترتيب الاعتماد)
      const tables = [
        'customer_payments',
        'stock_movements',
        'employee_commissions',
        'invoice_items',
        'invoices',
        'employees',
        'queue',
        'appointments',
        'customers',
        'services',
        'drinks',
        'products',
        'service_categories'
      ];

      for (const table of tables) {
        await window.electronAPI.db.run(`DELETE FROM ${table}`);
      }

      // إعادة تعيين معرفات التسلسل
      for (const table of tables) {
        await window.electronAPI.db.run(
          `DELETE FROM sqlite_sequence WHERE name = '${table}'`
        );
      }

      toast.success('✅ تم مسح جميع البيانات بنجاح');
      
      // إعادة تحميل الصفحة بعد ثانيتين
      setTimeout(() => {
        window.location.reload();
      }, 2000);

    } catch (error) {
      console.error('Error clearing data:', error);
      toast.error('حدث خطأ أثناء مسح البيانات');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveTheme = async (themeId) => {
    try {
      setLoading(true);
      await setTheme(themeId);
      toast.success('تم تغيير المظهر بنجاح');
    } catch (error) {
      console.error('Error saving theme:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const tabItems = [
    {
      key: 'salon',
      label: t('settings.salonInfo'),
      children: (
        <Form form={salonForm} layout="vertical" onFinish={handleSaveSalonInfo}>
          <Form.Item
            name="salon_name_ar"
            label={t('settings.salonNameAr')}
            rules={[{ required: true }]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="salon_name_en"
            label={t('settings.salonNameEn')}
          >
            <Input />
          </Form.Item>

          <Form.Item name="salon_phone" label={t('settings.salonPhone')}>
            <Input />
          </Form.Item>

          <Form.Item name="salon_address" label={t('settings.salonAddress')}>
            <Input.TextArea rows={3} />
          </Form.Item>

          {/* Logo Upload */}
          <div style={{ marginBottom: 24 }}>
            <div style={{ marginBottom: 8, color: 'rgba(255,255,255,0.65)', fontSize: 14 }}>شعار الصالون (يظهر في الفاتورة)</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              {salonLogo ? (
                <div style={{ position: 'relative', display: 'inline-block' }}>
                  <img
                    src={salonLogo}
                    alt="logo"
                    style={{ width: 80, height: 80, objectFit: 'contain', borderRadius: 8, border: '1px solid #555', background: '#fff', padding: 4 }}
                  />
                  <button
                    type="button"
                    onClick={() => { setSalonLogo(null); window.electronAPI.settings.set('salon_logo', ''); }}
                    style={{ position: 'absolute', top: -8, right: -8, background: '#ff4d4f', color: '#fff', border: 'none', borderRadius: '50%', width: 20, height: 20, cursor: 'pointer', fontSize: 12, lineHeight: '20px', textAlign: 'center' }}
                  >✕</button>
                </div>
              ) : (
                <div style={{ width: 80, height: 80, border: '2px dashed #555', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#888', fontSize: 12 }}>لا يوجد</div>
              )}
              <label style={{ cursor: 'pointer', background: '#C9A96E', color: '#1A1A1A', padding: '6px 16px', borderRadius: 6, fontWeight: 'bold', fontSize: 13 }}>
                📁 اختر صورة
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files[0];
                    if (!file) return;
                    if (file.size > 500 * 1024) { alert('الصورة كبيرة جداً، الحد الأقصى 500 كيلوبايت'); return; }
                    const reader = new FileReader();
                    reader.onload = (ev) => setSalonLogo(ev.target.result);
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              <span style={{ color: '#888', fontSize: 12 }}>PNG / JPG · حد أقصى 500KB</span>
            </div>
          </div>

          <Button type="primary" htmlType="submit" loading={loading} icon={<SaveOutlined />}>
            {t('common.save')}
          </Button>
        </Form>
      )
    },
    {
      key: 'printer',
      label: t('settings.printer'),
      children: (
        <Form form={printerForm} layout="vertical" onFinish={handleSavePrinterSettings}>
          <Form.Item name="printer_name" label={t('settings.selectPrinter')}>
            <Select placeholder={t('settings.selectPrinter')}>
              {printers.map((printer, index) => (
                <Select.Option key={index} value={printer.name}>
                  {printer.name}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="printer_paper_width" label={t('settings.paperWidth')} initialValue="80">
            <Select>
              <Select.Option value="58">58mm</Select.Option>
              <Select.Option value="80">80mm</Select.Option>
            </Select>
          </Form.Item>

          <Form.Item name="printer_font_size" label={t('settings.fontSize')} initialValue="md">
            <Select>
              <Select.Option value="xxs">
                <span>{t('settings.fontSizes.xxs')}</span>
                <span style={{ color: '#888', fontSize: 11, marginRight: 8 }}> — 58mm: 7px / 80mm: 8px</span>
              </Select.Option>
              <Select.Option value="xs">
                <span>{t('settings.fontSizes.xs')}</span>
                <span style={{ color: '#888', fontSize: 11, marginRight: 8 }}> — 58mm: 9px / 80mm: 11px</span>
              </Select.Option>
              <Select.Option value="sm">
                <span>{t('settings.fontSizes.sm')}</span>
                <span style={{ color: '#888', fontSize: 11, marginRight: 8 }}> — 58mm: 11px / 80mm: 13px</span>
              </Select.Option>
              <Select.Option value="md">
                <span>{t('settings.fontSizes.md')}</span>
                <span style={{ color: '#888', fontSize: 11, marginRight: 8 }}> — 58mm: 19px / 80mm: 24px</span>
              </Select.Option>
              <Select.Option value="lg">
                <span>{t('settings.fontSizes.lg')}</span>
                <span style={{ color: '#888', fontSize: 11, marginRight: 8 }}> — 58mm: 23px / 80mm: 29px</span>
              </Select.Option>
              <Select.Option value="xl">
                <span>{t('settings.fontSizes.xl')}</span>
                <span style={{ color: '#888', fontSize: 11, marginRight: 8 }}> — 58mm: 27px / 80mm: 34px</span>
              </Select.Option>
            </Select>
          </Form.Item>

          <Form.Item name="printer_logo_size" label="حجم اللوجو في الفاتورة" initialValue="md">
            <Select>
              <Select.Option value="none">بدون لوجو</Select.Option>
              <Select.Option value="sm">صغير — 40px</Select.Option>
              <Select.Option value="md">متوسط — 60px (افتراضي)</Select.Option>
              <Select.Option value="lg">كبير — 80px</Select.Option>
              <Select.Option value="xl">كبير جداً — 110px</Select.Option>
            </Select>
          </Form.Item>

          <Form.Item name="printer_copies" label={t('settings.printCopies')} initialValue={1}>
            <InputNumber min={1} max={5} style={{ width: '100%' }} />
          </Form.Item>

          <div className="flex gap-4">
            <Button type="primary" htmlType="submit" loading={loading} icon={<SaveOutlined />}>
              {t('common.save')}
            </Button>
            <Button onClick={handleTestPrint} loading={loading} icon={<PrinterOutlined />}>
              {t('settings.testPrint')}
            </Button>
          </div>
        </Form>
      )
    },
    {
      key: 'backup',
      label: t('settings.backup'),
      children: (
        <Form form={backupForm} layout="vertical" onFinish={handleSaveBackupSettings}>
          <Form.Item name="backup_enabled" label={t('settings.autoBackup')} valuePropName="checked">
            <Switch />
          </Form.Item>

          <Form.Item name="backup_interval" label={t('settings.backupInterval')} initialValue="day">
            <Select>
              <Select.Option value="minute">{t('settings.intervals.minute')}</Select.Option>
              <Select.Option value="hour">{t('settings.intervals.hour')}</Select.Option>
              <Select.Option value="day">{t('settings.intervals.day')}</Select.Option>
              <Select.Option value="week">{t('settings.intervals.week')}</Select.Option>
              <Select.Option value="month">{t('settings.intervals.month')}</Select.Option>
            </Select>
          </Form.Item>

          <Form.Item name="backup_path" label={t('settings.backupPath')}>
            <Input
              readOnly
              placeholder={t('settings.selectBackupFolder')}
              suffix={
                <Button type="link" icon={<FolderOpenOutlined />} onClick={handleSelectBackupFolder} />
              }
            />
          </Form.Item>

          <Form.Item name="last_backup_date" label={t('settings.lastBackup')}>
            <Input readOnly />
          </Form.Item>

          <div className="flex gap-4">
            <Button type="primary" htmlType="submit" loading={loading} icon={<SaveOutlined />}>
              {t('common.save')}
            </Button>
            <Button onClick={handleBackupNow} loading={loading}>
              {t('settings.backupNow')}
            </Button>
            <Button onClick={handleRestoreBackup} loading={loading} danger>
              {t('settings.restoreBackup')}
            </Button>
          </div>
        </Form>
      )
    },
    {
      key: 'general',
      label: t('settings.general'),
      children: (
        <Form form={generalForm} layout="vertical" onFinish={handleSaveGeneralSettings}>
          <Form.Item name="default_language" label={t('settings.language')} initialValue="ar">
            <Select>
              <Select.Option value="ar">العربية</Select.Option>
              <Select.Option value="en">English</Select.Option>
            </Select>
          </Form.Item>

          <Form.Item name="sound_enabled" label={t('settings.soundEnabled')} valuePropName="checked">
            <Switch />
          </Form.Item>

          <Divider />

          <Form.Item
            name="queue_min_service_mins"
            label={
              <span>
                <ClockCircleOutlined style={{ marginLeft: 6 }} />
                الوقت المتوقع للخدمة (طابور)
              </span>
            }
            extra="حد أدنى لمدة كل خدمة بالدقائق – يستخدم لحساب وقت الانتظار في قائمة الطابور"
            rules={[{ required: true, message: 'ادخل الوقت' }]}
          >
            <Select style={{ maxWidth: 220 }}>
              <Select.Option value={15}>15 دقيقة</Select.Option>
              <Select.Option value={20}>20 دقيقة</Select.Option>
              <Select.Option value={25}>25 دقيقة</Select.Option>
              <Select.Option value={30}>نصف ساعة (30 د)</Select.Option>
              <Select.Option value={45}>45 دقيقة (افتراضي)</Select.Option>
              <Select.Option value={60}>ساعة (60 د)</Select.Option>
              <Select.Option value={90}>ساعة ونصف (90 د)</Select.Option>
              <Select.Option value={120}>ساعتان (120 د)</Select.Option>
            </Select>
          </Form.Item>

          <Divider />

          <Form.Item label={<span><ClockCircleOutlined style={{ marginLeft: 6 }} />التاريخ والوقت</span>}>
            <Radio.Group
              value={datetimeMode}
              onChange={e => setDatetimeMode(e.target.value)}
              style={{ marginBottom: 12 }}
            >
              <Radio value="auto">تلقائي (من الجهاز)</Radio>
              <Radio value="manual">يدوي</Radio>
            </Radio.Group>

            {datetimeMode === 'auto' ? (
              <Input
                readOnly
                value={currentTime.toLocaleString('ar-EG')}
                prefix={<ClockCircleOutlined />}
                style={{ maxWidth: 280, display: 'block' }}
              />
            ) : (
              <DatePicker
                showTime
                value={manualDatetime}
                onChange={val => setManualDatetime(val)}
                format="YYYY/MM/DD HH:mm:ss"
                style={{ maxWidth: 280, display: 'block' }}
                placeholder="اختر التاريخ والوقت"
              />
            )}
            <div style={{ fontSize: 12, color: '#888', marginTop: 6 }}>
              {datetimeMode === 'manual'
                ? '⚠️ سيتم استخدام هذا الوقت عند إنشاء الفواتير بدلاً من وقت الجهاز'
                : 'يستخدم البرنامج التاريخ والوقت الحالي للجهاز تلقائياً'}
            </div>
          </Form.Item>

          <Button type="primary" htmlType="submit" loading={loading} icon={<SaveOutlined />}>
            {t('common.save')}
          </Button>
        </Form>
      )
    },
    {
      key: 'security',
      label: (
        <span>
          <LockOutlined /> الأمان
        </span>
      ),
      children: (
        <div dir="rtl">
          {/* Change Password */}
          <Card
            title={
              <span>
                <KeyOutlined style={{ marginLeft: 8, color: '#C9A96E' }} />
                تغيير كلمة السر
              </span>
            }
            style={{ marginBottom: 24 }}
          >
            <Form
              form={changePassForm}
              layout="vertical"
              onFinish={handleChangePassword}
              style={{ maxWidth: 400 }}
            >
              <Form.Item
                name="currentPassword"
                label="كلمة السر الحالية"
                rules={[{ required: true, message: 'يرجى إدخال كلمة السر الحالية' }]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="كلمة السر الحالية"
                />
              </Form.Item>

              <Form.Item
                name="newPassword"
                label="كلمة السر الجديدة"
                rules={[
                  { required: true, message: 'يرجى إدخال كلمة السر الجديدة' },
                  { min: 4, message: 'يجب أن تكون 4 أحرف على الأقل' },
                ]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="كلمة السر الجديدة"
                />
              </Form.Item>

              <Form.Item
                name="confirmPassword"
                label="تأكيد كلمة السر الجديدة"
                rules={[{ required: true, message: 'يرجى تأكيد كلمة السر الجديدة' }]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="تأكيد كلمة السر الجديدة"
                />
              </Form.Item>

              <Button
                type="primary"
                htmlType="submit"
                loading={securityLoading}
                icon={<SaveOutlined />}
              >
                حفظ كلمة السر الجديدة
              </Button>
            </Form>
          </Card>

          {/* Change Cashier Password */}
          <Card
            title={
              <span>
                <KeyOutlined style={{ marginLeft: 8, color: '#C9A96E' }} />
                تعيين أو تغيير كلمة سر الكاشير
              </span>
            }
            style={{ marginBottom: 24 }}
          >
            <Alert
              message="حساب الكاشير"
              description="الكاشير يملك صلاحية الدخول لإنشاء فواتير فقط، ولا يمكنه الوصول لباقي أقسام النظام. اترك كلمة السر الجديدة فارغة إذا أردت إلغاء حساب الكاشير."
              type="info"
              showIcon
              style={{ marginBottom: 16, maxWidth: 600 }}
            />
            <Form
              form={cashierPassForm}
              layout="vertical"
              onFinish={handleChangeCashierPassword}
              style={{ maxWidth: 400 }}
            >
              <Form.Item
                name="currentAdminPassword"
                label="كلمة سر المدير الحالية (للتأكيد)"
                rules={[{ required: true, message: 'يرجى إدخال كلمة سر المدير الحالية' }]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="كلمة سر المدير"
                />
              </Form.Item>

              <Form.Item
                name="newCashierPassword"
                label="كلمة سر الكاشير الجديدة"
                rules={[
                  { required: true, message: 'يرجى إدخال كلمة سر الكاشير' },
                  { min: 4, message: 'يجب أن تكون 4 أحرف على الأقل' },
                ]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="كلمة سر الكاشير"
                />
              </Form.Item>

              <Form.Item
                name="confirmCashierPassword"
                label="تأكيد كلمة سر الكاشير"
                rules={[{ required: true, message: 'يرجى تأكيد كلمة سر الكاشير' }]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="تأكيد الكلمة"
                />
              </Form.Item>

              <Button
                type="primary"
                htmlType="submit"
                loading={securityLoading}
                icon={<SaveOutlined />}
              >
                حفظ كلمة سر الكاشير
              </Button>
            </Form>
          </Card>

          {/* Page Protection */}
          <Card
            title={
              <span>
                <LockOutlined style={{ marginLeft: 8, color: '#C9A96E' }} />
                وضع الحماية - قفل الأقسام
              </span>
            }
          >
            <Alert
              message="وضع الحماية"
              description="فعّل الحماية على الأقسام التي تريد قفلها. عند محاولة الدخول لأي قسم محمي، سيُطلب إدخال كلمة السر."
              type="info"
              showIcon
              style={{ marginBottom: 20 }}
            />

            {/* Admin Bulk Actions */}
            <div className="flex gap-3 mb-4">
              <Button
                type="primary"
                danger
                icon={<LockOutlined />}
                onClick={handleLockAll}
              >
                قفل جميع الأقسام
              </Button>
              <Button
                icon={<UnlockOutlined />}
                onClick={handleUnlockAll}
                style={{ borderColor: '#52c41a', color: '#52c41a' }}
              >
                فتح جميع الأقسام (يطلب كلمة السر)
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {ALL_PAGES.map((page) => {
                const isProtected = protectedPagesState.includes(page.key);
                return (
                  <div
                    key={page.key}
                    className="flex items-center justify-between p-3 rounded-lg"
                    style={{
                      background: isProtected ? '#2D1F1F' : '#1E2A1E',
                      border: `1px solid ${isProtected ? '#FF6B6B44' : '#2D4A2D'}`,
                    }}
                  >
                    <span className="flex items-center gap-2">
                      {isProtected ? (
                        <LockOutlined style={{ color: '#FF6B6B' }} />
                      ) : (
                        <UnlockOutlined style={{ color: '#52c41a' }} />
                      )}
                      <span>{page.label}</span>
                    </span>
                    <Switch
                      checked={isProtected}
                      onChange={(checked) => togglePageProtection(page.key, checked)}
                      checkedChildren={<LockOutlined />}
                      unCheckedChildren={<UnlockOutlined />}
                    />
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )
    },
    {
      key: 'data',
      label: (
        <span style={{ color: '#FF6B6B' }}>
          <DeleteOutlined /> مسح البيانات
        </span>
      ),
      children: (
        <div>
          <Alert
            message="⚠️ منطقة خطرة"
            description="هذا القسم يحتوي على إجراءات خطيرة قد تؤدي إلى فقدان البيانات بشكل نهائي"
            type="error"
            showIcon
            style={{ marginBottom: 24 }}
          />

          <Card
            title={
              <span>
                <DeleteOutlined style={{ color: '#FF6B6B', marginLeft: 8 }} />
                مسح جميع البيانات
              </span>
            }
            style={{ 
              borderColor: '#FF6B6B',
              backgroundColor: '#3D2A1F'
            }}
          >
            <Space direction="vertical" size="large" style={{ width: '100%' }}>
              <div>
                <h3 style={{ color: '#FF6B6B', marginBottom: 12 }}>
                  ⚠️ تحذير شديد الأهمية
                </h3>
                <p style={{ marginBottom: 8 }}>
                  سيتم حذف <strong>جميع البيانات</strong> من النظام بشكل نهائي:
                </p>
                <ul style={{ paddingRight: 20, marginBottom: 16 }}>
                  <li>جميع الفواتير وسجل المبيعات</li>
                  <li>جميع بيانات العملاء</li>
                  <li>جميع الخدمات والمشروبات</li>
                  <li>جميع المنتجات والمستحضرات</li>
                  <li>جميع المواعيد</li>
                  <li>سجل الطابور الكامل</li>
                </ul>
              </div>

              <Alert
                message="💡 نصيحة مهمة"
                description="قم بعمل نسخة احتياطية من البيانات من تبويب 'النسخ الاحتياطي' قبل المتابعة"
                type="warning"
                showIcon
              />

              <div style={{ 
                padding: 16, 
                backgroundColor: '#3D2A1F',
                border: '2px dashed #FF6B6B',
                borderRadius: 8,
                textAlign: 'center'
              }}>
                <p style={{ marginBottom: 16, fontSize: 16, fontWeight: 'bold' }}>
                  هل أنت متأكد من رغبتك في حذف جميع البيانات؟
                </p>
                <Button
                  type="primary"
                  danger
                  size="large"
                  icon={<DeleteOutlined />}
                  onClick={handleClearAllData}
                  loading={loading}
                  style={{ minWidth: 200 }}
                >
                  مسح جميع البيانات نهائياً
                </Button>
                <p style={{ marginTop: 12, fontSize: 12, color: '#999' }}>
                  سيُطلب منك التأكيد مرتين قبل تنفيذ العملية
                </p>
              </div>

              <Alert
                message="📋 ماذا يحدث بعد الحذف؟"
                description={
                  <ul style={{ paddingRight: 20, marginTop: 8, marginBottom: 0 }}>
                    <li>سيتم مسح جميع البيانات من قاعدة البيانات</li>
                    <li>سيتم إعادة تشغيل النظام تلقائياً</li>
                    <li>يمكنك البدء من جديد بإدخال بيانات جديدة</li>
                    <li>الإعدادات العامة (اسم الصالون، الطابعة، إلخ) لن تتأثر</li>
                  </ul>
                }
                type="info"
                showIcon
              />
            </Space>
          </Card>
        </div>
      )
    },
    {
      key: 'appearance',
      label: '🎨 المظهر',
      children: (
        <div dir="rtl">
          <p style={{ marginBottom: 24, color: 'var(--text-secondary)', fontSize: 14 }}>
            اختر نظام الألوان المناسب لك. يُطبَّق التغيير فوراً دون إعادة تشغيل.
          </p>

          {/* Theme cards */}
          {[
            {
              id: 'default',
              name: 'البني الدافئ (الافتراضي)',
              colors: ['#453025', '#6B5842', '#FCE999', '#f6f3e1'],
              labels: ['الخلفية', 'الثانوي', 'التمييز', 'النص'],
            },
            {
              id: 'warm-natural',
              name: 'دافئ طبيعي',
              desc: 'Charcoal · French Beige · Rodeo Dust · Ivory',
              colors: ['#111111', '#AD7D56', '#CDB49E', '#F5F1EC'],
              labels: ['Charcoal Black', 'French Beige', 'Rodeo Dust', 'Ivory White'],
            },
            {
              id: 'burgundy-elegant',
              name: 'بوردو أنيق',
              desc: 'Grey Black · Burgundy · Dusty Olive · Ivory',
              colors: ['#1A1A1A', '#6D001A', '#B5AC8A', '#F5F1EC'],
              labels: ['Grey Black', 'Burgundy', 'Dusty Olive', 'Ivory White'],
            },
            {
              id: 'graphite-mint',
              name: 'جرافيت ونعناعي',
              desc: 'Graphite Grey · Mint Pop · Sky Blue · Cloud White',
              colors: ['#1F2933', '#2EE6A6', '#5BC0EB', '#FFFFFF'],
              labels: ['Graphite Grey', 'Mint Pop', 'Sky Blue', 'Cloud White'],
            },
            {
              id: 'crimson-steel',
              name: 'كريمسون وفولاذي',
              desc: 'Black · Crimson Red · Pure White · Steel Grey',
              colors: ['#000000', '#E61E32', '#FFFFFF', '#B3B3B3'],
              labels: ['Black', 'Crimson Red', 'Pure White', 'Steel Grey'],
            },
            {
              id: 'violet-lime',
              name: 'بنفسجي وليموني',
              desc: 'Black · Violet · White · Lime',
              colors: ['#000000', '#7E3BED', '#FFFFFF', '#C6FF34'],
              labels: ['Black', 'Violet', 'White', 'Lime'],
            },
            {
              id: 'neon-magenta',
              name: 'نيون وماجينتا',
              desc: 'Obsidian Black · Neon Cyan · Hot Magenta · Ice White',
              colors: ['#0F0F14', '#00F5FF', '#FF2E88', '#F8F9FB'],
              labels: ['Obsidian Black', 'Neon Cyan', 'Hot Magenta', 'Ice White'],
            },
            {
              id: 'autumn-coffee',
              name: 'قهوة الخريف',
              desc: 'Deep Coffee · Burnt Orange · Muted Sand · Soft Ivory',
              colors: ['#2B1E17', '#E4572E', '#E8D8C3', '#FBF6EE'],
              labels: ['Deep Coffee', 'Burnt Orange', 'Muted Sand', 'Soft Ivory'],
            },
            {
              id: 'ink-cherry',
              name: 'حبر وكرز',
              desc: 'Ink Black · Cherry Red · Soft Blush · Warm Grey',
              colors: ['#111111', '#C1121F', '#F2C6C2', '#DADADA'],
              labels: ['Ink Black', 'Cherry Red', 'Soft Blush', 'Warm Grey'],
            },
          ].map((theme) => {
            const isSelected = selectedTheme === theme.id;
            return (
              <div
                key={theme.id}
                onClick={() => handleSaveTheme(theme.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 16,
                  padding: '14px 18px',
                  marginBottom: 12,
                  borderRadius: 10,
                  border: isSelected
                    ? '2px solid var(--accent)'
                    : '2px solid var(--border-color)',
                  background: isSelected ? 'rgba(255,255,255,0.06)' : 'var(--card-bg)',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  boxShadow: isSelected ? '0 0 0 3px rgba(255,255,255,0.08)' : 'none',
                }}
              >
                {/* Color swatches */}
                <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                  {theme.colors.map((c, i) => (
                    <div
                      key={i}
                      title={theme.labels[i]}
                      style={{
                        width: 28,
                        height: 44,
                        borderRadius: 6,
                        background: c,
                        border: '1px solid rgba(255,255,255,0.15)',
                      }}
                    />
                  ))}
                </div>

                {/* Name */}
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 'bold', fontSize: 15, color: 'var(--text-primary)' }}>
                    {theme.name}
                  </div>
                  {theme.desc && (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      {theme.desc}
                    </div>
                  )}
                </div>

                {/* Badge */}
                {isSelected && (
                  <div style={{
                    background: 'var(--accent)',
                    color: '#1A1A1A',
                    fontWeight: 'bold',
                    fontSize: 12,
                    padding: '3px 10px',
                    borderRadius: 20,
                    flexShrink: 0,
                  }}>
                    ✓ مفعّل
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )
    }
  ];

  return (
    <>
      <Card>
        <Tabs items={tabItems} />
      </Card>

      {/* Password Verification Modal - rendered at top level so works from any tab */}
      <Modal
        open={verifyModal.open}
        title={
          <div className="flex items-center gap-2" dir="rtl">
            <LockOutlined className="text-accent" />
            <span>{verifyModal.title}</span>
          </div>
        }
        footer={null}
        onCancel={() => setVerifyModal({ open: false, title: '', onSuccess: null })}
        centered
        width={380}
        destroyOnClose
      >
        <div dir="rtl" style={{ paddingTop: 12 }}>
          <p className="text-text-secondary mb-3 text-sm">
            أدخل كلمة السر للتأكيد
          </p>
          <Input.Password
            prefix={<LockOutlined />}
            placeholder="كلمة السر"
            value={verifyPassword}
            onChange={(e) => { setVerifyPassword(e.target.value); setVerifyError(''); }}
            onPressEnter={handleVerifyConfirm}
            autoFocus
            size="large"
            style={{ marginBottom: 8 }}
          />
          {verifyError && (
            <p className="text-red-400 text-sm mb-2">{verifyError}</p>
          )}
          <div className="flex gap-2 mt-3">
            <Button
              type="primary"
              onClick={handleVerifyConfirm}
              loading={verifyLoading}
              className="flex-1"
              style={{ background: '#C9A96E', borderColor: '#C9A96E', color: '#1A1A1A' }}
            >
              تأكيد
            </Button>
            <Button
              onClick={() => setVerifyModal({ open: false, title: '', onSuccess: null })}
              className="flex-1"
            >
              إلغاء
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
};

export default Settings;
