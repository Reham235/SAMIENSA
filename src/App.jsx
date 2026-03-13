import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Spin } from 'antd';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard/Dashboard';
import InvoiceCreate from './pages/Invoice/InvoiceCreate';
import InvoiceHistory from './pages/Invoice/InvoiceHistory';
import Services from './pages/Services/Services';
import Products from './pages/Products/Products';
import Customers from './pages/Customers/Customers';
import Queue from './pages/Queue/Queue';
import Appointments from './pages/Appointments/Appointments';
import Employees from './pages/Employees/Employees';
import Reports from './pages/Reports/Reports';
import Settings from './pages/Settings/Settings';
import Expenses from './pages/Expenses/Expenses';
import WholesaleInvoice from './pages/Wholesale/WholesaleInvoice';
import WholesaleClients from './pages/Wholesale/WholesaleClients';
import WholesaleHistory from './pages/Wholesale/WholesaleHistory';
import WholesaleQuotation from './pages/Wholesale/WholesaleQuotation';
import Suppliers from './pages/Suppliers/Suppliers';
import PurchaseOrders from './pages/Suppliers/PurchaseOrders';
import { AuthProvider, useAuth } from './context/AuthContext';
import { InvoiceDraftProvider } from './context/InvoiceDraftContext';
import SetupScreen from './pages/Auth/SetupScreen';
import LoginScreen from './pages/Auth/LoginScreen';
import DevPasswordScreen from './pages/Auth/DevPasswordScreen';

function AppContent() {
  const { i18n } = useTranslation();
  const { isAuthenticated, isFirstRun, isActivated, authLoading, userRole } = useAuth();

  useEffect(() => {
    const loadLanguagePreference = async () => {
      try {
        const result = await window.electronAPI.settings.get('default_language');
        if (result.success && result.data) {
          i18n.changeLanguage(result.data);
        }
      } catch (error) {
        console.error('Error loading language preference:', error);
      }
    };
    loadLanguagePreference();
  }, [i18n]);

  // theme is loaded and applied by ThemeContext (src/context/ThemeContext.jsx)

  // منع النسخ والقائمة المنبثقة
  useEffect(() => {
    const handleContextMenu = (e) => {
      e.preventDefault();
      return false;
    };

    const handleCopy = (e) => {
      const target = e.target;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        target.closest('.ant-input') ||
        target.closest('.ant-input-number')
      ) {
        return true;
      }
      e.preventDefault();
      return false;
    };

    const handleKeyDown = (e) => {
      const target = e.target;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        target.closest('.ant-input') ||
        target.closest('.ant-input-number')
      ) {
        return true;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'x' || e.key === 'a')) {
        e.preventDefault();
        return false;
      }
    };

    const handleDragStart = (e) => {
      e.preventDefault();
      return false;
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopy);
    document.addEventListener('cut', handleCopy);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('dragstart', handleDragStart);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopy);
      document.removeEventListener('cut', handleCopy);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('dragstart', handleDragStart);
    };
  }, []);

  if (authLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-primary">
        <Spin size="large" />
      </div>
    );
  }

  if (!isActivated) {
    return <DevPasswordScreen />;
  }

  if (isFirstRun) {
    return <SetupScreen />;
  }

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  if (userRole === 'cashier') {
    return (
      <Layout>
        <Routes>
          <Route path="/" element={<Navigate to="/invoice" replace />} />
          <Route path="/invoice" element={<InvoiceCreate />} />
          <Route path="*" element={<Navigate to="/invoice" replace />} />
        </Routes>
      </Layout>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/invoice" element={<InvoiceCreate />} />
        <Route path="/invoice/history" element={<InvoiceHistory />} />
        <Route path="/services" element={<Services />} />
        <Route path="/products" element={<Products />} />
        <Route path="/customers" element={<Customers />} />
        <Route path="/queue" element={<Queue />} />
        <Route path="/appointments" element={<Appointments />} />
        <Route path="/employees" element={<Employees />} />
        <Route path="/expenses" element={<Expenses />} />
        <Route path="/wholesale" element={<WholesaleInvoice />} />
        <Route path="/wholesale/clients" element={<WholesaleClients />} />
        <Route path="/wholesale/history" element={<WholesaleHistory />} />
        <Route path="/wholesale/quotation" element={<WholesaleQuotation />} />
        <Route path="/suppliers" element={<Suppliers />} />
        <Route path="/suppliers/purchases" element={<PurchaseOrders />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

function App() {
  return (
    <AuthProvider>
      <InvoiceDraftProvider>
        <AppContent />
      </InvoiceDraftProvider>
    </AuthProvider>
  );
}

export default App;
