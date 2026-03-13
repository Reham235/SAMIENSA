import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useInvoiceDraft } from '../../context/InvoiceDraftContext';
import {
  Card,
  Tabs,
  Button,
  Input,
  InputNumber,
  Select,
  Radio,
  Table,
  AutoComplete,
  Modal,
  Form,
  Space,
  Typography,
  Divider,
  Tag,
  Row,
  Col,
  Badge,
  Alert,
  Switch,
  Tooltip
} from 'antd';
import {
  PlusOutlined,
  MinusOutlined,
  DeleteOutlined,
  PrinterOutlined,
  SaveOutlined,
  UserOutlined,
  ScissorOutlined,
  CoffeeOutlined,
  ShoppingOutlined,
  ReloadOutlined,
  SearchOutlined,
  GiftOutlined
} from '@ant-design/icons';
import toast from 'react-hot-toast';
import PrintPreviewModal from '../../components/PrintPreviewModal';
import { usePrintPreview } from '../../hooks/usePrintPreview';

const { Title, Text } = Typography;
const { TextArea } = Input;

function InvoiceCreate() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const { draft, setDraft, resetDraft } = useInvoiceDraft();
  const { previewHtml, previewLoading, printing: previewPrinting, showPreview, confirmPrint, closePreview } = usePrintPreview();

  const [editInvoiceId, setEditInvoiceId] = useState(null);

  // --- Draft state shims (persisted across navigation) ---
  const selectedCustomer        = draft.selectedCustomer;
  const setSelectedCustomer     = (v) => setDraft({ selectedCustomer: v });
  const customerSearchText      = draft.customerSearchText;
  const setCustomerSearchText   = (v) => setDraft({ customerSearchText: v });
  const customerPreviousBalance = draft.customerPreviousBalance;
  const setCustomerPreviousBalance = (v) => setDraft({ customerPreviousBalance: v });
  const selectedInvoiceEmployee    = draft.selectedInvoiceEmployee;
  const setSelectedInvoiceEmployee = (v) => setDraft({ selectedInvoiceEmployee: v });
  const invoiceItems    = draft.invoiceItems;
  const setInvoiceItems = (v) => setDraft({ invoiceItems: typeof v === 'function' ? v(draft.invoiceItems) : v });
  const subtotal        = draft.subtotal;
  const setSubtotal     = (v) => setDraft({ subtotal: v });
  const discountType    = draft.discountType;
  const setDiscountType = (v) => setDraft({ discountType: v });
  const discountValue   = draft.discountValue;
  const setDiscountValue = (v) => setDraft({ discountValue: v });
  const discountAmount  = draft.discountAmount;
  const setDiscountAmount = (v) => setDraft({ discountAmount: v });
  const total           = draft.total;
  const setTotal        = (v) => setDraft({ total: v });
  const paymentMethod   = draft.paymentMethod;
  const setPaymentMethod = (v) => setDraft({ paymentMethod: v });
  const paymentMethod2  = draft.paymentMethod2;
  const setPaymentMethod2 = (v) => setDraft({ paymentMethod2: v });
  const paidAmount      = draft.paidAmount;
  const setPaidAmount   = (v) => setDraft({ paidAmount: v });
  const paidAmount1     = draft.paidAmount1;
  const setPaidAmount1  = (v) => setDraft({ paidAmount1: v });
  const paidAmount2     = draft.paidAmount2;
  const setPaidAmount2  = (v) => setDraft({ paidAmount2: v });
  const balance         = draft.balance;
  const setBalance      = (v) => setDraft({ balance: v });
  const notes           = draft.notes;
  const setNotes        = (v) => setDraft({ notes: v });
  // --- End draft state shims ---

  // State (local — not persisted)
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Loyalty points
  const [customerLoyaltyPoints, setCustomerLoyaltyPoints] = useState(0);
  const [useLoyaltyPoints, setUseLoyaltyPoints] = useState(false);
  const [loyaltyDiscount, setLoyaltyDiscount] = useState(0);

  // Customer
  const [customers, setCustomers] = useState([]);
  const [showNewCustomerModal, setShowNewCustomerModal] = useState(false);

  // Items data
  const [services, setServices] = useState([]);
  const [drinks, setDrinks] = useState([]);
  const [products, setProducts] = useState([]);
  const [productSearch, setProductSearch] = useState('');
  const [categories, setCategories] = useState([]);
  const [activeEmployees, setActiveEmployees] = useState([]);
  
  // Load data on mount
  useEffect(() => {
    loadInitialData();

    if (location.state?.editInvoice) {
      const inv = location.state.editInvoice;
      setEditInvoiceId(inv.id);
      
      const loadInvoiceForEdit = async () => {
        try {
          const invData = await window.electronAPI.invoice.getById(inv.id);
          if (invData) {
            setDraft({
              selectedCustomer: invData.customer_id ? { id: invData.customer_id, name: invData.customer_name, phone: invData.customer_phone } : null,
              customerSearchText: invData.customer_name || '',
              customerPreviousBalance: 0, // Should be fetched if needed
              invoiceItems: invData.items.map(item => ({
                id: crypto.randomUUID(),
                ...item
              })),
              discountType: invData.discount_type || 'percentage',
              discountValue: invData.discount_value || 0,
              paymentMethod: invData.payment_method || 'cash',
              paymentMethod2: invData.payment_method_2 || '',
              paidAmount: invData.paid || 0,
              paidAmount1: invData.paid_amount_1 || 0,
              paidAmount2: invData.paid_amount_2 || 0,
              notes: invData.notes || '',
              // The totals will be re-calculated by calculateTotals effect
            });
          }
        } catch (error) {
          console.error("Error loading invoice for edit:", error);
          toast.error("حدث خطأ أثناء تحميل الفاتورة للتعديل");
        }
      };
      
      loadInvoiceForEdit();

      // Clear the state so it doesn't reload on every re-render/navigation back
      window.history.replaceState({}, document.title)
    }

    if (location.state?.fromQuotation) {
      const { invoiceItems: qItems, customerSearchText, notes: qNotes } = location.state.fromQuotation;
      setDraft({
        invoiceItems: qItems || [],
        customerSearchText: customerSearchText || '',
        selectedCustomer: null,
        notes: qNotes || ''
      });
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  // تحميل الرصيد السابق للعميل تلقائياً عند تغيير العميل (مثلاً عند القدوم من الطابور)
  useEffect(() => {
    if (selectedCustomer?.id && !editInvoiceId) {
      window.electronAPI.db.query(
        `SELECT COALESCE(SUM(balance), 0) as previous_balance FROM invoices WHERE customer_id = ? AND balance > 0`,
        [selectedCustomer.id]
      ).then(result => {
        if (result.success && result.data?.[0]) {
          setCustomerPreviousBalance(result.data[0].previous_balance || 0);
        }
      }).catch(() => {});
    }
  }, [selectedCustomer?.id]);
  
  // Calculate totals whenever items or discount changes
  useEffect(() => {
    calculateTotals();
  }, [invoiceItems, discountType, discountValue, loyaltyDiscount]);
  
  // Calculate balance when payment changes
  useEffect(() => {
    calculateBalance();
  }, [total, paidAmount]);
  
  /**
   * Load initial data
   */
  const loadInitialData = async () => {
    setLoading(true);
    try {
      // Check if Electron API is available
      if (!window.electronAPI || !window.electronAPI.db) {
        console.warn('Electron API not available');
        setLoading(false);
        return;
      }

      // Load customers
      const customersResult = await window.electronAPI.db.query(
        'SELECT * FROM customers ORDER BY name'
      );
      setCustomers(customersResult?.data || []);
      
      // Load service categories
      const categoriesResult = await window.electronAPI.db.query(
        'SELECT * FROM service_categories WHERE is_active = 1 ORDER BY display_order'
      );
      setCategories(categoriesResult?.data || []);
      
      // Load services
      const servicesResult = await window.electronAPI.db.query(
        'SELECT * FROM services WHERE is_active = 1 ORDER BY name_ar'
      );
      setServices(servicesResult?.data || []);
      
      // Load drinks
      const drinksResult = await window.electronAPI.db.query(
        'SELECT * FROM drinks WHERE is_active = 1 ORDER BY name_ar'
      );
      setDrinks(drinksResult?.data || []);
      
      // Load products
      const productsResult = await window.electronAPI.db.query(
        'SELECT * FROM products WHERE is_active = 1 ORDER BY name_ar'
      );
      setProducts(productsResult?.data || []);

      // Load active employees — try dedicated IPC, fallback to direct DB query
      try {
        let employees = [];
        if (window.electronAPI.employees) {
          const empResult = await window.electronAPI.employees.getAll(true);
          if (empResult?.success && Array.isArray(empResult?.data) && empResult.data.length > 0) {
            employees = empResult.data;
          }
        }
        // Fallback: always try direct DB query if result was empty
        if (employees.length === 0) {
          const fallback = await window.electronAPI.db.query(
            'SELECT * FROM employees WHERE is_active = 1 ORDER BY name ASC'
          );
          employees = fallback?.data || [];
        }
        setActiveEmployees(employees);
      } catch (empErr) {
        console.error('Error loading employees:', empErr);
      }
      
    } catch (error) {
      console.error('Error loading data:', error);
      toast.error('حدث خطأ أثناء تحميل البيانات');
    } finally {
      setLoading(false);
    }
  };
  
  /**
   * Calculate totals
   */
  const calculateTotals = () => {
    // Calculate subtotal
    const sub = invoiceItems.reduce((sum, item) => {
      return sum + (item.quantity * item.unit_price);
    }, 0);
    setSubtotal(sub);
    
    // Calculate discount
    let discount = 0;
    if (discountType === 'percentage' && discountValue > 0) {
      discount = (sub * discountValue) / 100;
    } else if (discountType === 'fixed' && discountValue > 0) {
      discount = Math.min(discountValue, sub);
    }
    setDiscountAmount(discount);
    
    // Calculate total (with loyalty discount)
    const finalTotal = Math.max(0, sub - discount - loyaltyDiscount);
    setTotal(finalTotal);
    
    // Set paid amount to total by default
    if (paidAmount === 0 && finalTotal > 0) {
      setPaidAmount(finalTotal);
    }
  };
  
  /**
   * Calculate balance
   */
  const calculateBalance = () => {
    const bal = total - paidAmount;
    setBalance(bal);
  };
  
  /**
   * Add item to invoice
   */
  const addItem = (item, type) => {
    // Check if item already exists
    const existingIndex = invoiceItems.findIndex(
      i => i.item_type === type && i.item_id === item.id
    );
    
    if (existingIndex >= 0) {
      // Increment quantity
      const newItems = [...invoiceItems];
      newItems[existingIndex].quantity += 1;
      newItems[existingIndex].subtotal = newItems[existingIndex].quantity * newItems[existingIndex].unit_price;
      setInvoiceItems(newItems);
    } else {
      // Add new item
      const newItem = {
        key: `${type}-${item.id}-${Date.now()}`,
        item_type: type,
        item_id: item.id,
        item_name_ar: item.name_ar,
        item_name_en: item.name_en,
        unit_price: item.price,
        quantity: 1,
        subtotal: item.price,
        stock: item.stock || null,
        first_time_discount_percent: item.first_time_discount_percent || 0,
        // تعيين الموظف المختار للفاتورة تلقائياً للخدمات
        employee_id: (type === 'service' && selectedInvoiceEmployee) ? selectedInvoiceEmployee.id : null,
        employee_name: (type === 'service' && selectedInvoiceEmployee) ? selectedInvoiceEmployee.name : null
      };
      setInvoiceItems([...invoiceItems, newItem]);
    }
    
    toast.success(`تم إضافة ${item.name_ar}`);
  };
  
  /**
   * Update employee assigned to a service item
   */
  const updateItemEmployee = (key, employeeId) => {
    const employee = activeEmployees.find(e => e.id === employeeId);
    setInvoiceItems(invoiceItems.map(item => {
      if (item.key === key) {
        return {
          ...item,
          employee_id: employeeId || null,
          employee_name: employee ? employee.name : null
        };
      }
      return item;
    }));
  };

  /**
   * تغيير الموظف على مستوى الفاتورة كلها
   * يُعيَّن تلقائياً لكل خدمات الفاتورة الموجودة
   */
  const handleInvoiceEmployeeChange = (employeeId) => {
    const employee = activeEmployees.find(e => e.id === employeeId) || null;
    setSelectedInvoiceEmployee(employee);
    // طبّق على كل بنود الخدمات الموجودة
    setInvoiceItems(prev => prev.map(item => {
      if (item.item_type !== 'service') return item;
      return {
        ...item,
        employee_id: employee ? employee.id : null,
        employee_name: employee ? employee.name : null
      };
    }));
  };

  /**
   * Remove item from invoice
   */
  const removeItem = (key) => {
    setInvoiceItems(invoiceItems.filter(item => item.key !== key));
  };
  
  /**
   * Update item quantity
   */
  const updateQuantity = (key, delta) => {
    const newItems = invoiceItems.map(item => {
      if (item.key === key) {
        const newQuantity = Math.max(1, item.quantity + delta);
        
        // Check stock for products
        if (item.item_type === 'product' && item.stock !== null && newQuantity > item.stock) {
          toast.error(`${item.item_name_ar}: ${t('invoice.insufficientStock')} (${t('invoice.stockAvailable')}: ${item.stock})`);
          return item;
        }
        
        return {
          ...item,
          quantity: newQuantity,
          subtotal: newQuantity * item.unit_price
        };
      }
      return item;
    });
    setInvoiceItems(newItems);
  };
  
  /**
   * Handle customer selection
   */
  const handleCustomerSelect = async (value, option) => {
    const customer = customers.find(c => c.id === value);
    setSelectedCustomer(customer);
    setCustomerSearchText(customer ? customer.name : '');
    // Reset loyalty points
    setUseLoyaltyPoints(false);
    setLoyaltyDiscount(0);
    setCustomerLoyaltyPoints(customer?.loyalty_points || 0);
    
    // Get customer's previous balance
    if (customer) {
      try {
        const result = await window.electronAPI.db.query(
          `SELECT COALESCE(SUM(balance), 0) as previous_balance 
           FROM invoices 
           WHERE customer_id = ? AND balance > 0`,
          [customer.id]
        );
        if (result.success && result.data && result.data[0]) {
          setCustomerPreviousBalance(result.data[0].previous_balance || 0);
        }
      } catch (error) {
        console.error('Error loading customer balance:', error);
      }
    } else {
      setCustomerPreviousBalance(0);
    }
  };
  
  /**
   * Handle new customer
   */
  const handleNewCustomer = async (values) => {
    try {
      // Check for duplicate name
      const dupCheck = await window.electronAPI.db.query(
        `SELECT id FROM customers WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))`,
        [values.name]
      );
      if (dupCheck.success && dupCheck.data && dupCheck.data.length > 0) {
        toast.error('يوجد عميل بنفس الاسم بالفعل');
        return;
      }
      const result = await window.electronAPI.db.run(
        `INSERT INTO customers (name, phone, address, notes) VALUES (?, ?, ?, ?)`,
        [values.name, values.phone || null, values.address || null, values.notes || null]
      );

      if (!result.success) {
        toast.error(result.error || 'حدث خطأ أثناء إضافة العميل');
        return;
      }

      const newCustomer = {
        id: result?.data?.lastInsertRowid,
        name: values.name,
        phone: values.phone || '',
        address: values.address || '',
        notes: values.notes || ''
      };

      setCustomers([...customers, newCustomer]);
      setSelectedCustomer(newCustomer);
      setCustomerSearchText(newCustomer.name);
      setShowNewCustomerModal(false);
      form.resetFields();
      toast.success(t('messages.saveSuccess'));
    } catch (error) {
      console.error('Error adding customer:', error);
      toast.error('حدث خطأ أثناء إضافة العميل');
    }
  };
  
  /**
   * Save invoice
   */
  const saveInvoice = async (shouldPrint = true) => {
    // Validation
    if (invoiceItems.length === 0) {
      toast.error(t('invoice.addItemsFirst'));
      return;
    }
    
   if (!paymentMethod) {
      toast.error('يرجى اختيار طريقة الدفع');
      return;
    }
    
    // For split payment, ensure paid amount is entered
    if (paymentMethod === 'split' && paidAmount <= 0) {
      toast.error('يرجى إدخال المبلغ المدفوع');
      return;
    }
    
    setSaving(true);
    
    try {
      const invoiceData = {
        customer_id: selectedCustomer?.id || null,
        customer_name: selectedCustomer?.name || null,
        customer_phone: selectedCustomer?.phone || null,
        items: invoiceItems,
        discount_type: discountType,
        discount_value: discountValue,
        payment_method: paymentMethod === 'split' ? 'cash' : paymentMethod, // Default to cash for split
        payment_method_2: null, // Split payment simplified - no second method
        paid_amount_1: paidAmount,
        paid_amount_2: 0,
        paid: paidAmount,
        notes: notes,
        total: total
      };
      
      // Call the service through IPC
      let result;
      if (editInvoiceId) {
        result = await window.electronAPI.invoice.update(editInvoiceId, invoiceData);
      } else {
        result = await window.electronAPI.invoice.save(invoiceData);
      }
      
      if (result.success) {
        toast.success(editInvoiceId ? 'تم تعديل الفاتورة بنجاح' : 'تم حفظ الفاتورة بنجاح');
        
        // Deduct loyalty points if used
        if (loyaltyDiscount > 0 && selectedCustomer?.id) {
          const pointsUsed = Math.ceil(loyaltyDiscount);
          try {
            await window.electronAPI.db.run(
              `UPDATE customers SET loyalty_points = MAX(0, loyalty_points - ?) WHERE id = ?`,
              [pointsUsed, selectedCustomer.id]
            );
          } catch {}
        }
        
        // Print if requested
        if (shouldPrint) {
          await handlePrint(result.invoiceId);
        }
        
        // Reset form
        resetInvoice();
        if (editInvoiceId) {
          navigate('/invoice/history');
        }
      } else {
        toast.error(result.error || 'حدث خطأ أثناء حفظ الفاتورة');
      }
    } catch (error) {
      console.error('Error saving invoice:', error);
      toast.error('حدث خطأ أثناء حفظ الفاتورة');
    } finally {
      setSaving(false);
    }
  };
  
  /**
   * Print invoice
   */
  const handlePrint = async (invoiceId) => {
    await showPreview('invoice', { type: 'invoice', invoiceId });
  };
  
  /**
   * Reset invoice
   */
  const resetInvoice = () => {
    resetDraft();
    setEditInvoiceId(null);
    setUseLoyaltyPoints(false);
    setLoyaltyDiscount(0);
    setCustomerLoyaltyPoints(0);
  };
  
  /**
   * Handle reset confirmation
   */
  const handleReset = () => {
    if (invoiceItems.length > 0) {
      Modal.confirm({
        title: t('invoice.resetInvoice'),
        content: t('invoice.resetInvoiceConfirm'),
        okText: t('common.yes'),
        cancelText: t('common.no'),
        onOk: resetInvoice
      });
    } else {
      resetInvoice();
    }
  };
  
  // Columns for items table
  const itemsColumns = [
    {
      title: t('invoice.itemName'),
      dataIndex: 'item_name_ar',
      key: 'name',
      width: '28%',
      render: (text, record) => (
        <Space direction="vertical" size="small" style={{ width: '100%' }}>
          <Space>
            {record.item_type === 'service' && <ScissorOutlined style={{ color: '#FCE999' }} />}
            {record.item_type === 'drink' && <CoffeeOutlined style={{ color: '#CD853F' }} />}
            {record.item_type === 'product' && <ShoppingOutlined style={{ color: '#6B8E23' }} />}
            <span style={{ fontWeight: '500' }}>{text}</span>
          </Space>
          {record.item_type === 'drink' && record.first_time_discount_percent > 0 && selectedCustomer?.total_visits === 0 && (
            <Tag color="orange" style={{ fontSize: '10px', marginTop: 4 }}>
              خصم {record.first_time_discount_percent}% متاح
            </Tag>
          )}
        </Space>
      )
    },
    {
      title: t('employees.selectEmployee'),
      key: 'employee',
      width: '22%',
      render: (_, record) => {
        if (record.item_type !== 'service') return <Text type="secondary" style={{ fontSize: '11px' }}>—</Text>;
        return (
          <Select
            size="small"
            style={{ width: '100%' }}
            placeholder={t('employees.noEmployee')}
            allowClear
            value={record.employee_id || undefined}
            onChange={(val) => updateItemEmployee(record.key, val)}
            options={activeEmployees.map(e => ({ value: e.id, label: e.name }))}
          />
        );
      }
    },
    {
      title: t('common.price'),
      dataIndex: 'unit_price',
      key: 'price',
      align: 'center',
      width: '20%',
      render: (price) => (
        <Text strong style={{ color: '#FAE3BB' }}>
          {price.toFixed(2)}
        </Text>
      )
    },
    {
      title: t('common.quantity'),
      dataIndex: 'quantity',
      key: 'quantity',
      align: 'center',
      width: '25%',
      render: (qty, record) => (
        <Space size="small">
          <Button 
            size="small"
            icon={<MinusOutlined />}
            onClick={() => updateQuantity(record.key, -1)}
            disabled={qty <= 1}
            style={{ minWidth: '28px' }}
          />
          <span style={{ 
            minWidth: '30px', 
            display: 'inline-block', 
            textAlign: 'center',
            fontWeight: 'bold',
            fontSize: '14px'
          }}>
            {qty}
          </span>
          <Button 
            size="small"
            icon={<PlusOutlined />}
            onClick={() => updateQuantity(record.key, 1)}
            style={{ minWidth: '28px' }}
          />
        </Space>
      )
    },
    {
      title: t('common.subtotal'),
      dataIndex: 'subtotal',
      key: 'subtotal',
      align: 'left',
      width: '20%',
      render: (subtotal) => (
        <Text strong style={{ color: '#FCE999', fontSize: '14px' }}>
          {subtotal.toFixed(2)}
        </Text>
      )
    },
    {
      title: '',
      key: 'actions',
      align: 'center',
      fixed: 'right',
      width: 50,
      render: (_, record) => (
        <Button
          type="text"
          danger
          size="small"
          icon={<DeleteOutlined />}
          onClick={() => removeItem(record.key)}
          style={{ padding: '4px 8px' }}
        />
      )
    }
  ];
  
  // Tab items for Ant Design
  const tabItems = [
    {
      key: 'services',
      label: (
        <span>
          <ScissorOutlined />
          {t('invoice.haircuts')}
        </span>
      ),
      children: (
        <>
          {categories.map(category => (
            <div key={category.id} style={{ marginBottom: 24 }}>
              <Title level={5}>{category.name_ar}</Title>
              <Row gutter={[8, 8]}>
                {services
                  .filter(s => s.category_id === category.id)
                  .map(service => (
                    <Col key={service.id} xs={12} sm={8} md={6}>
                      <Button
                        className="touch-btn"
                        block
                        style={{ height: 'auto', minHeight: '60px', padding: '8px', whiteSpace: 'normal' }}
                        onClick={() => addItem(service, 'service')}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
                          <div style={{ wordBreak: 'break-word', lineHeight: '1.2', marginBottom: '4px' }}>{service.name_ar}</div>
                          <Text type="secondary" style={{ fontSize: '12px' }}>
                            {service.price} جنيه
                          </Text>
                        </div>
                      </Button>
                    </Col>
                  ))}
              </Row>
            </div>
          ))}
        </>
      )
    },
    {
      key: 'drinks',
      label: (
        <span>
          <CoffeeOutlined />
          {t('invoice.drinks')}
        </span>
      ),
      children: (
        <Row gutter={[8, 8]}>
          {drinks.map(drink => (
            <Col key={drink.id} xs={12} sm={8} md={6}>
              <Badge.Ribbon 
                text={`خصم ${drink.first_time_discount_percent}%`}
                color="orange"
                style={{ display: drink.first_time_discount_percent > 0 ? 'block' : 'none' }}
              >
                <Button
                  className="touch-btn"
                  block
                  style={{ height: 'auto', minHeight: '60px', padding: '8px', whiteSpace: 'normal' }}
                  onClick={() => addItem(drink, 'drink')}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
                    <div style={{ wordBreak: 'break-word', lineHeight: '1.2', marginBottom: '4px' }}>{drink.name_ar}</div>
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      {drink.price} جنيه
                    </Text>
                  </div>
                </Button>
              </Badge.Ribbon>
            </Col>
          ))}
        </Row>
      )
    },
    {
      key: 'products',
      label: (
        <span>
          <ShoppingOutlined />
          {t('invoice.products')}
        </span>
      ),
      children: (
        <>
          <div style={{ marginBottom: 16 }}>
            <Input 
              placeholder={t('common.search') || "بحث في المنتجات..."}
              prefix={<SearchOutlined />} 
              value={productSearch}
              onChange={e => setProductSearch(e.target.value)}
            />
          </div>
          <Row gutter={[8, 8]}>
            {products
              .filter(p => !productSearch || (p.name_ar && p.name_ar.toLowerCase().includes(productSearch.toLowerCase())) || (p.name_en && p.name_en.toLowerCase().includes(productSearch.toLowerCase())))
              .sort((a, b) => (b.stock || 0) - (a.stock || 0))
              .map((product, index) => (
              <Col key={product.id} xs={12} sm={8} md={6}>
                <Button
                  className="touch-btn"
                  block
                  style={{ height: 'auto', minHeight: '60px', padding: '8px', whiteSpace: 'normal' }}
                  onClick={() => addItem(product, 'product')}
                  disabled={product.stock <= 0}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
                    <div style={{ wordBreak: 'break-word', lineHeight: '1.2', marginBottom: '4px' }}>{product.name_ar}</div>
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      {product.price} جنيه
                    </Text>
                    {product.stock <= 0 && (
                      <div style={{ marginTop: '4px' }}>
                        <Tag color="red" style={{ fontSize: '10px', margin: 0 }}>
                          {t('invoice.insufficientStock')}
                        </Tag>
                      </div>
                    )}
                    {product.stock > 0 && product.stock <= product.min_stock && (
                      <div style={{ marginTop: '4px' }}>
                        <Tag color="orange" style={{ fontSize: '10px', margin: 0 }}>
                          {product.stock}
                        </Tag>
                      </div>
                    )}
                  </div>
                </Button>
              </Col>
            ))}
          </Row>
        </>
      )
    }
  ];
  
  return (
    <div className="page-container">
      <div className="page-header">
        <Title level={2}>
          {editInvoiceId ? `تعديل فاتورة ${location.state?.editInvoice?.invoice_number || ''}` : t('invoice.title')}
        </Title>
        <Space>
          {editInvoiceId && (
            <Button onClick={() => {
              resetInvoice();
              navigate('/invoice/history');
            }}>
              إلغاء التعديل
            </Button>
          )}
          <Button
            icon={<ReloadOutlined />}
            onClick={handleReset}
          >
            {t('invoice.resetInvoice')}
          </Button>
        </Space>
      </div>
      
      <Row gutter={16}>
        {/* Left side - Items selection (60%) */}
        <Col xs={24} lg={14}>
          <Card title={t('invoice.selectItems')} style={{ height: '75vh', overflow: 'auto' }}>
            <Tabs defaultActiveKey="services" items={tabItems} />
          </Card>
        </Col>
        
        {/* Right side - Invoice details (40%) */}
        <Col xs={24} lg={10}>
          <Card style={{ height: '75vh', overflow: 'auto' }}>
            {/* Customer selection */}
            <div style={{ marginBottom: 16 }}>
              <Text strong>{t('invoice.customerInfo')}</Text>
              <AutoComplete
                style={{ width: '100%', marginTop: 8 }}
                options={customers.map(c => ({
                  value: c.id,
                  label: `${c.name} - ${c.phone}`
                }))}
                placeholder={t('invoice.searchCustomer')}
                value={customerSearchText}
                onChange={(value) => setCustomerSearchText(value)}
                onSelect={handleCustomerSelect}
                filterOption={(inputValue, option) =>
                  option.label.toUpperCase().indexOf(inputValue.toUpperCase()) !== -1
                }
                suffixIcon={<SearchOutlined />}
              />
              <Space style={{ marginTop: 8 }}>
                <Button
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={() => setShowNewCustomerModal(true)}
                >
                  {t('invoice.newCustomer')}
                </Button>
                <Button
                  size="small"
                  onClick={() => {
                    setSelectedCustomer(null);
                    setCustomerSearchText('');
                  }}
                >
                  {t('invoice.walkIn')}
                </Button>
              </Space>

              {/* اختيار الحلاق */}
              <div style={{ marginTop: 12 }}>
                <Text strong style={{ display: 'block', marginBottom: 6 }}>
                  <ScissorOutlined style={{ marginLeft: 6, color: '#C3B091' }} />
                  الحلاق
                </Text>
                <Select
                  style={{ width: '100%' }}
                  placeholder="اختر الحلاق..."
                  allowClear
                  value={selectedInvoiceEmployee?.id || undefined}
                  onChange={handleInvoiceEmployeeChange}
                  options={activeEmployees.map(e => ({ value: e.id, label: e.name }))}
                  notFoundContent={
                    <span style={{ fontSize: 12, color: '#999' }}>
                      لا يوجد موظفون نشطون
                    </span>
                  }
                />
                {selectedInvoiceEmployee && (
                  <div style={{
                    marginTop: 6,
                    padding: '4px 10px',
                    background: 'rgba(195,176,145,0.12)',
                    border: '1px solid #C3B091',
                    borderRadius: 6,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                  }}>
                    <ScissorOutlined style={{ color: '#C3B091' }} />
                    <span style={{ color: '#FAE3BB', fontSize: 13 }}>
                      {selectedInvoiceEmployee.name}
                    </span>
                  </div>
                )}
              </div>
            </div>
            
            <Divider />
            
            {/* Items table */}
            <div style={{ marginBottom: 16 }}>
              <Text strong>{t('invoice.items')}</Text>
              {invoiceItems.length === 0 ? (
                <Alert
                  message={t('invoice.noItemsAdded')}
                  description={t('invoice.addItemsFirst')}
                  type="info"
                  showIcon
                  style={{ marginTop: 8 }}
                />
              ) : (
                <Table
                  dataSource={invoiceItems}
                  columns={itemsColumns}
                  pagination={false}
                  size="middle"
                  style={{ marginTop: 8 }}
                  scroll={{ y: 200, x: 'max-content' }}
                  bordered
                  rowClassName={() => 'invoice-row'}
                />
              )}
            </div>
            
            <Divider />
            
            {/* Calculations */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text>{t('common.subtotal')}:</Text>
                <Text strong>{subtotal.toFixed(2)} جنيه</Text>
              </div>
              
              {/* Discount */}
              <div style={{ marginBottom: 8 }}>
                <Radio.Group 
                  value={discountType}
                  onChange={(e) => {
                    setDiscountType(e.target.value);
                    if (!e.target.value) {
                      setDiscountValue(0);
                    }
                  }}
                  size="small"
                >
                  <Radio value={null}>{t('invoice.noDiscount')}</Radio>
                  <Radio value="percentage">{t('invoice.percentage')}</Radio>
                  <Radio value="fixed">{t('invoice.fixed')}</Radio>
                </Radio.Group>
              </div>
              
              {discountType && (
                <div style={{ marginBottom: 8 }}>
                  <InputNumber
                    style={{ width: '100%' }}
                    placeholder={t('invoice.discountValue')}
                    value={discountValue}
                    onChange={(value) => setDiscountValue(value || 0)}
                    min={0}
                    max={discountType === 'percentage' ? 100 : subtotal}
                    addonAfter={discountType === 'percentage' ? '%' : 'جنيه'}
                  />
                </div>
              )}
              
              {discountAmount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text type="danger">{t('common.discount')}:</Text>
                  <Text type="danger">- {discountAmount.toFixed(2)} جنيه</Text>
                </div>
              )}
              
              <Divider style={{ margin: '8px 0' }} />

              {/* Loyalty Points */}
              {selectedCustomer && customerLoyaltyPoints > 0 && (
                <div style={{
                  marginBottom: 10, padding: '8px 12px', borderRadius: 8,
                  background: useLoyaltyPoints ? 'rgba(252,233,153,0.12)' : 'rgba(255,255,255,0.04)',
                  border: useLoyaltyPoints ? '1px solid rgba(252,233,153,0.4)' : '1px solid rgba(255,255,255,0.1)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <GiftOutlined style={{ color: '#FCE999' }} />
                      <Text style={{ fontSize: 13 }}>
                        نقاط الولاء: <strong style={{ color: '#FCE999' }}>{customerLoyaltyPoints}</strong> نقطة
                      </Text>
                    </div>
                    <Tooltip title={`كل 1 نقطة = 1 جنيه خصم (حد أقصى ${Math.min(customerLoyaltyPoints, subtotal).toFixed(2)} ج)`}>
                      <Switch
                        checked={useLoyaltyPoints}
                        size="small"
                        onChange={(checked) => {
                          setUseLoyaltyPoints(checked);
                          if (checked) {
                            const discount = Math.min(customerLoyaltyPoints, subtotal);
                            setLoyaltyDiscount(discount);
                          } else {
                            setLoyaltyDiscount(0);
                          }
                        }}
                      />
                    </Tooltip>
                  </div>
                  {useLoyaltyPoints && loyaltyDiscount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
                      <Text type="success" style={{ fontSize: 12 }}>خصم النقاط:</Text>
                      <Text type="success" style={{ fontSize: 12 }}>- {loyaltyDiscount.toFixed(2)} جنيه</Text>
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                <Title level={4} style={{ margin: 0 }}>{t('common.total')}:</Title>
                <Title level={4} style={{ margin: 0, color: '#FCE999' }}>
                  {total.toFixed(2)} جنيه
                </Title>
              </div>
            </div>
            
            <Divider />
            
            {/* Payment */}
            <div style={{ marginBottom: 16 }}>
              <Text strong>{t('invoice.paymentMethod')}</Text>
              <Radio.Group
                value={paymentMethod}
                onChange={(e) => {
                  setPaymentMethod(e.target.value);
                  if (e.target.value !== 'split') {
                    setPaymentMethod2(null);
                    setPaidAmount(total);
                    setPaidAmount1(total);
                    setPaidAmount2(0);
                  } else {
                    // Reset to zero for partial payment
                    setPaidAmount(0);
                    setPaidAmount1(0);
                  }
                }}
                style={{ width: '100%', marginTop: 8 }}
                buttonStyle="solid"
              >
                <Radio.Button value="cash" style={{ width: '33%', textAlign: 'center' }}>
                  {t('invoice.cash')}
                </Radio.Button>
                <Radio.Button value="vodafone_cash" style={{ width: '33%', textAlign: 'center' }}>
                  فودافون
                </Radio.Button>
                <Radio.Button value="split" style={{ width: '33%', textAlign: 'center' }}>
                  دفع مقسم
                </Radio.Button>
              </Radio.Group>
              
              {paymentMethod === 'split' && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ marginBottom: 8 }}>
                    <Text type="secondary" style={{ fontSize: '12px' }}>💡 المبلغ المتبقي سيُسجل على العميل</Text>
                  </div>
                  <InputNumber
                    style={{ width: '100%' }}
                    placeholder="أدخل المبلغ المدفوع الآن"
                    value={paidAmount}
                    onChange={(value) => {
                      setPaidAmount(value || 0);
                      setPaidAmount1(value || 0);
                    }}
                    min={0}
                    max={total}
                    addonAfter="جنيه"
                  />
                </div>
              )}
              
              {paymentMethod !== 'split' && (
                <div style={{ marginTop: 16 }}>
                  <InputNumber
                    style={{ width: '100%' }}
                    placeholder={t('invoice.amountPaid')}
                    value={paidAmount}
                    onChange={(value) => {
                      setPaidAmount(value || 0);
                      setPaidAmount1(value || 0);
                    }}
                    min={0}
                    addonAfter="جنيه"
                  />
                </div>
              )}
              
              {/* Current Invoice Balance */}
              {balance !== 0 && (
                <div style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  alignItems: 'center',
                  marginTop: 12, 
                  padding: '8px 12px',
                  backgroundColor: balance > 0 ? '#453025' : '#2A3A1F',
                  borderLeft: balance > 0 ? '3px solid #D4A017' : '3px solid #6B8E23',
                  borderRadius: 4
                }}>
                  {balance > 0 ? (
                    <>
                      <Text type="warning">المتبقي:</Text>
                      <Text strong type="warning">{balance.toFixed(2)} جنيه</Text>
                    </>
                  ) : (
                    <>
                      <Text type="success">الباقي:</Text>
                      <Text strong type="success">{Math.abs(balance).toFixed(2)} جنيه</Text>
                    </>
                  )}
                </div>
              )}
              
              {/* Customer Previous Balance */}
              {selectedCustomer && customerPreviousBalance > 0 && (
                <div style={{ 
                  marginTop: 12, 
                  padding: '8px 12px',
                  backgroundColor: '#453025',
                  borderLeft: '3px solid #CD853F',
                  borderRadius: 4
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text style={{ fontSize: '12px' }}>رصيد سابق:</Text>
                    <Text strong style={{ fontSize: '12px' }}>{customerPreviousBalance.toFixed(2)} جنيه</Text>
                  </div>
                  {balance > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 4, borderTop: '1px dashed #CD853F' }}>
                      <Text type="danger" strong style={{ fontSize: '13px' }}>إجمالي المتبقي:</Text>
                      <Text type="danger" strong style={{ fontSize: '13px' }}>
                        {(customerPreviousBalance + balance).toFixed(2)} جنيه
                      </Text>
                    </div>
                  )}
                </div>
              )}
            </div>
            
            <Divider />
            
            {/* Notes */}
            <div style={{ marginBottom: 16 }}>
              <Text>{t('common.notes')}</Text>
              <TextArea
                rows={2}
                placeholder={t('common.notes')}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                style={{ marginTop: 8 }}
              />
            </div>
            
            <Divider />
            
            {/* Action buttons */}
            <Space direction="vertical" style={{ width: '100%' }}>
              <Button
                type="primary"
                size="large"
                block
                icon={<PrinterOutlined />}
                onClick={() => saveInvoice(true)}
                loading={saving}
                disabled={invoiceItems.length === 0}
                style={{ 
                  height: '50px',
                  backgroundColor: '#FCE999',
                  borderColor: '#FCE999',
                  color: '#453025'
                }}
              >
                {editInvoiceId ? 'حفظ التعديلات وطباعة' : t('invoice.saveAndPrint')}
              </Button>
              
              <Button
                size="large"
                block
                icon={<SaveOutlined />}
                onClick={() => saveInvoice(false)}
                loading={saving}
                disabled={invoiceItems.length === 0}
              >
                {editInvoiceId ? 'حفظ التعديلات' : t('invoice.saveOnly')}
              </Button>
              
              <Button
                size="large"
                block
                onClick={handleReset}
              >
                {t('common.cancel')}
              </Button>
            </Space>
          </Card>
        </Col>
      </Row>
      
      {/* New Customer Modal */}
      <Modal
        title={t('invoice.newCustomer')}
        open={showNewCustomerModal}
        onCancel={() => {
          setShowNewCustomerModal(false);
          form.resetFields();
        }}
        footer={null}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleNewCustomer}
        >
          <Form.Item
            name="name"
            label={t('customers.customerName')}
            rules={[{ required: true, message: t('messages.requiredField') }]}
          >
            <Input />
          </Form.Item>
          
          <Form.Item
            name="phone"
            label={t('customers.customerPhone')}
          >
            <Input />
          </Form.Item>
          
          <Form.Item
            name="address"
            label={t('common.address')}
          >
            <Input />
          </Form.Item>
          
          <Form.Item
            name="notes"
            label={t('common.notes')}
          >
            <TextArea rows={2} />
          </Form.Item>
          
          <Form.Item>
            <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
              <Button onClick={() => {
                setShowNewCustomerModal(false);
                form.resetFields();
              }}>
                {t('common.cancel')}
              </Button>
              <Button type="primary" htmlType="submit">
                {t('common.save')}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <PrintPreviewModal
        html={previewHtml}
        onPrint={confirmPrint}
        onClose={closePreview}
        printing={previewPrinting}
      />
    </div>
  );
}

export default InvoiceCreate;
