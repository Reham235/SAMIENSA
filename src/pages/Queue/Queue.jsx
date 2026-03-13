import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useInvoiceDraft } from '../../context/InvoiceDraftContext';
import {
  Button, Modal, Form, Input, AutoComplete, Select, message, Popconfirm,
  Typography, Tag, Space, Tooltip, Spin
} from 'antd';
import { usePasswordConfirm } from '../../hooks/usePasswordConfirm';
import PrintPreviewModal from '../../components/PrintPreviewModal';
import {
  PlusOutlined, CheckCircleOutlined, UserOutlined, ScissorOutlined,
  DeleteOutlined, ReloadOutlined, ClockCircleOutlined, StepForwardOutlined,
  ThunderboltOutlined, EditOutlined, PrinterOutlined
} from '@ant-design/icons';

const { Text, Title } = Typography;

// توليد مصفوفة الكراسي ديناميكياً من عدد معطى
function buildChairs(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    defaultLabel: `كرسي ${i + 1}`,
    type: 'royal',
  }));
}
const MAX_CHAIRS = 20;

// مكوّن الوقت المنقضي (يُحدَّث كل 30 ثانية)
function ElapsedTime({ startedAt }) {
  const [mins, setMins] = useState(0);
  useEffect(() => {
    const calc = () => setMins(Math.round((Date.now() - new Date(startedAt)) / 60000));
    calc();
    const id = setInterval(calc, 30000);
    return () => clearInterval(id);
  }, [startedAt]);
  return <span>{mins} دقيقة</span>;
}

