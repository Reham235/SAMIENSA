import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Tabs, Button, Modal, Form, Input, InputNumber, Switch, Checkbox, message } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import toast from 'react-hot-toast';
import { usePasswordConfirm } from '../../hooks/usePasswordConfirm';

const Services = () => {
  const { t } = useTranslation();
  const [categories, setCategories] = useState([]);
  const [services, setServices] = useState([]);
  const [drinks, setDrinks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState(''); // 'service', 'drink', 'category'
  const [editingItem, setEditingItem] = useState(null);
  const [form] = Form.useForm();
  const { confirmWithPassword, PasswordModal } = usePasswordConfirm();

  // Multi-select state
  const [selectedServiceIds, setSelectedServiceIds] = useState(new Set());
  const [selectedDrinkIds, setSelectedDrinkIds] = useState(new Set());
  const [selectServiceMode, setSelectServiceMode] = useState(false);
  const [selectDrinkMode, setSelectDrinkMode] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);

      const categoriesResult = await window.electronAPI.db.query(
        'SELECT * FROM service_categories WHERE is_active = 1 ORDER BY display_order'
      );

      const servicesResult = await window.electronAPI.db.query(
        'SELECT * FROM services WHERE is_active = 1 ORDER BY category_id, name_ar'
      );

      const drinksResult = await window.electronAPI.db.query(
        'SELECT * FROM drinks WHERE is_active = 1 ORDER BY name_ar'
      );

      if (categoriesResult.success) setCategories(categoriesResult.data || []);
      if (servicesResult.success) setServices(servicesResult.data || []);
      if (drinksResult.success) setDrinks(drinksResult.data || []);
    } catch (error) {
      console.error('Error loading data:', error);
      toast.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleAddService = (categoryId) => {
    setModalType('service');
    setEditingItem({ category_id: categoryId });
    form.resetFields();
    setModalVisible(true);
  };

  const handleAddDrink = () => {
    setModalType('drink');
    setEditingItem(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleAddCategory = () => {
    setModalType('category');
    setEditingItem(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (item, type) => {
    confirmWithPassword(() => {
      setModalType(type);
      setEditingItem(item);
      form.setFieldsValue(item);
      setModalVisible(true);
    });
  };

  const handleDelete = (id, type) => {
    confirmWithPassword(async () => {
      try {
        const table = type === 'service' ? 'services' : type === 'drink' ? 'drinks' : 'service_categories';
        await window.electronAPI.db.run(
          `UPDATE ${table} SET is_active = 0 WHERE id = ?`,
          [id]
        );
        toast.success(t('messages.deleteSuccess'));
        loadData();
      } catch (error) {
        console.error('Error deleting:', error);
        toast.error(t('common.error'));
      }
    });
  };

  const handleDeleteSelected = (type) => {
    const ids = type === 'service' ? [...selectedServiceIds] : [...selectedDrinkIds];
    if (ids.length === 0) return;
    confirmWithPassword(async () => {
      try {
        const table = type === 'service' ? 'services' : 'drinks';
        for (const id of ids) {
          await window.electronAPI.db.run(`UPDATE ${table} SET is_active = 0 WHERE id = ?`, [id]);
        }
        toast.success(`تم حذف ${ids.length} عنصر`);
        if (type === 'service') {
          setSelectedServiceIds(new Set());
          setSelectServiceMode(false);
        } else {
          setSelectedDrinkIds(new Set());
          setSelectDrinkMode(false);
        }
        loadData();
      } catch (error) {
        toast.error(t('common.error'));
      }
    });
  };

  const handleSubmit = async (values) => {
    try {
      setLoading(true);

      let res;
      if (modalType === 'service') {
        if (editingItem?.id) {
          res = await window.electronAPI.db.run(
            `UPDATE services SET name_ar = ?, name_en = ?, price = ?, duration_minutes = ? WHERE id = ?`,
            [values.name_ar, values.name_en || '', values.price, values.duration_minutes || 30, editingItem.id]
          );
        } else {
          res = await window.electronAPI.db.run(
            `INSERT INTO services (category_id, name_ar, name_en, price, duration_minutes) VALUES (?, ?, ?, ?, ?)`,
            [editingItem.category_id, values.name_ar, values.name_en || '', values.price, values.duration_minutes || 30]
          );
        }
      } else if (modalType === 'drink') {
        if (editingItem?.id) {
          res = await window.electronAPI.db.run(
            `UPDATE drinks SET name_ar = ?, name_en = ?, price = ?, first_time_discount_percent = ? WHERE id = ?`,
            [values.name_ar, values.name_en || '', values.price, values.first_time_discount_percent || 0, editingItem.id]
          );
        } else {
          res = await window.electronAPI.db.run(
            `INSERT INTO drinks (name_ar, name_en, price, first_time_discount_percent) VALUES (?, ?, ?, ?)`,
            [values.name_ar, values.name_en || '', values.price, values.first_time_discount_percent || 0]
          );
        }
      } else if (modalType === 'category') {
        if (editingItem?.id) {
          res = await window.electronAPI.db.run(
            `UPDATE service_categories SET name_ar = ?, name_en = ? WHERE id = ?`,
            [values.name_ar, values.name_en || '', editingItem.id]
          );
        } else {
          const maxOrder = await window.electronAPI.db.get(
            'SELECT MAX(display_order) as max FROM service_categories'
          );
          const nextOrder = (maxOrder.data?.max || 0) + 1;

          res = await window.electronAPI.db.run(
            `INSERT INTO service_categories (name_ar, name_en, display_order) VALUES (?, ?, ?)`,
            [values.name_ar, values.name_en || '', nextOrder]
          );
        }
      }

      if (res && !res.success) {
        throw new Error(res.error || 'Database operation failed');
      }

      toast.success(t('messages.saveSuccess'));
      setModalVisible(false);
      form.resetFields();
      loadData();
    } catch (error) {
      console.error('Error saving:', error);
      toast.error(error.message || t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const renderServiceCategory = (category) => {
    const categoryServices = services.filter(s => s.category_id === category.id);

    return (
      <div key={category.id} className="space-y-4">
        <div className="flex justify-between items-center">
          <div className="flex gap-4 items-center">
            <h3 className="text-lg font-semibold">{category.name_ar}</h3>
            <div className="flex gap-2">
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                onClick={() => handleEdit(category, 'category')}
              />
              <Button
                type="text"
                danger
                size="small"
                icon={<DeleteOutlined />}
                onClick={() => {
                  Modal.confirm({
                    title: 'تأكيد الحذف',
                    content: 'هل أنت متأكد من حذف هذه الفئة؟',
                    okText: 'نعم',
                    okType: 'danger',
                    cancelText: 'إلغاء',
                    onOk: () => handleDelete(category.id, 'category'),
                  });
                }}
              />
            </div>
          </div>
          <div className="flex gap-2">
            {selectServiceMode && selectedServiceIds.size > 0 && (
              <Button danger icon={<DeleteOutlined />} onClick={() => handleDeleteSelected('service')}>
                حذف {selectedServiceIds.size} محدد
              </Button>
            )}
            <Button
              size="small"
              onClick={() => { setSelectServiceMode(v => !v); setSelectedServiceIds(new Set()); }}
            >
              {selectServiceMode ? 'إلغاء التحديد' : 'تحديد متعدد'}
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => handleAddService(category.id)}
            >
              {t('services.addService')}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {categoryServices.map(service => (
            <div
              key={service.id}
              className={`card-touch${selectServiceMode && selectedServiceIds.has(service.id) ? ' ring-2 ring-accent' : ''}`}
              style={selectServiceMode ? { cursor: 'pointer' } : {}}
              onClick={selectServiceMode ? () => {
                const next = new Set(selectedServiceIds);
                next.has(service.id) ? next.delete(service.id) : next.add(service.id);
                setSelectedServiceIds(next);
              } : undefined}
            >
              {selectServiceMode && (
                <Checkbox
                  checked={selectedServiceIds.has(service.id)}
                  style={{ marginBottom: 6 }}
                  onChange={e => {
                    e.stopPropagation();
                    const next = new Set(selectedServiceIds);
                    e.target.checked ? next.add(service.id) : next.delete(service.id);
                    setSelectedServiceIds(next);
                  }}
                />
              )}
              <div className="flex flex-col h-full">
                <h4 className="font-semibold text-lg mb-2">{service.name_ar}</h4>
                <p className="text-text-muted text-sm mb-2">{service.name_en}</p>
                <p className="text-accent text-xl font-bold mb-3">{service.price} جنيه</p>
                <p className="text-text-muted text-sm mb-3">{service.duration_minutes} {t('common.minutes')}</p>

                {!selectServiceMode && (
                  <div className="flex gap-2 mt-auto">
                    <button
                      onClick={() => handleEdit(service, 'service')}
                      className="btn btn-outline flex-1"
                    >
                      <EditOutlined />
                    </button>
                    <button
                      onClick={() => handleDelete(service.id, 'service')}
                      className="btn btn-danger flex-1"
                    >
                      <DeleteOutlined />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const tabItems = [
    {
      key: 'haircuts',
      label: t('services.haircuts'),
      children: (
        <div className="space-y-6">
          {categories.map(renderServiceCategory)}
          <Button
            type="dashed"
            icon={<PlusOutlined />}
            onClick={handleAddCategory}
            block
          >
            {t('services.addCategory')}
          </Button>
        </div>
      )
    },
    {
      key: 'drinks',
      label: t('services.drinks'),
      children: (
        <div className="space-y-4">
          <div className="flex justify-end gap-2">
            {selectDrinkMode && selectedDrinkIds.size > 0 && (
              <Button danger icon={<DeleteOutlined />} onClick={() => handleDeleteSelected('drink')}>
                حذف {selectedDrinkIds.size} محدد
              </Button>
            )}
            <Button
              size="small"
              onClick={() => { setSelectDrinkMode(v => !v); setSelectedDrinkIds(new Set()); }}
            >
              {selectDrinkMode ? 'إلغاء التحديد' : 'تحديد متعدد'}
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleAddDrink}
            >
              {t('common.add')}
            </Button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {drinks.map(drink => (
              <div
                key={drink.id}
                className={`card-touch${selectDrinkMode && selectedDrinkIds.has(drink.id) ? ' ring-2 ring-accent' : ''}`}
                style={selectDrinkMode ? { cursor: 'pointer' } : {}}
                onClick={selectDrinkMode ? () => {
                  const next = new Set(selectedDrinkIds);
                  next.has(drink.id) ? next.delete(drink.id) : next.add(drink.id);
                  setSelectedDrinkIds(next);
                } : undefined}
              >
                {selectDrinkMode && (
                  <Checkbox
                    checked={selectedDrinkIds.has(drink.id)}
                    style={{ marginBottom: 6 }}
                    onChange={e => {
                      e.stopPropagation();
                      const next = new Set(selectedDrinkIds);
                      e.target.checked ? next.add(drink.id) : next.delete(drink.id);
                      setSelectedDrinkIds(next);
                    }}
                  />
                )}
                <h4 className="font-semibold text-lg mb-2">{drink.name_ar}</h4>
                <p className="text-text-muted text-sm mb-2">{drink.name_en}</p>
                <p className="text-accent text-xl font-bold mb-2">{drink.price} جنيه</p>
                {drink.first_time_discount_percent > 0 && (
                  <p className="text-success text-sm mb-3">
                    {t('services.firstTimeDiscount')}: {drink.first_time_discount_percent}%
                  </p>
                )}

                {!selectDrinkMode && (
                  <div className="flex gap-2 mt-auto">
                    <button
                      onClick={() => handleEdit(drink, 'drink')}
                      className="btn btn-outline flex-1"
                    >
                      <EditOutlined />
                    </button>
                    <button
                      onClick={() => handleDelete(drink.id, 'drink')}
                      className="btn btn-danger flex-1"
                    >
                      <DeleteOutlined />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )
    }
  ];

  return (
    <div>
      <Card loading={loading}>
        <Tabs items={tabItems} />
      </Card>

      <Modal
        title={
          modalType === 'category'
            ? t('services.addCategory')
            : modalType === 'drink'
              ? t('common.add')
              : t('services.addService')
        }
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        onOk={() => form.submit()}
        confirmLoading={loading}
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Form.Item
            name="name_ar"
            label={t('services.serviceNameAr')}
            rules={[{ required: true }]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="name_en"
            label={t('services.serviceNameEn')}
          >
            <Input />
          </Form.Item>

          {modalType !== 'category' && (
            <Form.Item
              name="price"
              label={t('common.price')}
              rules={[{ required: true }]}
            >
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
          )}

          {modalType === 'service' && (
            <Form.Item
              name="duration_minutes"
              label={t('services.duration')}
              initialValue={30}
            >
              <InputNumber min={5} max={300} style={{ width: '100%' }} />
            </Form.Item>
          )}

          {modalType === 'drink' && (
            <Form.Item
              name="first_time_discount_percent"
              label={t('services.firstTimeDiscount')}
              initialValue={0}
              extra="أدخل 0 لعدم إعطاء خصم للمرة الأولى"
            >
              <InputNumber
                min={0}
                max={100}
                style={{ width: '100%' }}
                addonAfter="%"
                placeholder="مثلاً: 50 لخصم 50%"
              />
            </Form.Item>
          )}
        </Form>
      </Modal>
      {PasswordModal}
    </div>
  );
};

export default Services;
