# داشبورد حسابداری — نقشه منابع داده و طرح یکپارچه‌سازی

تاریخ: 2026-12-10. فقط بررسی و طراحی؛ تغییر کد انجام نشد.

## 1. تب‌ها و منابع

### 1.1 تب «هزینهٔ žive کارگاه» (live-costs)
- فایل: `features/finance/components/live-workshop-costs.tsx`
- داده: `GET /api/finance/live-costs` → `loadLiveCostInputs` (`features/finance/lib/load-live-cost-inputs.ts`)
- جداول:
  - `project_overhead_workbooks`: month_labels, categories → `loadOverheadMonths` (`features/finance/lib/overhead-months.ts`)
  - `project_tasks`: id, name, wbs_code, quantity, unit_price, physical_percent_complete/percent_complete, start_*/finish_*, baseline_*, cost, physical_weight/schedule_weight, parent_id, is_summary, subcontractor_id
  - `workshop_packages`: id, name, wbs_code, quantity, unit_price/schedule_fields, start_date/finish_date, parent_package_id, project_task_id, subcontractor_id
  - `task_progress_updates`: task_id, progress_date, percent_complete
  - `projects`: budget
  - `employer_purchases` + `employer_purchase_allocations`: amount, purchase_date, share_percent, task_id
- توابع کلیدی:
  - `buildLiveWorkshopCostModel`: overheadExact (ماه‌های بسته)، overheadEstimated (ماه جاری × گذشت/طول)، contractor (`contractorExecutedAsOf` = Σ contractValue × progressPercentAsOf)، employerPurchases (`purchasesAsOf`)، total
  - `progressPercentAsOf`: از `task_progress_updates` (آخرین گزارش ≤ تاریخ)؛ اگر نبود، درون‌یابی خطی از ۰٪ در شروع تا درصد جاری
  - `buildCostCurve`: لایه‌ها overheadAccruedOn، contractorExecutedAsOf، purchasesAsOf؛ planned/earned از وزن‌های EVM
  - `buildItemCosts`: هزینهٔ هر فعالیت (پیمانکار + بالاسری سهم وزن + خرید مصرف‌شده)

### 1.2 تب «ماتریس بالاسری» (overhead)
- فایل: `features/finance/components/overhead-costs-matrix.tsx`
- منبع: `project_overhead_workbooks` (month_labels, categories, customized, saved_at) + localStorage (کش/مهاجرت)
- اعداد: grandTotal، monthTotals، overallAverage، maxCategory، maxCell

### 1.3 تب «هزینهٔ پیمانکاران» (contractor-costs)
- فایل: `features/finance/components/contractor-workshop-costs.tsx`
- API: `GET /api/finance/contractor-costs`
- جداول: `project_tasks`, `workshop_packages`, `project_subcontractors`
- اعداد:
  - contractValue = quantity × unit_price (task) یا quantity × قیمت واحد بسته (package)
  - executed = contractValue × physicalPercent/100
  - physicalPercent: `project_tasks.physical_percent_complete` یا `percent_complete`؛ بسته‌ها از `schedule_fields`
  - ماه‌ها: `enumerateProjectJalaliMonths` از کمترین شروع/بیشترین پایان
  - توزیع ماهانه: `allocateExecutedByMonths` → `plannedWeightsOnMonths` (بر اساس baseline start/finish و weight=1)

### 1.4 تب «بالاسری به ازای فعالیت» (overhead-per-capita)
- فایل: `features/finance/components/overhead-per-capita-table.tsx`
- منابع: schedule tree API، daily progress API + localStorage، `loadOverheadMonthTotals`
- وزن: `node.scheduleWeight` → `physical_weight` → `schedule_weight`؛ والدها از `applyParentWeightSum`
- پیشرفت: `earnedWeightsFromDailyReports` = weight × (آخرین درصد ماه − آخرین درصد قبل از ماه)/100
- تخصیص بالاسری: `allocateOverhead(monthCost, parts)`

### 1.5 تب «خرید کارفرمایی» (employer-purchases)
- فایل: `features/finance/components/employer-purchases.tsx`
- جداول: `employer_purchases`, `employer_purchase_allocations`
- اعداد: amount، share_percent، توزیع بر فعالیت‌ها

## 2. منابع کلیدی (پیشرفت، بودجه، وزن، بالاسری)

