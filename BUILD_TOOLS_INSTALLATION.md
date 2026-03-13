# تثبيت Visual Studio Build Tools - خطوة بخطوة

## المشكلة
better-sqlite3 (قاعدة البيانات) تحتاج إلى Visual Studio Build Tools للعمل على Windows.

## الحل

### 1. تحميل Visual Studio Build Tools 2022

قم بتحميل من الرابط:
https://visualstudio.microsoft.com/downloads/#build-tools-for-visual-studio-2022

أو استخدم الرابط المباشر:
https://aka.ms/vs/17/release/vs_BuildTools.exe

### 2. تثبيت Build Tools

1. شغّل الملف المحمل `vs_BuildTools.exe`
2. في نافذة Visual Studio Installer:
   - اختر تبويب "Workloads"
   - ✅ **ضع علامة على "Desktop development with C++"**
3. في الجانب الأيمن تحت "Installation details":
   - ✅ تأكد من اختيار:
     - MSVC v143 - VS 2022 C++ x64/x86 build tools (Latest)
     - Windows 10/11 SDK
     - C++ CMake tools for Windows
4. اضغط "Install" (قد يستغرق 15-30 دقيقة)

### 3. إعادة تثبيت المشروع

بعد انتهاء التثبيت، أعد تشغيل PowerShell وقم بما يلي:

```powershell
cd "d:\خالد\شفل\برمجه\New folder\6"
npm install
```

## حل بديل (للاختبار السريع فقط)

إذا أردت اختبار الواجهة فقط بدون قاعدة بيانات:

```powershell
npm install --legacy-peer-deps --ignore-scripts
```

⚠️ **تحذير**: هذا الحل لن يعمل مع قاعدة البيانات ولن يمكنك حفظ أي بيانات.

## تحقق من نجاح التثبيت

```powershell
# تحقق من وجود Build Tools
"C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\MSBuild\Current\Bin\MSBuild.exe"

# يجب أن يظهر إصدار MSBuild
```

## معلومات إضافية

- حجم التحميل: ~1.5 GB
- المساحة المطلوبة: ~7 GB
- الوقت المتوقع: 15-30 دقيقة (حسب سرعة الإنترنت)

بعد التثبيت الصحيح، سيعمل المشروع بدون مشاكل!
