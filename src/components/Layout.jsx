import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  DashboardOutlined,
  FileTextOutlined,
  ScissorOutlined,
  ShoppingOutlined,
  UserOutlined,
  TeamOutlined,
  CalendarOutlined,
  BarChartOutlined,
  SettingOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  GlobalOutlined,
  IdcardOutlined,
  LockOutlined,
  UnlockOutlined,
  LogoutOutlined,
  WalletOutlined,
  SearchOutlined,
  TagsOutlined,
  ShopOutlined,
  DownOutlined,
  RightOutlined,
  HistoryOutlined,
  FileAddOutlined,
  QuestionCircleOutlined,
  PhoneOutlined,
  CodeOutlined,
  BellOutlined,
  WarningOutlined,
  ClockCircleOutlined as ClockIcon,
  FileExclamationOutlined
} from '@ant-design/icons';
import { Input, Modal, List, Tag, Button, Badge, Popover } from 'antd';
import { useAuth } from '../context/AuthContext';
import PageLockModal from '../pages/Auth/PageLockModal';
import SalonLogo from './SalonLogo';
import toast from 'react-hot-toast';

const Layout = ({ children }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { protectedPages, logout, sessionUnlocked, lockSession, unlockSession, userRole } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [lockModal, setLockModal] = useState({ open: false, pendingRoute: null, label: '' });
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  // Quick-lock modal (to unlock the session)
  const [quickUnlockOpen, setQuickUnlockOpen] = useState(false);
  const [quickUnlockPwd, setQuickUnlockPwd] = useState('');
  const [quickUnlockError, setQuickUnlockError] = useState('');
  const [quickUnlockLoading, setQuickUnlockLoading] = useState(false);
  const [expandedMenus, setExpandedMenus] = useState(new Set(['/invoice', '/wholesale', '/suppliers']));
  const [helpOpen, setHelpOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notifVisible, setNotifVisible] = useState(false);

  const loadNotifications = async () => {
    try {
      if (!window.electronAPI?.db) return;
      const today = new Date().toISOString().split('T')[0];
      const [lowStock, appointments, pending] = await Promise.all([
        window.electronAPI.db.query(
          `SELECT name_ar, stock, min_stock FROM products WHERE stock <= min_stock AND is_active = 1 AND stock >= 0 ORDER BY stock ASC LIMIT 8`
        ),
        window.electronAPI.db.query(
          `SELECT customer_name, start_time FROM appointments WHERE DATE(start_time) = ? AND status IN ('pending','confirmed') ORDER BY start_time LIMIT 5`,
          [today]
        ),
        window.electronAPI.db.get(
          `SELECT COUNT(*) as cnt, COALESCE(SUM(balance),0) as tot FROM invoices WHERE balance > 0 AND status = 'pending'`
        )
      ]);
      const items = [];
      (lowStock.data || []).forEach(p => items.push({
        type: 'warning', key: `stock-${p.name_ar}`,
        msg: `${p.name_ar} — مخزون منخفض (${p.stock} قطعة)`,
        icon: 'stock'
      }));
      const pendingData = pending?.data || pending;
      if (pendingData?.cnt > 0) items.push({
        type: 'error', key: 'pending-inv',
        msg: `${pendingData.cnt} فاتورة معلقة — إجمالي ${(pendingData.tot || 0).toFixed(2)} جنيه`,
        icon: 'invoice'
      });
      (appointments.data || []).forEach(a => items.push({
        type: 'info', key: `appt-${a.start_time}`,
        msg: `موعد: ${a.customer_name || 'غير محدد'} — ${a.start_time?.slice(11, 16) || ''}`,
        icon: 'calendar'
      }));
      setNotifications(items);
    } catch {}
  };

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 60000);
    return () => clearInterval(interval);
  }, []);

  const toggleExpand = (key) => {
    setExpandedMenus(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  let menuItems = [
    { key: '/', icon: <DashboardOutlined />, label: t('nav.dashboard') },
    { key: '/invoice', icon: <FileTextOutlined />, label: t('nav.invoice'), children: [
      { key: '/invoice', icon: <FileTextOutlined />, label: 'فاتورة جديدة' },
      { key: '/invoice/history', icon: <HistoryOutlined />, label: 'سجل الفواتير' },
    ]},
    { key: '/services', icon: <ScissorOutlined />, label: t('nav.services') },
    { key: '/products', icon: <ShoppingOutlined />, label: t('nav.products') },
    { key: '/suppliers', icon: <ShopOutlined />, label: 'الموردين', children: [
      { key: '/suppliers', icon: <ShopOutlined />, label: 'الموردون' },
      { key: '/suppliers/purchases', icon: <FileAddOutlined />, label: 'فواتير الشراء' },
    ]},
    { key: '/wholesale', icon: <TagsOutlined />, label: t('nav.wholesale'), children: [
      { key: '/wholesale', icon: <FileTextOutlined />, label: 'فاتورة جملة' },
      { key: '/wholesale/quotation', icon: <FileTextOutlined />, label: 'كشف أسعار' },
      { key: '/wholesale/clients', icon: <TeamOutlined />, label: 'عملاء الجملة' },
      { key: '/wholesale/history', icon: <HistoryOutlined />, label: 'سجل الفواتير' },
    ]},
    { key: '/customers', icon: <UserOutlined />, label: t('nav.customers') },
    { key: '/queue', icon: <TeamOutlined />, label: t('nav.queue') },
    { key: '/appointments', icon: <CalendarOutlined />, label: t('nav.appointments') },
    { key: '/employees', icon: <IdcardOutlined />, label: t('nav.employees') },
    { key: '/expenses', icon: <WalletOutlined />, label: 'المصروفات' },
    { key: '/reports', icon: <BarChartOutlined />, label: t('nav.reports') },
    { key: '/settings', icon: <SettingOutlined />, label: t('nav.settings') }
  ];

  if (userRole === 'cashier') {
    menuItems = [
      { key: '/invoice', icon: <FileTextOutlined />, label: t('nav.invoice') }
    ];
  }

  // أسماء الصفحات المحمية المختارة في الإعدادات
  const protectedPageLabels = menuItems
    .filter(m => protectedPages.includes(m.key))
    .map(m => m.label);

  // أول قسم مفتوح (غير محمي) — يُستخدم للتحويل الإجباري
  const getFirstOpenRoute = () => {
    const allRoutes = menuItems.flatMap(m => m.children ? m.children : [m]);
    const open = allRoutes.find(m => !protectedPages.includes(m.key));
    return open ? open.key : '/';
  };

  // عند تغيّر حالة القفل أو عند الدخول: إذا الصفحة الحالية محمية والجلسة مقفولة → حوّل فوراً
  useEffect(() => {
    if (userRole === 'cashier' && location.pathname !== '/invoice') {
      navigate('/invoice', { replace: true });
    } else if (userRole === 'admin' && !sessionUnlocked && protectedPages.includes(location.pathname)) {
      navigate(getFirstOpenRoute(), { replace: true });
    }
  }, [sessionUnlocked, protectedPages, location.pathname, userRole]);

  const handleNavigate = (route, label) => {
    if (userRole === 'cashier') return; // Cannot navigate away
    if (!sessionUnlocked && protectedPages.includes(route)) {
      setLockModal({ open: true, pendingRoute: route, label });
    } else {
      navigate(route);
    }
  };

  // Quick session lock / unlock
  const handleQuickLockClick = () => {
    if (protectedPages.length === 0) {
      toast('لا توجد أقسام محمية، قم بتحديدها من الإعدادات ← وضع الحماية', { icon: 'ℹ️', duration: 3000 });
      return;
    }
    if (sessionUnlocked) {
      // مفتوح → أعد تفعيل الحماية فوراً
      lockSession();
      // إذا كانت الصفحة الحالية محمية، حوّل للقسم المفتوح
      if (protectedPages.includes(location.pathname)) {
        navigate(getFirstOpenRoute(), { replace: true });
      }
      toast.success(`تم قفل ${protectedPages.length} أقسام محمية`, { duration: 2500 });
    } else {
      // مقفل → اطلب كلمة السر لفتح الجلسة
      setQuickUnlockPwd('');
      setQuickUnlockError('');
      setQuickUnlockOpen(true);
    }
  };

  const handleQuickUnlockConfirm = async () => {
    if (!quickUnlockPwd) { setQuickUnlockError('يرجى إدخال كلمة السر'); return; }
    try {
      setQuickUnlockLoading(true);
      setQuickUnlockError('');
      const result = await window.electronAPI.auth.verifyPassword(quickUnlockPwd);
      if (result.success) {
        unlockSession();
        setQuickUnlockOpen(false);
        toast.success(`تم فتح ${protectedPages.length} أقسام محمية في هذه الجلسة`, { duration: 2500 });
      } else {
        setQuickUnlockError('كلمة السر غير صحيحة');
      }
    } catch {
      setQuickUnlockError('حدث خطأ، حاول مرة أخرى');
    } finally {
      setQuickUnlockLoading(false);
    }
  };

  const handleLockSuccess = () => {
    const route = lockModal.pendingRoute;
    setLockModal({ open: false, pendingRoute: null, label: '' });
    navigate(route);
  };

  const handleLockCancel = () => {
    setLockModal({ open: false, pendingRoute: null, label: '' });
  };

  const toggleLanguage = () => {
    const newLang = i18n.language === 'ar' ? 'en' : 'ar';
    i18n.changeLanguage(newLang);
    window.electronAPI.settings.set('default_language', newLang);
  };

  const handleSearch = async (q) => {
    setSearchQuery(q);
    if (!q || q.length < 2) { setSearchResults([]); return; }
    try {
      const [custRes, invRes, prodRes] = await Promise.all([
        window.electronAPI.db.query(
          `SELECT id, name, phone FROM customers WHERE name LIKE ? OR phone LIKE ? LIMIT 5`,
          [`%${q}%`, `%${q}%`]
        ),
        window.electronAPI.db.query(
          `SELECT id, invoice_number, customer_name, total FROM invoices WHERE invoice_number LIKE ? OR customer_name LIKE ? LIMIT 5`,
          [`%${q}%`, `%${q}%`]
        ),
        window.electronAPI.db.query(
          `SELECT id, name_ar FROM products WHERE name_ar LIKE ? OR name_en LIKE ? LIMIT 5`,
          [`%${q}%`, `%${q}%`]
        )
      ]);
      const results = [
        ...(custRes.data || []).map(r => ({ type: 'عميل', label: `${r.name} — ${r.phone}`, route: '/customers' })),
        ...(invRes.data || []).map(r => ({ type: 'فاتورة', label: `${r.invoice_number} — ${r.customer_name} (${(r.total||0).toFixed(2)} ج)`, route: '/invoice/history' })),
        ...(prodRes.data || []).map(r => ({ type: 'منتج', label: r.name_ar, route: '/products' }))
      ];
      setSearchResults(results);
    } catch (e) {
      setSearchResults([]);
    }
  };

  const handleSearchSelect = (item) => {
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults([]);
    navigate(item.route);
  };

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <div
        className={`flex flex-col bg-background-card border-r border-border transition-all duration-300 ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        {/* Header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-border">
          {!collapsed && (
            <div className="flex items-center gap-2">
              <SalonLogo size={32} color="#FCE999" />
              <span className="font-bold text-lg text-accent">
                {t('app.name')}
              </span>
            </div>
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-2 hover:bg-background-hover rounded-lg transition-colors"
          >
            {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          </button>
        </div>

        {/* Help Button */}
        <div className="px-3 pt-3 pb-1">
          <button
            onClick={() => setHelpOpen(true)}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg transition-all
              text-text-secondary hover:bg-background-hover hover:text-accent
              ${collapsed ? 'justify-center' : ''}`}
            style={{ border: '1px solid rgba(252,233,153,0.18)', background: 'rgba(252,233,153,0.05)' }}
          >
            <QuestionCircleOutlined style={{ fontSize: 18, color: '#FCE999' }} />
            {!collapsed && (
              <span className="flex-1 text-right" style={{ fontSize: 13, color: '#FCE999', fontWeight: 600 }}>المساعدة</span>
            )}
          </button>
        </div>

        {/* Menu Items */}
        <nav className="py-4 flex-1 overflow-y-auto">
          {menuItems.map((item) => {
            if (item.children) {
              const isGroupActive = item.children.some(c => location.pathname === c.key);
              const isExpanded = expandedMenus.has(item.key);
              return (
                <div key={item.key}>
                  <button
                    onClick={() => collapsed ? null : toggleExpand(item.key)}
                    className={`w-full flex items-center gap-3 px-4 py-3 transition-all
                      ${isGroupActive ? 'text-accent font-semibold' : 'text-text-secondary hover:bg-background-hover hover:text-accent'}
                      ${collapsed ? 'justify-center' : ''}
                    `}
                  >
                    <span className="text-xl">{item.icon}</span>
                    {!collapsed && (
                      <>
                        <span className="flex-1 text-right">{item.label}</span>
                        {isExpanded ? <DownOutlined className="text-xs" /> : <RightOutlined className="text-xs" />}
                      </>
                    )}
                  </button>
                  {!collapsed && isExpanded && item.children.map(child => {
                    const isActive = location.pathname === child.key;
                    const isLocked = protectedPages.includes(child.key);
                    return (
                      <button
                        key={child.key + '_child'}
                        onClick={() => handleNavigate(child.key, child.label)}
                        style={{
                          borderRight: isActive ? '3px solid #FAE3BB' : '3px solid transparent',
                          background: isActive
                            ? 'rgba(250,227,187,0.13)'
                            : 'transparent',
                          marginBottom: 1,
                        }}
                        className={`w-full flex items-center gap-2 py-2 transition-all pr-10 pl-4
                          ${
                            isActive
                              ? 'text-accent font-semibold'
                              : 'text-text-secondary hover:bg-background-hover hover:text-accent'
                          }
                        `}
                      >
                        <span style={{
                          width: 5, height: 5, borderRadius: '50%',
                          background: isActive ? '#FAE3BB' : 'currentColor',
                          opacity: isActive ? 1 : 0.45,
                          flexShrink: 0
                        }} />
                        <span className="flex-1 text-right" style={{ fontSize: 13 }}>{child.label}</span>
                        {isLocked && !sessionUnlocked && <LockOutlined className="text-xs opacity-60" />}
                      </button>
                    );
                  })}
                </div>
              );
            }
            const isActive = location.pathname === item.key;
            const isLocked = protectedPages.includes(item.key);
            return (
              <button
                key={item.key}
                onClick={() => handleNavigate(item.key, item.label)}
                className={`w-full flex items-center gap-3 px-4 py-3 transition-all
                  ${
                    isActive
                      ? 'bg-accent text-primary-dark font-semibold border-r-4 border-accent'
                      : 'text-text-secondary hover:bg-background-hover hover:text-accent'
                  }
                  ${collapsed ? 'justify-center' : ''}
                `}
              >
                <span className="text-xl">{item.icon}</span>
                {!collapsed && (
                  <span className="flex-1 text-right">{item.label}</span>
                )}
                {!collapsed && isLocked && !sessionUnlocked && (
                  <LockOutlined className="text-xs opacity-60" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="h-16 bg-background-card border-b border-border flex items-center justify-between px-6">
          <h1 className="text-xl font-semibold">
            {(() => {
              for (const item of menuItems) {
                if (item.children) {
                  const child = item.children.find(c => c.key === location.pathname);
                  if (child) return child.label;
                } else if (item.key === location.pathname) {
                  return item.label;
                }
              }
              return t('app.name');
            })()}
          </h1>
          
          <div className="flex items-center gap-4">
            {/* Quick Session Lock */}
            {userRole === 'admin' && (
              <button
                onClick={handleQuickLockClick}
                title={sessionUnlocked
                  ? `قفل الأقسام المحمية (${protectedPages.length})`    
                  : `فتح الأقسام المحمية (${protectedPages.length})` 
                }
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 14px',
                  borderRadius: 8,
                  border: protectedPages.length === 0 ? '1px solid rgba(255,255,255,0.15)' : 'none',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 14,
                  transition: 'all 0.2s',
                  background: protectedPages.length === 0
                    ? 'rgba(255,255,255,0.06)'
                    : sessionUnlocked ? 'rgba(46,230,166,0.15)' : 'rgba(230,30,50,0.15)',
                  color: protectedPages.length === 0
                    ? '#888'
                    : sessionUnlocked ? '#2EE6A6' : '#ff4d4f',
                }}
              >
                {protectedPages.length === 0
                  ? <><LockOutlined style={{ fontSize: 16 }} /><span>لا توجد حماية</span></>
                  : sessionUnlocked
                    ? <><UnlockOutlined style={{ fontSize: 16 }} /><span>مفتوح ({protectedPages.length})</span></>
                    : <><LockOutlined style={{ fontSize: 16 }} /><span>مقفل ({protectedPages.length})</span></>}
              </button>
            )}

            {/* Notification Bell */}
            <Popover
              open={notifVisible}
              onOpenChange={setNotifVisible}
              trigger="click"
              placement="bottomLeft"
              arrow={false}
              content={
                <div dir="rtl" style={{ width: 320, maxHeight: 420, overflowY: 'auto' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <span style={{ fontWeight: 700, fontSize: 14 }}>الإشعارات</span>
                    <button
                      onClick={loadNotifications}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#888', fontSize: 12 }}
                    >تحديث</button>
                  </div>
                  {notifications.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '24px 0', color: '#888', fontSize: 13 }}>لا توجد إشعارات</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {notifications.map(n => (
                        <div key={n.key} style={{
                          display: 'flex', alignItems: 'flex-start', gap: 10,
                          padding: '10px 12px', borderRadius: 8,
                          background: n.type === 'warning' ? 'rgba(250,173,20,0.10)'
                            : n.type === 'error' ? 'rgba(255,77,79,0.10)'
                            : 'rgba(22,119,255,0.10)',
                          border: `1px solid ${n.type === 'warning' ? 'rgba(250,173,20,0.3)'
                            : n.type === 'error' ? 'rgba(255,77,79,0.3)'
                            : 'rgba(22,119,255,0.25)'}`
                        }}>
                          <span style={{ fontSize: 16, flexShrink: 0, marginTop: 1 }}>
                            {n.icon === 'stock' ? <WarningOutlined style={{ color: '#faad14' }} />
                              : n.icon === 'invoice' ? <FileExclamationOutlined style={{ color: '#ff4d4f' }} />
                              : <ClockIcon style={{ color: '#1677ff' }} />}
                          </span>
                          <span style={{ fontSize: 13, lineHeight: 1.5 }}>{n.msg}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              }
            >
              <button
                className="flex items-center gap-1 px-3 py-2 bg-background-hover hover:bg-secondary rounded-lg transition-colors"
                title="الإشعارات"
              >
                <Badge count={notifications.length} size="small" offset={[2, -2]}>
                  <BellOutlined style={{ fontSize: 18 }} />
                </Badge>
              </button>
            </Popover>

            {/* Global Search */}
            <button
              onClick={() => { setSearchOpen(true); setSearchQuery(''); setSearchResults([]); }}
              className="flex items-center gap-2 px-3 py-2 bg-background-hover hover:bg-secondary rounded-lg transition-colors"
              title="بحث"
            >
              <SearchOutlined />
              <span className="text-sm">بحث</span>
            </button>

            {/* Language Toggle */}
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-2 px-4 py-2 bg-background-hover hover:bg-secondary rounded-lg transition-colors"
            >
              <GlobalOutlined />
              <span>{i18n.language === 'ar' ? 'EN' : 'عربي'}</span>
            </button>

            {/* User Info */}
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 bg-accent rounded-full flex items-center justify-center">
                <UserOutlined className="text-primary-dark" />
              </div>
            </div>

            {/* Logout */}
            <button
              onClick={logout}
              title="تسجيل الخروج"
              className="flex items-center gap-2 px-3 py-2 bg-background-hover hover:bg-red-900 hover:text-red-300 rounded-lg transition-colors text-text-secondary"
            >
              <LogoutOutlined />
              {!collapsed && <span className="text-sm">خروج</span>}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-auto bg-primary p-6">{children}</main>
      </div>

      {/* Page Lock Modal */}
      <PageLockModal
        open={lockModal.open}
        pageName={lockModal.label}
        onSuccess={handleLockSuccess}
        onCancel={handleLockCancel}
      />

      {/* Quick Unlock Modal */}
      <Modal
        open={quickUnlockOpen}
        onCancel={() => setQuickUnlockOpen(false)}
        footer={null}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} dir="rtl">
            <LockOutlined style={{ color: 'var(--accent)' }} />
            <span>فتح الأقسام المحمية</span>
          </div>
        }
        centered
        width={360}
        destroyOnClose
      >
        <div dir="rtl" style={{ paddingTop: 8 }}>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 10 }}>
            أدخل كلمة السر لفتح الأقسام المحمية ({protectedPages.length} أقسام) في هذه الجلسة
          </p>
          {protectedPageLabels.length > 0 && (
            <div style={{
              background: 'rgba(255,255,255,0.05)',
              borderRadius: 6,
              padding: '7px 12px',
              marginBottom: 12,
              fontSize: 12,
              color: 'var(--text-muted)',
              lineHeight: 1.8,
            }}>
              {protectedPageLabels.join(' · ')}
            </div>
          )}
          <Input.Password
            prefix={<LockOutlined />}
            placeholder="كلمة السر"
            value={quickUnlockPwd}
            onChange={e => { setQuickUnlockPwd(e.target.value); setQuickUnlockError(''); }}
            onPressEnter={handleQuickUnlockConfirm}
            autoFocus
            size="large"
            style={{ marginBottom: 8 }}
          />
          {quickUnlockError && (
            <p style={{ color: 'var(--error)', fontSize: 13, marginBottom: 8 }}>{quickUnlockError}</p>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <Button
              type="primary"
              onClick={handleQuickUnlockConfirm}
              loading={quickUnlockLoading}
              style={{ flex: 1, background: 'var(--accent)', borderColor: 'var(--accent)', color: '#1A1A1A', fontWeight: 600 }}
            >
              فتح الأقسام
            </Button>
            <Button onClick={() => setQuickUnlockOpen(false)} style={{ flex: 1 }}>إلغاء</Button>
          </div>
        </div>
      </Modal>

      {/* Help / About Modal */}
      <Modal
        open={helpOpen}
        onCancel={() => setHelpOpen(false)}
        footer={null}
        title={null}
        centered
        width={440}
        destroyOnClose
        styles={{ body: { padding: 0, borderRadius: 16, overflow: 'hidden' } }}
      >
        <div dir="rtl" style={{ fontFamily: 'inherit' }}>
          {/* Header */}
          <div style={{
            background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
            padding: '32px 28px 24px',
            textAlign: 'center',
            position: 'relative',
          }}>
            <div style={{
              width: 72, height: 72,
              background: 'linear-gradient(135deg, #FCE999, #f0b429)',
              borderRadius: '50%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 16px',
              boxShadow: '0 8px 24px rgba(252,233,153,0.35)',
            }}>
              <CodeOutlined style={{ fontSize: 32, color: '#1a1a2e' }} />
            </div>
            <h2 style={{ color: '#FCE999', margin: 0, fontSize: 20, fontWeight: 700, marginBottom: 4 }}>المطوّر</h2>
            <p style={{ color: 'rgba(255,255,255,0.55)', margin: 0, fontSize: 13 }}>للدعم الفني والاستفسارات</p>
          </div>

          {/* Body */}
          <div style={{ padding: '24px 28px 28px', background: 'var(--background-card, #1e1e2e)' }}>
            {/* Developer Name */}
            <div style={{
              background: 'rgba(252,233,153,0.07)',
              border: '1px solid rgba(252,233,153,0.2)',
              borderRadius: 12,
              padding: '16px 20px',
              marginBottom: 16,
              display: 'flex', alignItems: 'center', gap: 14,
            }}>
              <div style={{
                width: 44, height: 44,
                background: 'rgba(252,233,153,0.15)',
                borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0,
              }}>
                <UserOutlined style={{ fontSize: 20, color: '#FCE999' }} />
              </div>
              <div>
                <p style={{ margin: 0, fontSize: 11, color: 'rgba(255,255,255,0.4)', marginBottom: 3 }}>اسم المطوّر</p>
                <p style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#FCE999', letterSpacing: 0.5 }}>خالد محمد الغريب</p>
              </div>
            </div>

            {/* Phone Numbers */}
            <p style={{ margin: '0 0 10px', fontSize: 12, color: 'rgba(255,255,255,0.4)', fontWeight: 600 }}>أرقام التواصل</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {['01060241230', '01019948857'].map((phone, i) => (
                <div key={i} style={{
                  background: i === 0 ? 'rgba(46,230,166,0.07)' : 'rgba(99,179,237,0.07)',
                  border: `1px solid ${i === 0 ? 'rgba(46,230,166,0.2)' : 'rgba(99,179,237,0.2)'}`,
                  borderRadius: 10,
                  padding: '12px 16px',
                  display: 'flex', alignItems: 'center', gap: 12,
                }}>
                  <div style={{
                    width: 36, height: 36,
                    background: i === 0 ? 'rgba(46,230,166,0.15)' : 'rgba(99,179,237,0.15)',
                    borderRadius: 8,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <PhoneOutlined style={{ fontSize: 16, color: i === 0 ? '#2EE6A6' : '#63B3ED' }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ margin: 0, fontSize: 11, color: 'rgba(255,255,255,0.4)', marginBottom: 2 }}>رقم {i === 0 ? 'الأول' : 'الثاني'}</p>
                    <p style={{ margin: 0, fontSize: 16, fontWeight: 700, color: i === 0 ? '#2EE6A6' : '#63B3ED', letterSpacing: 1, direction: 'ltr', textAlign: 'right' }}>{phone}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer note */}
            <div style={{
              marginTop: 20,
              padding: '10px 14px',
              background: 'rgba(255,255,255,0.04)',
              borderRadius: 8,
              textAlign: 'center',
            }}>
              <p style={{ margin: 0, fontSize: 12, color: 'rgba(255,255,255,0.35)', lineHeight: 1.7 }}>
                يسعدنا مساعدتك في أي وقت
              </p>
            </div>
          </div>
        </div>
      </Modal>

      {/* Global Search Modal */}
      <Modal
        open={searchOpen}
        onCancel={() => setSearchOpen(false)}
        footer={null}
        title={<span><SearchOutlined /> بحث سريع</span>}
        width={520}
      >
        <Input
          autoFocus
          placeholder="ابحث عن عميل، فاتورة، أو منتج..."
          value={searchQuery}
          onChange={e => handleSearch(e.target.value)}
          prefix={<SearchOutlined />}
          size="large"
          style={{ marginBottom: 12 }}
        />
        {searchResults.length > 0 ? (
          <List
            dataSource={searchResults}
            renderItem={item => (
              <List.Item
                style={{ cursor: 'pointer', padding: '8px 12px', borderRadius: 6 }}
                className="hover:bg-background-hover"
                onClick={() => handleSearchSelect(item)}
              >
                <Tag color={item.type === 'عميل' ? 'blue' : item.type === 'فاتورة' ? 'gold' : 'green'}>
                  {item.type}
                </Tag>
                <span style={{ marginRight: 8 }}>{item.label}</span>
              </List.Item>
            )}
          />
        ) : searchQuery.length >= 2 ? (
          <div style={{ textAlign: 'center', color: '#888', padding: 20 }}>لا توجد نتائج</div>
        ) : null}
      </Modal>
    </div>
  );
};

export default Layout;
