# DOCTOR SALON - نظام إدارة الصالون

<div dir="rtl">

## نظرة عامة

نظام إدارة شامل لصالونات الحلاقة "دكتور صالون" مبني بتقنية Electron. يوفر النظام نقاط بيع POS، إدارة العملاء، المخزون، المواعيد، والتقارير المالية.

## المتطلبات

- Windows 10 (64-bit) أو أحدث
- Node.js 18+ & npm
- Visual Studio Build Tools (لتثبيت better-sqlite3)
- طابعة حرارية (XPrinter أو متوافقة)

## التثبيت

### 1. تثبيت Visual Studio Build Tools

```bash
# قم بتحميل وتثبيت من:
https://visualstudio.microsoft.com/visual-cpp-build-tools/
# اختر "Desktop development with C++"
```

### 2. تثبيت الحزم

```bash
npm install
```

### 3. التشغيل في وضع التطوير

```bash
npm start
```

### 4. بناء التطبيق للإنتاج

```bash
npm run build:win
```

سيتم إنشاء ملف الـ installer في مجلد `dist/`

## الميزات الرئيسية

### ✅ تم التنفيذ

- ✅ واجهة ثنائية اللغة (عربي/إنجليزي) مع دعم RTL
- ✅ ثيم داكن (أسود/بيج غامق)
- ✅ قاعدة بيانات SQLite محلية
- ✅ نظام الخدمات (حلاقة شبابي، أطفالي، مشروبات)
- ✅ إدارة المنتجات مع تنبيهات المخزون
- ✅ إدارة العملاء وسجل الزيارات
- ✅ النسخ الاحتياطي التلقائي والمجدول
- ✅ إعدادات شاملة (صالون، طابعة، نسخ احتياطي)
- ✅ لوحة معلومات بالإحصائيات
- ✅ نظام الفواتير الكامل مع الطباعة الحرارية
- ✅ سجل الفواتير مع البحث والفلترة وإعادة الطباعة
- ✅ نظام الطابور مع الإحصائيات والتحديث التلقائي
- ✅ نظام المواعيد مع تقويم تفاعلي RTL
- ✅ التقارير الشاملة (خدمات، مشروبات، منتجات، موظفون، أرباح، موردون)
- ✅ إدارة الموظفين مع حساب النسب
- ✅ نظام المصروفات مع ميزانية شهرية
- ✅ فواتير الجملة وإدارة عملاء الجملة
- ✅ إدارة الموردين وأوامر الشراء
- ✅ نظام صلاحيات المستخدمين (مدير / كاشير)

## البنية التحتية

```
doctor-salon/
├── main.js                 # Electron main process
├── preload.js             # IPC bridge
├── database/
│   ├── schema.sql         # Database schema
│   └── db.js              # Database wrapper
├── src/
│   ├── main.jsx           # React entry point
│   ├── App.jsx            # Main component
│   ├── i18n.js            # Translations
│   ├── components/        # UI components (Layout, DayClose, PrintPreview...)
│   ├── context/           # Auth, Theme, InvoiceDraft contexts
│   ├── hooks/             # Custom hooks
│   ├── pages/             # Application pages
│   │   ├── Auth/          # Login, Setup, DevPassword screens
│   │   ├── Dashboard/     # Statistics dashboard
│   │   ├── Invoice/       # Create & history
│   │   ├── Services/      # Haircut services
│   │   ├── Products/      # Inventory & products
│   │   ├── Customers/     # Customer management
│   │   ├── Queue/         # Queue management
│   │   ├── Appointments/  # Calendar & appointments
│   │   ├── Employees/     # Employee management
│   │   ├── Expenses/      # Expense tracking
│   │   ├── Reports/       # Financial reports
│   │   ├── Suppliers/     # Suppliers & purchase orders
│   │   ├── Wholesale/     # Wholesale invoices & clients
│   │   └── Settings/      # App settings
│   ├── services/          # Business logic services
│   └── styles/            # CSS styles
└── locales/               # Translation files (ar/en)
```

## الاستخدام

### إعداد أول مرة

1. افتح التطبيق
2. اذهب إلى "الإعدادات"
3. املأ معلومات الصالون
4. اختر الطابعة الحرارية
5. اختبر الطباعة
6. حدد مسار النسخ الاحتياطي

### إنشاء فاتورة

1. اذهب إلى "فاتورة جديدة"
2. اختر العميل أو أضف عميل جديد
3. أضف الخدمات/المنتجات
4. حدد طريقة الدفع
5. احفظ واطبع

### إدارة المخزون

1. اذهب إلى "المنتجات"
2. أضف منتج جديد مع الكمية والحد الأدنى
3. ستظهر تنبيهات عند نقص المخزون
4. يتم تحديث المخزون تلقائياً عند البيع

## دعم الطباعة

يدعم النظام طابعات ESC/POS الحرارية:
- XPrinter (XP-80C, XP-N160II)
- Epson TM-T20
- Star TSP143
- أي طابعة متوافقة مع ESC/POS

## النسخ الاحتياطي

- يدعم النسخ التلقائي (دقيقة، ساعة، يومي، أسبوعي، شهري)
- يحفظ آخر 10 نسخ فقط
- يمكن الاستعادة من أي نسخة سابقة
- صيغة JSON سهلة القراءة

## حل المشاكل

### الطابعة لا تعمل

1. تأكد من توصيل الطابعة عبر USB
2. تأكد من تثبيت تعريفات الطابعة في Windows
3. اختبر الطابعة من إعدادات Windows
4. جرب اختبار الطباعة من الإعدادات

### خطأ في بناء better-sqlite3

```bash
# تأكد من تثبيت Build Tools
npm install --global windows-build-tools
npm rebuild better-sqlite3
```

### البيانات لا تظهر

1. تأكد من تهيئة قاعدة البيانات
2. افحص مسار قاعدة البيانات: `%APPDATA%/doctor-salon/database/`
3. راجع console للأخطاء

## الترخيص

مشروع خاص - جميع الحقوق محفوظة

## المطور

خالد - 2026

## الدعم

للمساعدة أو الإبلاغ عن مشاكل، يرجى التواصل مع المطور.

</div>