### درصد پیشرفت (با تاریخ)
- منبع واحد: `task_progress_updates` (progress_date, percent_complete).
- fallback حذف می‌شود: `project_tasks.physical_percent_complete` / `percent_complete` و درون‌یابی خطی در `progressPercentAsOf`.
- مهاجرت یک‌باره: درصدهای فعلی `project_tasks` و `workshop_packages` با تاریخ به `task_progress_updates` منتقل می‌شوند.
- تعارض‌ها فهرست می‌شوند (گزارش‌های متضاد برای یک فعالیت در یک تاریخ).
- تابع: `resolvePhysicalProgressPercent(activityId, entries)` بدون fallback.

### بودجه
- هزینهٔ مستقیم فعالیت فقط `quantity × unit_price`.
- `project_tasks.cost` و `projects.budget` از محاسبهٔ هزینهٔ مستقیم حذف می‌شوند.
- اگر قیمت ندارد: «ثبت نشده».
- BAC = هزینهٔ مستقیم + بالاسری برنامه‌ای + ذخیرهٔ احتیاطی.
- EV = BAC × Σ(وزن × پیشرفت واقعی)؛ PV = BAC × Σ(وزن × پیشرفت برنامه‌ای baseline).
- بالاسری برنامه‌ای و ذخیرهٔ احتیاطی در جدول جدا `project_budget_components` ذخیره می‌شوند (نه در `project_overhead_workbooks`).

### وزن
- فرمول: `weight_i = contractValue_i / Σ contractValue_j` (contractValue = quantity × unit_price).
- تابع جدید: `computeWeightFromContractValue(items)`.
- جمع وزن‌ها باید ۱۰۰ شود.

### بالاسری
- جدول: `project_overhead_workbooks` (month_labels, categories).
- localStorage منبع داده نیست؛ فقط کش/مهاجرت.
- تابع: `loadOverheadMonths`, `loadOverheadMonthTotals`, `deductedMonthFromLabel`.

### هم‌پوشانی project_tasks و workshop_packages
- `workshop_packages` دارای `project_task_id` است و می‌تواند همان فعالیت را تکرار کند.
- پیشنهاد: یک منبع واحد — یا فقط `project_tasks` (و بسته‌ها به عنوان زیرفعالیت) یا فقط `workshop_packages`. تکرار حذف شود.
- در گزارش، تعارض‌های بین دو جدول فهرست شوند.

## 3. طرح پیشنهادی

### 3.1 یک منبع برای پیشرفت (با تاریخ)
- منبع واحد: `task_progress_updates` (progress_date, percent_complete).
- fallback و درون‌یابی (از جمله در `progressPercentAsOf`) حذف می‌شود.
- درصدهای فعلی `project_tasks` و `workshop_packages` یک‌بار با تاریخ به `task_progress_updates` منتقل می‌شوند.
- تعارض‌ها (گزارش‌های متضاد) فهرست می‌شوند.
- یک تابع: `resolvePhysicalProgressPercent(activityId, entries)` بدون fallback.
- همهٔ تب‌ها همین تابع را صدا می‌زنند.

### 3.2 یک منبع برای بودجه
- هزینهٔ مستقیم فقط `quantity × unit_price`.
- `project_tasks.cost` و `projects.budget` از محاسبهٔ هزینهٔ مستقیم حذف می‌شوند.
- اگر قیمت ندارد: «ثبت نشده».
- BAC = هزینهٔ مستقیم + بالاسری برنامه‌ای + ذخیرهٔ احتیاطی.
- بالاسری برنامه‌ای و ذخیرهٔ احتیاطی در جدول جدا `project_budget_components` ذخیره می‌شوند.
- محاسبهٔ بودجهٔ فعالیت در یک جا (`resolveActivityBudgets` یا جایگزین).

### 3.3 وزن = قیمت کل فعالیت ÷ جمع قیمت کل
- فرمول: `weight_i = contractValue_i / Σ contractValue_j` (contractValue = quantity × unit_price).
- وزن از قیمت کل محاسبه شود، نه MSP schedule weight.
- تابع جدید: `computeWeightFromContractValue(items)`.
- جمع وزن‌ها = ۱۰۰.
- کارکرد ماهانهٔ پیمانکار از تاریخ گزارش پیشرفت محاسبه شود، نه baseline.
- EV = BAC × Σ(وزن × پیشرفت واقعی)؛ PV = BAC × Σ(وزن × پیشرفت برنامه‌ای baseline).
- هم‌پوشانی `project_tasks` و `workshop_packages`: `project_tasks` منبع اصلی است؛ `workshop_packages` زیرمجموعهٔ آن. مبلغ فعالیتِ دارای بسته = جمع بسته‌ها. تعارض‌ها فهرست شوند.

