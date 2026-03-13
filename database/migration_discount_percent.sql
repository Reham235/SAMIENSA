-- Migration: تغيير نظام الخصم من "مجاني" إلى "نسبة مئوية"
-- Date: 2026-02-08

-- Step 1: إنشاء عمود جديد للنسبة المئوية
ALTER TABLE drinks ADD COLUMN first_time_discount_percent INTEGER DEFAULT 0;

-- Step 2: تحويل القيم القديمة (is_complimentary_first = 1 يصبح 100%)
-- لكن المستخدم لا يريد 100%، يريد التحكم، لذا سنضع 0 افتراضياً
UPDATE drinks SET first_time_discount_percent = 0;

-- Step 3: حذف العمود القديم (SQLite لا يدعم DROP COLUMN مباشرة، نحتاج إعادة إنشاء)
-- سنحتفظ بالعمود القديم للتوافق المؤقت ونضع قيمته 0
UPDATE drinks SET is_complimentary_first = 0;

-- ملاحظة: يمكن حذف العمود القديم لاحقاً عبر:
-- 1. إنشاء جدول مؤقت بدون العمود القديم
-- 2. نسخ البيانات
-- 3. حذف الجدول القديم
-- 4. إعادة تسمية الجدول المؤقت