// ════════════════════════════════════════════════════════════════════════════════
const Queue = () => {
  const [loading, setLoading]           = useState(false);
  const [waitingList, setWaitingList]     = useState([]);
  const [postponedList, setPostponedList] = useState([]);
  const [inServiceMap, setInServiceMap] = useState({}); // chairId → customer
  const [stats, setStats]               = useState({});
  const [chairLabels, setChairLabels]   = useState({}); // chairId → custom label
  const [chairBarbers, setChairBarbers] = useState({}); // chairId → employee_id
  const [addVisible, setAddVisible]     = useState(false);
  const [pickVisible, setPickVisible]   = useState(false);
  const [targetChair, setTargetChair]   = useState(null);
  const [ticketHtml, setTicketHtml]     = useState(null);  // معاينة تذكرة الطابور
  const [ticketData, setTicketData]     = useState(null);  // بيانات التذكرة لإعادة الطباعة
  const [ticketPrinting, setTicketPrinting] = useState(false);
  const [chairs, setChairs]             = useState(buildChairs(6)); // ديناميكي
  const [renameChair, setRenameChair]   = useState(null); // chair being renamed
  const [renameValue, setRenameValue]   = useState('');
  const [editItem, setEditItem]         = useState(null);  // عنصر طابور قيد التعديل
  const [customers, setCustomers]       = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState(null); // لو اختار عميل موجود
  const [employees, setEmployees]       = useState([]);
  const [form]                          = Form.useForm();
  const [editForm]                      = Form.useForm();
  const [chairBarberForm]               = Form.useForm();
  const [assignBarberChair, setAssignBarberChair] = useState(null); // chairId قيد تعيين حلاق
  const [addBarberQueryEmpId, setAddBarberQueryEmpId] = useState(null); // لعرض 'قبله' في نافذة الإضافة
  const [minServiceMins, setMinServiceMins]         = useState(45); // وقت الخدمة المتوقع
  const { confirmWithPassword, PasswordModal } = usePasswordConfirm();
  const navigate = useNavigate();
  const { resetDraft, setDraft } = useInvoiceDraft();

  // دالة مساعدة: الحصول على اسم الكرسي (المخصص أو الافتراضي)
  const getChairLabel = (chair) => chairLabels[chair.id] || `كرسي ${chair.id}`;

  // دالة مساعدة: اسم الحلاق المرتبط بكرسي معيّن
  const getChairBarberName = (chairId) => {
    const empId = chairBarbers[chairId];
    if (!empId) return null;
    const emp = employees.find(e => e.id === empId);
    return emp ? emp.name : null;
  };

  // الحد الأدنى لمدة الخدمة بالدقائق لكل حلاق (يُحمّل من الإعدادات)
  const MIN_SERVICE_MINS = minServiceMins;

  // دالة مساعدة: حساب عدد من هم أمام شخص لحلاق محدد
  // (الشخص الحالي قيد الخدمة + المنتظرون قبله بنفس الحلاق)
  const getAheadCountForEmployee = (employeeId, beforeQueueNumber = Infinity) => {
    if (!employeeId) return null;
    const inService = Object.values(inServiceMap).filter(c => c.employee_id === employeeId).length;
    const waiting   = waitingList.filter(c => c.employee_id === employeeId && c.queue_number < beforeQueueNumber).length;
    return inService + waiting;
  };

  // دالة مساعدة: حساب وقت الانتظار المتوقع (يراعي الوقت المنقضي للعميل الحالي)
  // - الوقت المتبقي للعميل قيد الخدمة = max(45 - منقضي, 0)
  // - كل شخص إضافي في الانتظار = 45 دقيقة
  const getEstimatedWaitMins = (employeeId, beforeQueueNumber = Infinity) => {
    if (!employeeId) {
      const ahead = waitingList.filter(c => c.queue_number < beforeQueueNumber).length;
      return ahead * MIN_SERVICE_MINS;
    }
    const inServiceCust = Object.values(inServiceMap).find(c => c.employee_id === employeeId);
    let remainingForCurrent = 0;
    if (inServiceCust) {
      const elapsedMins = inServiceCust.started_at
        ? Math.round((Date.now() - new Date(inServiceCust.started_at)) / 60000)
        : 0;
      remainingForCurrent = Math.max(MIN_SERVICE_MINS - elapsedMins, 0);
    }
    const additionalWaiting = waitingList.filter(
      c => c.employee_id === employeeId && c.queue_number < beforeQueueNumber
    ).length;
    return remainingForCurrent + additionalWaiting * MIN_SERVICE_MINS;
  };

  // تحميل البيانات
  const loadData = useCallback(async () => {
    try {
      const [queueData, inServiceData, statsData, customersData, employeesData, labelsData, postponedData, chairCountData, chairBarbersData, allSettings] =
        await Promise.all([
          window.electronAPI.invoke('queue:getList', 'waiting'),
          window.electronAPI.invoke('queue:getInService'),
          window.electronAPI.invoke('queue:getStats'),
          window.electronAPI.invoke('customers:getAll'),
          window.electronAPI.invoke('employees:getAll', true),
          window.electronAPI.invoke('queue:getChairLabels'),
          window.electronAPI.invoke('queue:getPostponed'),
          window.electronAPI.invoke('queue:getChairCount'),
          window.electronAPI.invoke('queue:getChairBarbers'),
          window.electronAPI.settings.getAll(),
        ]);

      setWaitingList(queueData || []);
      setPostponedList(postponedData || []);
      if (chairCountData > 0) setChairs(buildChairs(chairCountData));

      const map = {};
      (inServiceData || []).forEach(c => { if (c.chair_id) map[c.chair_id] = c; });
      setInServiceMap(map);

      setStats(statsData || {});
      setChairLabels(labelsData || {});
      setChairBarbers(chairBarbersData || {});
      setCustomers(customersData || []);
      setEmployees(Array.isArray(employeesData) ? employeesData : (employeesData?.data || []));

      // تحميل إعداد وقت الخدمة المتوقع
      if (allSettings?.success && allSettings.data?.queue_min_service_mins) {
        const mins = parseInt(allSettings.data.queue_min_service_mins);
        if (!isNaN(mins) && mins > 0) setMinServiceMins(mins);
      }
    } catch (err) {
      console.error('loadData error', err);
    }
  }, []);

  useEffect(() => {
    loadData();
    const id = setInterval(loadData, 15000);
    return () => clearInterval(id);
  }, [loadData]);

  // فتح نافذة تعديل عميل
  const handleOpenEdit = (item) => {
    setEditItem(item);
    editForm.setFieldsValue({
      employee_id: item.employee_id || undefined,
      notes:       item.notes      || '',
    });
  };

  // حفظ التعديلات
  const handleSaveEdit = async (values) => {
    if (!editItem) return;
    try {
      setLoading(true);
      let employee_id   = values.employee_id || null;
      let employee_name = null;
      if (values.employee_id) {
        const e = employees.find(x => x.id === values.employee_id);
        if (e) { employee_id = e.id; employee_name = e.name; }
      }
      await window.electronAPI.invoke('queue:update', editItem.id, {
        employee_id, employee_name,
        notes: values.notes || null
      });
      message.success('تم التعديل بنجاح');
      setEditItem(null);
      editForm.resetFields();
      loadData();
    } catch (err) {
      message.error('فشل حفظ التعديل');
    } finally { setLoading(false); }
  };

  // حفظ اسم مخصص للكرسي
  const handleSaveChairLabel = async () => {
    if (!renameChair) return;
    try {
      await window.electronAPI.invoke('queue:setChairLabel', renameChair, renameValue.trim());
      setChairLabels(prev => ({ ...prev, [renameChair]: renameValue.trim() }));
      message.success('تم حفظ اسم الكرسي');
      setRenameChair(null);
      setRenameValue('');
    } catch (err) {
      message.error('فشل حفظ الاسم');
    }
  };

  // استدعاء التالي لكرسي محدد (مع تفضيل حلاق الكرسي إن وُجد)
  const handleCallNext = async (chairId) => {
    if (waitingList.length === 0) { message.warning('لا يوجد عملاء في الانتظار'); return; }
    if (!chairBarbers[chairId]) {
      message.error('لا يمكن إجلاس عميل على هذا الكرسي – يجب تعيين حلاق له أولاً');
      return;
    }
    try {
      setLoading(true);
      const preferredBarber = chairBarbers[chairId] || null;
      const result = await window.electronAPI.invoke('queue:callNext', chairId, preferredBarber);
      if (result) {
        const chairLabel = chairLabels[chairId] || `كرسي ${chairId}`;
        message.success(`رقم ${result.queue_number} – ${result.customer_name} ← ${chairLabel}`);
        loadData();
      }
    } catch (err) {
      message.error(err.message || 'فشل تعيين العميل');
    } finally { setLoading(false); }
  };

  // تعيين / تغيير الحلاق المرتبط بكرسي
  const handleAssignChairBarber = async (values) => {
    if (!assignBarberChair) return;
    try {
      const employeeId = values.employee_id || null;
      // منع تسجيل نفس الحلاق على أكثر من كرسي
      if (employeeId) {
        const conflict = Object.entries(chairBarbers).find(
          ([cId, eId]) => eId === employeeId && parseInt(cId) !== assignBarberChair
        );
        if (conflict) {
          const conflictLabel = chairLabels[conflict[0]] || `كرسي ${conflict[0]}`;
          const emp = employees.find(e => e.id === employeeId);
          message.error(`${emp?.name || 'هذا الحلاق'} مُعيَّن بالفعل على ${conflictLabel} – لا يمكن تعيينه على كرسيين في نفس الوقت`);
          return;
        }
      }
      await window.electronAPI.invoke('queue:setChairBarber', assignBarberChair, employeeId);
      setChairBarbers(prev => {
        const next = { ...prev };
        if (employeeId) next[assignBarberChair] = employeeId;
        else delete next[assignBarberChair];
        return next;
      });
      message.success(`تم تعيين الحلاق للكرسي ${assignBarberChair}`);
    } catch (err) {
      message.error('فشل حفظ الحلاق');
    } finally {
      setAssignBarberChair(null);
      chairBarberForm.resetFields();
    }
  };

  // تعيين عميل محدد من قائمة الانتظار لكرسي
  const handleAssignPick = async (queueId) => {
    if (!chairBarbers[targetChair]) {
      message.error('لا يمكن إجلاس عميل على هذا الكرسي – يجب تعيين حلاق له أولاً');
      setPickVisible(false);
      return;
    }
    try {
      setLoading(true);
      const result = await window.electronAPI.invoke('queue:assignToChair', queueId, targetChair);
      if (result) {
        message.success('تم التعيين بنجاح');
        setPickVisible(false);
        loadData();
      }
    } catch (err) {
      message.error(err.message || 'فشل التعيين');
    } finally { setLoading(false); }
  };

  // إنهاء الخدمة والانتقال لإنشاء فاتورة
  const handleComplete = async (customer) => {
    try {
      setLoading(true);
      await window.electronAPI.invoke('queue:complete', customer.id);

      // تجهيز مسودة الفاتورة ببيانات العميل والحلاق
      resetDraft();
      const draftData = {
        customerSearchText: customer.customer_name || '',
      };
      if (customer.customer_id) {
        draftData.selectedCustomer = {
          id: customer.customer_id,
          name: customer.customer_name,
          phone: customer.customer_phone || ''
        };
      }
      if (customer.employee_id) {
        draftData.selectedInvoiceEmployee = {
          id: customer.employee_id,
          name: customer.employee_name
        };
      }
      setDraft(draftData);

      message.success('✓ تم إنهاء الخدمة، جارٍ فتح الفاتورة...');
      navigate('/invoice');
    } catch (err) {
      message.error('فشل إنهاء الخدمة');
    } finally { setLoading(false); }
  };

  // تأجيل عميل (نقله لآخر الطابور)
  const handleSkip = async (queueId) => {
    try {
      setLoading(true);
      await window.electronAPI.invoke('queue:skip', queueId);
      message.info('تم نقل العميل لآخر الطابور');
      loadData();
    } catch (err) {
      message.error('فشل التأجيل');
    } finally { setLoading(false); }
  };

  // تأجيل غياب (وضع العميل في قائمة المؤجلين)
  const handlePostpone = async (queueId) => {
    try {
      setLoading(true);
      await window.electronAPI.invoke('queue:postpone', queueId);
      message.warning('⏸ العميل في قائمة المؤجلين – يمكن استدعاؤه لاحقاً');
      loadData();
    } catch (err) {
      message.error('فشل التأجيل');
    } finally { setLoading(false); }
  };

  // استعادة مؤجل وإعادته لآخر الطابور
  const handleRestore = async (queueId, customerName) => {
    try {
      setLoading(true);
      const result = await window.electronAPI.invoke('queue:restore', queueId);
      if (result) message.success(`✓ تمت عودة ${customerName} – رقم دوره الجديد: ${result.queue_number}`);
      loadData();
    } catch (err) {
      message.error('فشلت الاستعادة');
    } finally { setLoading(false); }
  };

  // حذف من الطابور
  const handleRemove = (queueId) => {
    confirmWithPassword(async () => {
      try {
        setLoading(true);
        await window.electronAPI.invoke('queue:remove', queueId);
        message.success('تم الحذف');
        loadData();
      } catch (err) {
        message.error('فشل الحذف');
      } finally { setLoading(false); }
    });
  };

  // إضافة لطابور الانتظار
  const handleAddToQueue = async (values) => {
    try {
      setLoading(true);
      const data = {
        customer_name: values.customer_name?.trim() || '',
        notes: values.notes || ''
      };
      // لو اختار عميل موجود مسبقاً نمرر معرفه
      if (selectedCustomerId) data.customer_id = selectedCustomerId;
      // الحلاق المختار
      if (values.employee_id) {
        const e = employees.find(x => x.id === values.employee_id);
        if (e) { data.employee_id = e.id; data.employee_name = e.name; }
      }
      const result = await window.electronAPI.invoke('queue:add', data);
      if (result) {
        message.success(`✓ تمت الإضافة – رقم الدور: ${result.queue_number}`);
        setAddVisible(false);
        setSelectedCustomerId(null);
        setAddBarberQueryEmpId(null);
        form.resetFields();
        loadData();
        // عرض معاينة التذكرة
        try {
          const waitingAhead = result.employee_id
            ? getAheadCountForEmployee(result.employee_id, result.queue_number)
            : waitingList.filter(c => c.queue_number < result.queue_number).length;
          let directChair = null;
          if (waitingAhead === 0) {
            const freeChair = chairs.find(c => !inServiceMap[c.id]);
            if (freeChair) directChair = getChairLabel(freeChair);
          }
          const estimatedWaitMins = result.employee_id
            ? getEstimatedWaitMins(result.employee_id, result.queue_number)
            : waitingList.filter(c => c.queue_number < result.queue_number).length * MIN_SERVICE_MINS;
          const expectedChairDate = new Date(Date.now() + estimatedWaitMins * 60000);
          const expected_chair_time = expectedChairDate.toLocaleTimeString('ar-EG', { hour12: true, hour: '2-digit', minute: '2-digit' });
          const ticketPayload = {
            ...result,
            waiting_ahead: waitingAhead,
            estimated_wait_time: estimatedWaitMins,
            expected_chair_time,
            direct_chair: directChair,
          };
          const htmlResult = await window.electronAPI.printer.getQueueTicketHtml(ticketPayload);
          if (htmlResult?.success && htmlResult.html) {
            setTicketData(ticketPayload);
            setTicketHtml(htmlResult.html);
          }
        } catch { /* تجاهل أخطاء المعاينة */ }
      }
    } catch (err) {
      message.error(err.message || 'فشل الإضافة');
    } finally { setLoading(false); }
  };

  const inServiceCount = Object.keys(inServiceMap).length;
  const freeChairs     = chairs.length - inServiceCount;

  // إضافة كرسي جديد — يتطلب كلمة سر المدير ثم تعيين حلاق
  const handleAddChair = () => {
    const newCount = chairs.length + 1;
    if (newCount > MAX_CHAIRS) { message.warning(`الحد الأقصى ${MAX_CHAIRS} كراسي`); return; }
    confirmWithPassword(async () => {
      await window.electronAPI.invoke('queue:setChairCount', newCount);
      setChairs(buildChairs(newCount));
      message.success(`تمت إضافة كرسي ${newCount}`);
      // افتح نافذة تعيين الحلاق للكرسي الجديد
      setAssignBarberChair(newCount);
      chairBarberForm.resetFields();
    });
  };

  // حذف آخر كرسي — يتطلب كلمة سر المدير
  const handleRemoveLastChair = () => {
    const lastId = chairs.length;
    if (chairs.length <= 1) { message.warning('يجب أن يبقى كرسي واحد على الأقل'); return; }
    if (inServiceMap[lastId]) { message.error(`الكرسي ${lastId} مشغول حالياً، أنهِ الخدمة أولاً`); return; }
    confirmWithPassword(async () => {
      const newCount = chairs.length - 1;
      await window.electronAPI.invoke('queue:setChairCount', newCount);
      setChairs(buildChairs(newCount));
      message.info(`تم حذف الكرسي ${lastId}`);
    });
  };

  // إعادة طباعة التذكرة
  const handleReprintTicket = async (item, index) => {
    try {
      setLoading(true);
      const waitingAhead = item.employee_id
        ? getAheadCountForEmployee(item.employee_id, item.queue_number)
        : waitingList.filter(c => c.queue_number < item.queue_number).length;
      let directChair = null;
      if (waitingAhead === 0) {
        const freeChair = chairs.find(c => !inServiceMap[c.id]);
        if (freeChair) directChair = getChairLabel(freeChair);
      }
      const estimatedWaitMinsR = item.employee_id
        ? getEstimatedWaitMins(item.employee_id, item.queue_number)
        : waitingList.filter(c => c.queue_number < item.queue_number).length * MIN_SERVICE_MINS;
      const expectedChairDateR = new Date(Date.now() + estimatedWaitMinsR * 60000);
      const expected_chair_time_r = expectedChairDateR.toLocaleTimeString('ar-EG', { hour12: true, hour: '2-digit', minute: '2-digit' });
      const ticketPayload = {
        ...item,
        waiting_ahead: waitingAhead,
        estimated_wait_time: estimatedWaitMinsR,
        expected_chair_time: expected_chair_time_r,
        direct_chair: directChair,
      };
      const htmlResult = await window.electronAPI.printer.getQueueTicketHtml(ticketPayload);
      if (htmlResult?.success && htmlResult.html) {
        setTicketData(ticketPayload);
        setTicketHtml(htmlResult.html);
      } else {
        message.warning('تعذر إنشاء معاينة التذكرة');
      }
    } catch (err) {
      console.error(err);
      message.error('خطأ أثناء تجهيز التذكرة');
    } finally {
      setLoading(false);
    }
  };

  // ── شريط الإحصائيات ────────────────────────────────────────────────────────
  const statsBar = (
    <div style={{
      display: 'flex', gap: 12, flexWrap: 'wrap',
      background: '#2a1f14', borderRadius: 10, padding: '10px 16px',
      marginBottom: 20
    }}>
      {[
        { label: 'في الانتظار',  value: waitingList.length,       color: '#f59e0b' },
        { label: 'قيد الخدمة',  value: inServiceCount,            color: '#22c55e' },
        { label: 'كراسي فارغة', value: freeChairs,                color: '#60a5fa' },
        { label: 'أُنجز اليوم', value: stats.completedCount || 0, color: '#a78bfa' },
      ].map(s => (
        <div key={s.label} style={{ textAlign: 'center', flex: 1, minWidth: 90 }}>
          <div style={{ fontSize: 26, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</div>
          <div style={{ fontSize: 12, color: '#bbb', marginTop: 2 }}>{s.label}</div>
        </div>
      ))}
    </div>
  );

  // ── بطاقة كرسي واحد ──────────────────────────────────────────────────────────
  const renderChair = (chair) => {
    const customer  = inServiceMap[chair.id];
    const isOccupied  = !!customer;
    const isChildren  = chair.type === 'children';

    if (isOccupied) {
      return (
        <div key={chair.id} style={{
          background: 'linear-gradient(135deg, #78350f 0%, #92400e 100%)',
          border: '2px solid #d97706',
          borderRadius: 14, padding: '14px 16px',
          display: 'flex', flexDirection: 'column', gap: 8,
          boxShadow: '0 4px 20px rgba(217,119,6,0.25)'
        }}>
          {/* رأس البطاقة */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#fcd34d' }}>
                {isChildren ? '🧒' : '👑'} {getChairLabel(chair)}
              </span>
              <Tooltip title="تغيير اسم الكرسي">
                <Button type="text" size="small" icon={<EditOutlined />}
                  style={{ color: '#fbbf24', padding: '0 4px', height: 20 }}
                  onClick={() => { setRenameChair(chair.id); setRenameValue(getChairLabel(chair)); }}
                />
              </Tooltip>
            </div>
            <Tag style={{ background: '#d97706', border: 'none', color: '#fff', margin: 0, fontSize: 11 }}>
              قيد الخدمة
            </Tag>
          </div>

          {/* الحلاق المرتبط بالكرسي */}
          {(() => {
            const lbn = getChairBarberName(chair.id);
            const wCount = chairBarbers[chair.id]
              ? waitingList.filter(c => c.employee_id === chairBarbers[chair.id]).length
              : 0;
            return (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                background: 'rgba(0,0,0,0.2)', borderRadius: 6, padding: '4px 8px' }}>
                <span style={{ fontSize: 12, color: '#fed7aa' }}>
                  ✂️ حلاق الكرسي: <strong style={{ color: lbn ? '#fcd34d' : '#a8a29e' }}>{lbn || 'غير محدد'}</strong>
                  {lbn && wCount > 0 && <span style={{ color: '#fbbf24', marginRight: 6 }}>  ⏳ {wCount} ينتظر</span>}
                </span>
                <Tooltip title="تغيير حلاق الكرسي">
                  <Button type="text" size="small" icon={<EditOutlined />}
                    style={{ color: '#fb923c', padding: '0 4px', height: 18, fontSize: 11 }}
                    onClick={() => { setAssignBarberChair(chair.id); chairBarberForm.setFieldsValue({ employee_id: chairBarbers[chair.id] || undefined }); }}
                  />
                </Tooltip>
              </div>
            );
          })()}

          {/* اسم العميل */}
          <div style={{ fontSize: 20, fontWeight: 800, color: '#fef3c7', lineHeight: 1.2 }}>
            <UserOutlined style={{ marginLeft: 6, fontSize: 16 }} />
            {customer.customer_name}
          </div>

          {/* الخدمة */}
          <div style={{ fontSize: 13, color: '#fde68a' }}>
            <ScissorOutlined style={{ marginLeft: 4 }} />
            {customer.service_name || '—'}
          </div>

          {/* الحلاق */}
          {customer.employee_name && (
            <div style={{ fontSize: 12, color: '#fbbf24' }}>
              ✂ الحلاق: {customer.employee_name}
            </div>
          )}

          {/* وقت الجلوس */}
          <div style={{ fontSize: 12, color: '#fde68a', display: 'flex', alignItems: 'center', gap: 4 }}>
            <ClockCircleOutlined />
            بدأ منذ: {customer.started_at && <ElapsedTime startedAt={customer.started_at} />}
          </div>

          {/* زر الإنهاء */}
          <Button
            type="primary"
            icon={<CheckCircleOutlined />}
            onClick={() => handleComplete(customer)}
            loading={loading}
            style={{
              marginTop: 4, height: 40, fontSize: 15, fontWeight: 700,
              background: '#16a34a', borderColor: '#16a34a',
            }}
            block
          >
            ✓ إنهاء الخدمة
          </Button>
        </div>
      );
    }

    // كرسي فارغ
    return (
      <div key={chair.id} style={{
        background: '#1a2a1a',
        border: '2px dashed #4ade80',
        borderRadius: 14, padding: '14px 16px',
        display: 'flex', flexDirection: 'column', gap: 10,
        alignItems: 'center', justifyContent: 'center',
        minHeight: 160,
        opacity: waitingList.length === 0 ? 0.5 : 1
      }}>
        <div style={{ fontSize: 36 }}>{isChildren ? '🧒' : '👑'}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#86efac' }}>{getChairLabel(chair)}</div>
          <Tooltip title="تغيير اسم الكرسي">
            <Button type="text" size="small" icon={<EditOutlined />}
              style={{ color: '#4ade80', padding: '0 4px', height: 20 }}
              onClick={() => { setRenameChair(chair.id); setRenameValue(getChairLabel(chair)); }}
            />
          </Tooltip>
        </div>

        {/* الحلاق المرتبط بالكرسي الفارغ */}
        {(() => {
          const lbn = getChairBarberName(chair.id);
          const wCount = chairBarbers[chair.id]
            ? waitingList.filter(c => c.employee_id === chairBarbers[chair.id]).length
            : 0;
          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ fontSize: 12, color: lbn ? '#86efac' : '#6b7280' }}>
                ✂️ {lbn || 'بدون حلاق مخصص'}
                {lbn && wCount > 0 && <span style={{ color: '#fbbf24', marginRight: 4 }}>  ⏳ {wCount} ينتظر</span>}
              </span>
              <Tooltip title="تغيير حلاق الكرسي">
                <Button type="text" size="small" icon={<EditOutlined />}
                  style={{ color: '#4ade80', padding: '0 2px', height: 18, fontSize: 11 }}
                  onClick={() => { setAssignBarberChair(chair.id); chairBarberForm.setFieldsValue({ employee_id: chairBarbers[chair.id] || undefined }); }}
                />
              </Tooltip>
            </div>
          );
        })()}

        <Tag color="green" style={{ fontSize: 11 }}>فارغ</Tag>

        <Button
          type="primary"
          icon={<ThunderboltOutlined />}
          onClick={() => handleCallNext(chair.id)}
          disabled={waitingList.length === 0}
          loading={loading}
          style={{ background: '#15803d', borderColor: '#15803d', width: '100%', height: 36, fontWeight: 700 }}
        >
          ← التالي
        </Button>

        <Button
          size="small"
          onClick={() => { setTargetChair(chair.id); setPickVisible(true); }}
          disabled={waitingList.length === 0}
          style={{ width: '100%', background: '#1e3a4a', color: '#7dd3fc', border: '1px solid #38bdf8' }}
        >
          اختر من الطابور
        </Button>
      </div>
    );
  };

  // ── بطاقة عميل في الانتظار ───────────────────────────────────────────────────
  const renderWaitingCard = (item, index) => (
    <div key={item.id} style={{
      background: '#1c1410',
      border: '1px solid #78350f',
      borderRadius: 10, padding: '10px 14px',
      display: 'flex', alignItems: 'center', gap: 10,
    }}>
      {/* رقم الطابور */}
      <div style={{
        minWidth: 44, height: 44,
        borderRadius: '50%',
        background: index === 0 ? '#d97706' : '#44403c',
        color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontWeight: 800, fontSize: 18, flexShrink: 0
      }}>
        {item.queue_number}
      </div>

      {/* معلومات العميل */}
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <div style={{ fontWeight: 700, fontSize: 15, color: '#fef3c7', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {item.customer_name}
        </div>
        <div style={{ fontSize: 12, color: '#a8a29e', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {item.service_name  && <span><ScissorOutlined /> {item.service_name}</span>}
          {item.employee_name && <span>✂ {item.employee_name}</span>}
          {item.employee_id && (() => {
            const ahead = getAheadCountForEmployee(item.employee_id, item.queue_number);
            const waitMins = getEstimatedWaitMins(item.employee_id, item.queue_number);
            return ahead > 0
              ? <span style={{ color: '#fbbf24' }}>⏳ {ahead} قبله – انتظار ~{waitMins} د</span>
              : <span style={{ color: '#4ade80' }}>✓ التالي عند هذا الحلاق</span>;
          })()}
        </div>
      </div>

      {/* الإجراءات */}
      <Space size={4}>
        <Tooltip title="طباعة التذكرة">
          <Button
            type="text" size="small" icon={<PrinterOutlined />}
            style={{ color: '#10b981', fontSize: '13px' }}
            onClick={() => handleReprintTicket(item, index)}
          >
            تذكرة
          </Button>
        </Tooltip>
        <Tooltip title="تعديل الخدمة أو الحلاق">
          <Button
            type="text" size="small" icon={<EditOutlined />}
            style={{ color: '#60a5fa' }}
            onClick={() => handleOpenEdit(item)}
          />
        </Tooltip>
        <Tooltip title="إرجاع لآخر الطابور">
          <Button
            type="text" size="small" icon={<StepForwardOutlined />}
            style={{ color: '#fbbf24' }}
            onClick={() => handleSkip(item.id)}
          />
        </Tooltip>
        <Tooltip title="غائب – حفظ في المؤجلين">
          <Button
            type="text" size="small"
            style={{ color: '#c084fc', fontSize: 13, fontWeight: 700, padding: '0 4px' }}
            onClick={() => handlePostpone(item.id)}
          >⏸</Button>
        </Tooltip>
        <Tooltip title="حذف من الطابور">
          <Popconfirm title="حذف العميل من الطابور؟" onConfirm={() => handleRemove(item.id)} okText="نعم" cancelText="لا">
            <Button type="text" size="small" icon={<DeleteOutlined />} style={{ color: '#f87171' }} />
          </Popconfirm>
        </Tooltip>
      </Space>
    </div>
  );

  // ════════════════════════════════════════════════════════════════════════════
  return (
    <div style={{ padding: '20px 24px', direction: 'rtl' }}>

      {/* رأس الصفحة */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0, color: '#fde68a' }}>
          💈 نظام الطابور
        </Title>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={loadData} loading={loading}>تحديث</Button>
          <Tooltip title="حذف آخر كرسي (إذا كان فارغاً)">
            <Button
              danger
              onClick={handleRemoveLastChair}
              disabled={chairs.length <= 1}
              style={{ fontWeight: 700, padding: '0 10px' }}
            >🪑−</Button>
          </Tooltip>
          <Tooltip title={`إضافة كرسي جديد (الحالي: ${chairs.length})`}>
            <Button
              onClick={handleAddChair}
              disabled={chairs.length >= MAX_CHAIRS}
              style={{ background: '#1e3a4a', color: '#7dd3fc', border: '1px solid #38bdf8', fontWeight: 700, padding: '0 10px' }}
            >🪑+</Button>
          </Tooltip>
          <Button
            type="primary" icon={<PlusOutlined />}
            onClick={() => setAddVisible(true)}
            style={{ background: '#d97706', borderColor: '#d97706', fontWeight: 700 }}
          >
            + إضافة عميل
          </Button>
        </Space>
      </div>

      {/* إحصائيات */}
      {statsBar}

      {/* لوحة الكراسي */}
      <div style={{ marginBottom: 24 }}>
        <Text style={{ color: '#a78bfa', fontSize: 13, fontWeight: 700 }}>
          ▌ لوحة الكراسي
        </Text>
        <Spin spinning={loading && inServiceCount === 0 && waitingList.length === 0}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: chairs.length <= 2 ? 'repeat(2, 1fr)' : chairs.length <= 4 ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)',
            gap: 14, marginTop: 10
          }}>
            {chairs.map(renderChair)}
          </div>
        </Spin>
      </div>

      {/* ──── قائمة المؤجلين ──── */}
      {postponedList.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <Text style={{ color: '#c084fc', fontSize: 13, fontWeight: 700 }}>
            ▌ مؤجلون – غائبون مؤقتاً ({postponedList.length})
          </Text>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
            {postponedList.map(item => (
              <div key={item.id} style={{
                background: '#1e1230',
                border: '1px solid #7c3aed',
                borderRadius: 10, padding: '10px 14px',
                display: 'flex', alignItems: 'center', gap: 10,
              }}>
                <div style={{
                  minWidth: 44, height: 44, borderRadius: '50%',
                  background: '#6d28d9', color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 800, fontSize: 18, flexShrink: 0
                }}>⏸</div>
                <div style={{ flex: 1, overflow: 'hidden' }}>
                  <div style={{ fontWeight: 700, fontSize: 15, color: '#e9d5ff' }}>{item.customer_name}</div>
                  <div style={{ fontSize: 12, color: '#a78bfa' }}>
                    {item.service_name && <span><ScissorOutlined /> {item.service_name}  </span>}
                    {item.employee_name && <span>✂ {item.employee_name}</span>}
                  </div>
                </div>
                <Space size={4}>
                  <Tooltip title="أُحضر! – استدعاء وإعادة للطابور">
                    <Button
                      type="primary" size="small"
                      style={{ background: '#7c3aed', borderColor: '#7c3aed', fontWeight: 700 }}
                      onClick={() => handleRestore(item.id, item.customer_name)}
                      loading={loading}
                    >
                      ↩ عاد
                    </Button>
                  </Tooltip>
                  <Tooltip title="حذف نهائي">
                    <Popconfirm title="حذف العميل نهائياً من الطابور؟" onConfirm={() => handleRemove(item.id)} okText="نعم" cancelText="لا">
                      <Button type="text" size="small" icon={<DeleteOutlined />} style={{ color: '#f87171' }} />
                    </Popconfirm>
                  </Tooltip>
                </Space>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* قائمة الانتظار */}
      <div>
        <Text style={{ color: '#f59e0b', fontSize: 13, fontWeight: 700 }}>
          ▌ في الانتظار ({waitingList.length})
        </Text>

        {waitingList.length === 0 ? (
          <div style={{
            textAlign: 'center', padding: '32px 0', marginTop: 10,
            color: '#78716c', fontSize: 15,
            background: '#1c1410', borderRadius: 10, border: '1px dashed #44403c'
          }}>
            🎉 لا يوجد عملاء في الانتظار
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
            {waitingList.map((item, i) => renderWaitingCard(item, i))}
          </div>
        )}
      </div>

      {/* ════ نافذة: إضافة عميل ════ */}
      <Modal
        title={<span style={{ fontSize: 16, fontWeight: 700 }}><PlusOutlined /> إضافة عميل للطابور</span>}
        open={addVisible}
        onCancel={() => { setAddVisible(false); setSelectedCustomerId(null); setAddBarberQueryEmpId(null); form.resetFields(); }}
        onOk={() => form.submit()}
        okText="إضافة للطابور"
        cancelText="إلغاء"
        confirmLoading={loading}
        width={440}
      >
        <Form form={form} layout="vertical" onFinish={handleAddToQueue} dir="rtl">
          <Form.Item
            label="اسم العميل (اختياري – اكتب أو اختر من القائمة)"
            name="customer_name"
          >
            <AutoComplete
              options={customers.map(c => ({
                value: c.name,
                label: (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span>{c.name}</span>
                    {c.phone && <span style={{ color: '#a8a29e', fontSize: 12 }}>{c.phone}</span>}
                  </div>
                ),
                customerId: c.id,
              }))}
              filterOption={(inputValue, option) =>
                option.value.toLowerCase().includes(inputValue.toLowerCase())
              }
              onSelect={(value, option) => {
                setSelectedCustomerId(option.customerId);
                form.setFieldsValue({ customer_name: value });
              }}
              onChange={() => setSelectedCustomerId(null)}
              placeholder="ابحث باسم عميل مسجل أو اكتب اسماً جديداً"
              allowClear
              autoFocus
              style={{ width: '100%' }}
            />
          </Form.Item>

          <Form.Item label="الحلاق (اختياري)" name="employee_id">
            <Select
              showSearch allowClear placeholder="اختر الحلاق..."
              filterOption={(input, option) =>
                (option.children || '').toString().toLowerCase().includes(input.toLowerCase())
              }
              onChange={(val) => setAddBarberQueryEmpId(val || null)}
            >
              {employees.map(e => (
                <Select.Option key={e.id} value={e.id}>{e.name}</Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item label="ملاحظات (اختياري)" name="notes">
            <Input.TextArea rows={2} placeholder="أي طلب خاص..." />
          </Form.Item>
        </Form>

        {/* عرض عدد المنتظرين وتقدير الانتظار */}
        {(() => {
          if (addBarberQueryEmpId) {
            // عرض معلومات خاصة بالحلاق المختار
            const inSvc = Object.values(inServiceMap).filter(c => c.employee_id === addBarberQueryEmpId).length;
            const waiting = waitingList.filter(c => c.employee_id === addBarberQueryEmpId).length;
            const aheadForBarber = inSvc + waiting;
            const barberName = employees.find(e => e.id === addBarberQueryEmpId)?.name || '';
            return (
              <div style={{
                marginTop: 12, padding: '10px 14px',
                background: '#1c1c2e', borderRadius: 8,
                fontSize: 13, border: '1px solid #6d28d9'
              }}>
                {aheadForBarber === 0 ? (
                  <span style={{ color: '#4ade80' }}>✓ الحلاق <strong>{barberName}</strong> متاح الآن</span>
                ) : (
                  <>
                    <div style={{ color: '#c4b5fd' }}>
                      ✂ <strong>{barberName}</strong> مشغول حالياً
                    </div>
                    <div style={{ color: '#fbbf24', marginTop: 4 }}>
                      ⏳ سيكون أمامك <strong>{aheadForBarber}</strong> {aheadForBarber === 1 ? 'شخص' : 'أشخاص'} عند هذا الحلاق
                      {stats.avgServiceTime
                        ? ` – وقت انتظار متوقع: ~${aheadForBarber * stats.avgServiceTime} دقيقة`
                        : ''}
                    </div>
                  </>
                )}
              </div>
            );
          }
          if (waitingList.length > 0) {
            return (
              <div style={{
                marginTop: 12, padding: '10px 14px',
                background: '#1c1410', borderRadius: 8,
                fontSize: 13, color: '#fde68a', border: '1px solid #78350f'
              }}>
                ⏳ يوجد حالياً <strong>{waitingList.length}</strong> شخص قبله
                {stats.avgServiceTime
                  ? ` – وقت الانتظار المتوقع: ~${waitingList.length * stats.avgServiceTime} دقيقة`
                  : ''}
              </div>
            );
          }
          return null;
        })()}
      </Modal>

      {/* ════ نافذة: اختيار عميل لتعيينه لكرسي ════ */}
      <Modal
        title={
          <span>
            اختر عميلاً للكرسي:{' '}
            <strong style={{ color: '#d97706' }}>
              {chairLabels[targetChair] || `كرسي ${targetChair}`}
            </strong>
          </span>
        }
        open={pickVisible}
        onCancel={() => setPickVisible(false)}
        footer={null}
        width={480}
      >
        {waitingList.length === 0 ? (
          <Text type="secondary">لا يوجد عملاء في الانتظار</Text>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {waitingList.map(item => (
              <div key={item.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  background: '#1c1410', border: '1px solid #44403c',
                  borderRadius: 8, padding: '10px 12px', cursor: 'pointer'
                }}
                onClick={() => handleAssignPick(item.id)}
              >
                <div style={{
                  minWidth: 36, height: 36, borderRadius: '50%',
                  background: '#78350f', color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 800, fontSize: 15
                }}>
                  {item.queue_number}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, color: '#fef3c7' }}>{item.customer_name}</div>
                  <div style={{ fontSize: 12, color: '#a8a29e' }}>{item.service_name || '—'}</div>
                </div>
                <Button size="small" type="primary"
                  style={{ background: '#d97706', borderColor: '#d97706' }}
                  onClick={(e) => { e.stopPropagation(); handleAssignPick(item.id); }}
                >
                  تعيين
                </Button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* ════ نافذة: تعديل خدمة / حلاق ════ */}
      <Modal
        title={
          <span>
            <EditOutlined /> تعديل:{' '}
            <strong style={{ color: '#fde68a' }}>{editItem?.customer_name}</strong>
          </span>
        }
        open={!!editItem}
        onCancel={() => { setEditItem(null); editForm.resetFields(); }}
        onOk={() => editForm.submit()}
        okText="حفظ التعديلات"
        cancelText="إلغاء"
        confirmLoading={loading}
        width={460}
      >
        <Form form={editForm} layout="vertical" onFinish={handleSaveEdit} dir="rtl">
          <Form.Item label="الحلاق المفضل (اختياري)" name="employee_id">
            <Select
              showSearch allowClear placeholder="اختر الحلاق..."
              filterOption={(input, option) =>
                (option.children || '').toString().toLowerCase().includes(input.toLowerCase())
              }
            >
              {employees.map(e => (
                <Select.Option key={e.id} value={e.id}>{e.name}</Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item label="ملاحظات" name="notes">
            <Input.TextArea rows={2} placeholder="أي طلب خاص..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* ════ نافذة: تغيير اسم الكرسي ════ */}
      <Modal
        title={
          <span>
            <EditOutlined /> تغيير اسم الكرسي{' '}
            <strong style={{ color: '#d97706' }}>
              {`كرسي ${renameChair}`}
            </strong>
          </span>
        }
        open={!!renameChair}
        onCancel={() => { setRenameChair(null); setRenameValue(''); }}
        onOk={handleSaveChairLabel}
        okText="حفظ"
        cancelText="إلغاء"
        width={380}
      >
        <div style={{ marginBottom: 8, color: '#888', fontSize: 12 }}>
          اتركه فارغاً للعودة للاسم الافتراضي
        </div>
        <Input
          value={renameValue}
          onChange={e => setRenameValue(e.target.value)}
          placeholder="مثال: كرسي الدكتور / كرسي أحمد"
          allowClear
          autoFocus
          onPressEnter={handleSaveChairLabel}
          maxLength={30}
        />
      </Modal>

      {PasswordModal}

      {/* ════ نافذة: تعيين حلاق للكرسي ════ */}
      <Modal
        title={
          <span>
            <ScissorOutlined /> تعيين حلاق للكرسي{' '}
            <strong style={{ color: '#d97706' }}>
              {chairLabels[assignBarberChair] || (assignBarberChair ? `كرسي ${assignBarberChair}` : '')}
            </strong>
          </span>
        }
        open={!!assignBarberChair}
        onCancel={() => { setAssignBarberChair(null); chairBarberForm.resetFields(); }}
        onOk={() => chairBarberForm.submit()}
        okText="حفظ"
        cancelText="إلغاء"
        width={400}
      >
        <Form form={chairBarberForm} layout="vertical" onFinish={handleAssignChairBarber} dir="rtl">
          <Form.Item label="الحلاق المخصص لهذا الكرسي (اختياري)" name="employee_id">
            <Select
              showSearch allowClear placeholder="اختر الحلاق..."
              filterOption={(input, option) =>
                (option.children || '').toString().toLowerCase().includes(input.toLowerCase())
              }
            >
              {employees.map(e => (
                <Select.Option key={e.id} value={e.id}>{e.name}</Select.Option>
              ))}
            </Select>
          </Form.Item>
        </Form>
        <div style={{ fontSize: 12, color: '#6b7280', marginTop: -8 }}>
          عند النقر على "التالي" سيُفضَّل دائماً من طلب هذا الحلاق تحديداً.
        </div>
      </Modal>

      {/* ════ معاينة تذكرة الطابور ════ */}
      <PrintPreviewModal
        html={ticketHtml}
        printing={ticketPrinting}
        onClose={() => { setTicketHtml(null); setTicketData(null); }}
        onPrint={async () => {
          if (!ticketData) return;
          try {
            setTicketPrinting(true);
            await window.electronAPI.printer.printQueueTicket(ticketData);
            message.success('تمت الطباعة');
            setTicketHtml(null);
            setTicketData(null);
          } catch {
            message.error('فشلت الطباعة – تحقق من إعدادات الطابعة');
          } finally {
            setTicketPrinting(false);
          }
        }}
      />
    </div>
  );
};

export default Queue;