### 3.4 قاعدهٔ بالاسری
- ماه گذشته یا جاری با مقدار ثبت‌شده: همان مقدار کامل، بدون ضرب در نسبت روزها.
- ماه گذشته بدون مقدار: برآورد = آخرین ماه ثبت‌شده قبل از آن.
- ماه جاری بدون مقدار: همان برآورد × روزهای گذشته ÷ روزهای ماه.
- ماه آینده: در هزینهٔ واقعی نیاید.
- برآوردها با برچسب «برآورد» نمایش داده شوند.
- خانهٔ خالی null باشد، نه ۰؛ صفرِ واردشده یعنی واقعاً صفر.
- در `accrueOverheadAsOf`:
  - ماه‌های گذشته با مقدار ثبت‌شده: exact.
  - ماه‌های گذشته بدون مقدار: برآورد (آخرین ماه ثبت‌شده قبل از آن)، نه exact.
  - ماه جاری با مقدار: کامل (بدون نسبت).
  - ماه جاری بدون مقدار: برآورد × گذشته/طول.
  - ماه‌های بعد از امروز کلاً حذف شوند (فیلتر `startIso <= today`).
- در curve: نقاط بعد از today با null بمانند.
- در contractor-costs: ماه‌های بعد از today را در مجموع نگیرید یا با null نشان دهید.

### 3.5 دادهٔ خالی «ثبت نشده» نمایش داده شود، نه صفر
- helper: `formatRecorded(value)` → اگر null/undefined/NaN → «ثبت نشده»؛ اگر 0 و منبع خالی → «ثبت نشده»؛ وگرنه عدد.
- در UI همهٔ تب‌ها از این helper استفاده کنند.
- بهتر است مدل داده amount را `number | null` کند تا ۰ واقعی از خالی متمایز شود.

### 3.6 یک تابع محاسبهٔ مشترک
- پیشنهاد: ماژول `features/finance/lib/accountant-metrics.ts` با تابع `buildAccountantDashboard(projectId, asOfIso)` که:
  - overhead months را می‌خواند
  - activities را می‌سازد (budget, weight, progress)
  - contractor, purchases, item costs, curve را محاسبه می‌کند
  - یک شیء واحد برمی‌گرداند
- همهٔ تب‌ها و APIها از این تابع استفاده کنند (یا یک endpoint واحد `/api/finance/accountant-dashboard`).
- تب‌ها فقط نمایش می‌دهند؛ محاسبه در یک جا.

### 3.7 AC و مصالح پای کار
- AC = پیمانکار + کل بالاسری (تخصیص‌یافته و نیافته) + خرید مصرف‌شده.
- AC فقط خرید مصرف‌شده را بگیرد.
- بقیهٔ خریدها « XCTest یال کار» = « XCTest یال کار» (مواد در کارگاه) باشند.
- برای هر خرید مشخص باشد مصالحش داخل قیمت پیمانکار هست یا نه تا دوبار حساب نشود.
- بالاسری تخصیص‌نیافته نمایش داده شود.
- تخصیص‌یافته + تخصیص‌نیافته = کل بالاسری.

### 3.8 تست‌ها
- عدد پیمانکاران در همهٔ تب‌ها یکی باشد.
- جمع وزن‌ها = ۱۰۰.
- تخصیص‌یافته + تخصیص‌نیافته = کل بالاسری.
- خانهٔ خالی null باشد، نه ۰.

## 4. مراحل پیشنهادی (بدون تغییر کد الان)
1. استخراج `buildAccountantDashboard` از `live-costs` و `contractor-costs` و `overhead-per-capita`.
2. یکپارچه‌سازی progress/budget/weight.
3. اصلاح accrueOverheadAsOf برای ماه ثبت‌شده.
4. افزودن formatRecorded در UI.
5. تست‌های واحد برای تابع مشترک.
