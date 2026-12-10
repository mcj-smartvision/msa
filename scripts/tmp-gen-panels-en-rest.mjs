/**
 * Build panels-en-rest.ts from FA blocks + phrase dictionary.
 * Untranslated Persian strings are left as-is and listed at the end.
 */
import fs from 'fs'

const DICT = [
  // longest phrases first
  ['نیازمند تکمیل تنظیمات', 'Settings incomplete'],
  ['برآورد ناقص', 'Incomplete estimate'],
  ['پیش‌نویس (تأییدنشده)', 'Draft (unapproved)'],
  ['برآورد مصوب', 'Approved estimate'],
  ['نیازمند بررسی', 'Needs review'],
  ['اطلاع‌رسانی', 'Info'],
  ['بحرانی', 'Critical'],
  ['بارگذاری برآورد ناموفق بود', 'Failed to load estimate'],
  ['برآورد اولیه و کنترل هزینه', 'Initial estimate and cost control'],
  ['تأیید ', 'Approved '],
  ['همهٔ مبالغ به ', 'All amounts in '],
  [' · تاریخ وضعیت ', ' · status date '],
  ['ارزش قرارداد با کارفرما', 'Contract value with employer'],
  ['درآمد قراردادی؛ مبنای سود و زیان، نه بودجهٔ هزینه', 'Contract revenue; P&L basis, not cost budget'],
  ['حاشیهٔ سود هدف', 'Target profit margin'],
  ['سود هدف ', 'Target profit '],
  [' = قرارداد − BAC کل', ' = contract − total BAC'],
  ['با ثبت ارزش قرارداد و برآورد محاسبه می‌شود', 'Calculated after contract value and estimate are entered'],
  ['BAC کل (بودجهٔ هزینهٔ داخلی)', 'Total BAC (internal cost budget)'],
  ['BAC پایه ', 'Base BAC '],
  [' + ذخیرهٔ ریسک ', ' + risk reserve '],
  ['برآورد هنوز ذخیره نشده است', 'Estimate not saved yet'],
  ['هزینهٔ واقعی تا امروز (AC)', 'Actual cost to date (AC)'],
  ['بالاسری + کارکرد پیمانکاران + خرید کارفرمایی', 'Overhead + contractor work + employer purchases'],
  ['ارزش کسب‌شده (EV)', 'Earned value (EV)'],
  ['BAC پایه × پیشرفت تأییدشده', 'Base BAC × approved progress'],
  ['برآورد هزینهٔ تکمیل (EAC)', 'Estimate at completion (EAC)'],
  ['AC + (BAC پایه − EV) ÷ CPI', 'AC + (base BAC − EV) ÷ CPI'],
  ['علت: ', 'Cause: '],
  ['مبنای عددی: ', 'Numeric basis: '],
  ['اقدام پیشنهادی: ', 'Suggested action: '],
  ['بستن فهرست', 'Close list'],
  ['نمایش ', 'Show '],
  [' مورد', ' items'],
  ['هشدارهای هزینه و زمان', 'Cost and schedule alerts'],
  [
    'آبی: اطلاع‌رسانی، زرد: نیازمند بررسی، قرمز: بحرانی. آستانه‌ها در یک جا (ESTIMATE_ALERT_THRESHOLDS) تعریف شده‌اند.',
    'Blue: info, amber: needs review, red: critical. Thresholds are defined in one place (ESTIMATE_ALERT_THRESHOLDS).',
  ],
  ['هشدار فعالی وجود ندارد.', 'No active alerts.'],
  ['در بودجهٔ ردیف‌های WBS منظور شده است (دوباره به BAC اضافه نشود)', 'Already in WBS row budgets (do not add again to BAC)'],
  ['پیش از تأیید، هشدارها را بررسی کنید', 'Review alerts before approving'],
  ['ذخیره ناموفق بود', 'Save failed'],
  ['برآورد ذخیره و تأیید شد.', 'Estimate saved and approved.'],
  ['تنظیمات ذخیره شد (تأییدنشده).', 'Settings saved (unapproved).'],
  ['تنظیمات مالی و برآورد اولیه', 'Financial settings and initial estimate'],
  [
    'ارزش قرارداد درآمد پروژه است و جدا از بودجهٔ هزینهٔ داخلی (BAC) نگه داشته می‌شود. هزینهٔ مستقیم از ردیف‌های WBS خوانده می‌شود و دستی وارد نمی‌شود.',
    'Contract value is project revenue and is kept separate from the internal cost budget (BAC). Direct cost is read from WBS rows and is not entered manually.',
  ],
  ['جدول برآورد هنوز ساخته نشده است', 'Estimate table not created yet'],
  ['فایل database/106-project-cost-estimates.sql را یک بار در Supabase اجرا کنید.', 'Run database/106-project-cost-estimates.sql once in Supabase.'],
  ['فقط مدیر پروژه می‌تواند این تنظیمات را تغییر دهد.', 'Only the project manager can change these settings.'],
  ['ارزش قرارداد با کارفرما (', 'Contract value with employer ('],
  ['درآمد قراردادی؛ در BAC جمع نمی‌شود', 'Contract revenue; not included in BAC'],
  ['تاریخ شروع مصوب', 'Approved start date'],
  ['تاریخ پایان مصوب', 'Approved finish date'],
  ['مدت برنامه‌ای: ', 'Planned duration: '],
  [' ماه شمسی', ' Jalali months'],
  ['پایان باید بعد از شروع باشد', 'Finish must be after start'],
  ['بالاسری ماهانه (', 'Monthly overhead ('],
  ['× مدت برنامه‌ای = بالاسری کل برنامه‌ای', '× planned duration = total planned overhead'],
  ['هزینهٔ ماهانهٔ پرسنل (', 'Monthly personnel cost ('],
  ['فقط اگر در WBS یا بالاسری منظور نشده است', 'Only if not already in WBS or overhead'],
  ['خریدهای برنامه‌ریزی‌شدهٔ کارفرمایی (', 'Planned employer purchases ('],
  ['سایر هزینه‌های ثابت (', 'Other fixed costs ('],
  ['مثلاً بیمه، مجوزها، تجهیز و برچیدن کارگاه', 'e.g. insurance, permits, site setup and demobilization'],
  ['ذخیرهٔ ریسک', 'Risk reserve'],
  ['در BAC کل هست، ولی تا هزینه‌ای ثبت نشود جزو AC نیست', 'Included in total BAC, but not in AC until cost is recorded'],
  ['نوع ذخیرهٔ ریسک', 'Risk reserve type'],
  ['درصد از BAC پایه', 'Percent of base BAC'],
  ['مبلغ ثابت', 'Fixed amount'],
  ['0 تا 100', '0 to 100'],
  ['یادداشت', 'Notes'],
  ['پیش‌نمایش با مقادیر فرم — BAC کل ', 'Form preview — total BAC '],
  ['ذخیره (بدون تأیید)', 'Save (without approval)'],
  ['ذخیره و تأیید برآورد', 'Save and approve estimate'],
  ['هشدارهای بالا را دیدم و برآورد را با همین داده تأیید می‌کنم', 'I reviewed the alerts above and approve the estimate with this data'],
  ['اجزای BAC و منبع هر مبلغ', 'BAC components and source of each amount'],
  [
    'BAC پایه = هزینهٔ مستقیم WBS + بالاسری برنامه‌ای + پرسنل خارج از WBS + خریدهای برنامه‌ریزی‌شده + سایر هزینه‌های ثابت. BAC کل = BAC پایه + ذخیرهٔ ریسک.',
    'Base BAC = WBS direct cost + planned overhead + personnel outside WBS + planned purchases + other fixed costs. Total BAC = base BAC + risk reserve.',
  ],
  ['پیش‌نمایش با داده‌های فعلی؛ برآورد هنوز ذخیره نشده و شاخص‌های EVM بر این عدد تکیه نمی‌کنند.', 'Preview with current data; estimate not saved yet and EVM metrics do not rely on this figure.'],
  ['جزء', 'Component'],
  ['مبلغ (', 'Amount ('],
  ['وضعیت', 'Status'],
  ['محاسبه و منبع', 'Calculation and source'],
  ['وارد نشده', 'Not entered'],
  ['در BAC', 'In BAC'],
  ['جمع نمی‌شود', 'Not summed'],
  ['BAC پایه', 'Base BAC'],
  ['مبنای PV، EV و EAC', 'Basis for PV, EV and EAC'],
  ['تا ثبت هزینهٔ واقعی جزو AC نیست', 'Not in AC until actual cost is recorded'],
  ['BAC کل', 'Total BAC'],
  ['جدا از ارزش قرارداد (', 'Apart from contract value ('],
  ['بستن ریز هزینهٔ مستقیم', 'Close direct-cost breakdown'],
  ['ریز هزینهٔ مستقیم: ', 'Direct-cost breakdown: '],
  [' ردیف WBS', ' WBS rows'],
  [' · ', ' · '],
  [' ردیف بدون بودجه', ' rows without budget'],
  ['مقدار', 'Quantity'],
  ['قیمت واحد', 'Unit price'],
  ['بودجه (', 'Budget ('],
  ['بدون بودجه یا قیمت (وزن ', 'No budget or price (weight '],
  ['جمع هزینهٔ مستقیم', 'Direct cost total'],
  ['سود هدف', 'Target profit'],
  ['قرارداد ', 'Contract '],
  [' − BAC کل ', ' − total BAC '],
  ['حاشیهٔ سود', 'Profit margin'],
  ['سود هدف ÷ مبلغ قرارداد × 100', 'Target profit ÷ contract amount × 100'],
  ['نرخ سوختن کل', 'Total burn rate'],
  [' / ماه', ' / month'],
  ['BAC کل ÷ مدت برنامه‌ای (', 'Total BAC ÷ planned duration ('],
  ['نرخ سوختن بالاسری', 'Overhead burn rate'],
  [' / روز', ' / day'],
  ['تاریخ‌های مصوب کامل نیست', 'Approved dates incomplete'],
  ['بالاسری کل ÷ ', 'Total overhead ÷ '],
  [' روز', ' days'],
  ['سود هدف و نرخ سوختن', 'Target profit and burn rate'],
  [
    'سود هدف = مبلغ قرارداد − BAC کل؛ حاشیه = سود ÷ قرارداد. قرمز: BAC کل بیشتر از قرارداد یا حاشیهٔ منفی؛ زرد: حاشیه کمتر از ',
    'Target profit = contract − total BAC; margin = profit ÷ contract. Red: total BAC above contract or negative margin; amber: margin below ',
  ],
  ['٪.', '%.'],
  ['برای سود هدف و حاشیه، مبلغ قرارداد و اجزای BAC را وارد کنید.', 'Enter contract amount and BAC components for target profit and margin.'],
  ['داده کافی نیست', 'Insufficient data'],
  ['روز', 'days'],
  ['ماه', 'months'],
  ['شاخص‌های هزینه و ارزش کسب‌شده', 'Cost and earned-value metrics'],
  [
    'PV و EV با وزن برنامه‌ای فعالیت‌ها (همان مبنای پیشرفت تجمعی) و BAC پایه حساب می‌شوند. ذخیرهٔ ریسک در PV/EV نیست. هر نسبت با مخرج صفر «داده کافی نیست» نشان داده می‌شود.',
    'PV and EV use activity schedule weights (same as cumulative progress) and base BAC. Risk reserve is not in PV/EV. Any ratio with a zero denominator shows “Insufficient data”.',
  ],
  ['پیشرفت برنامه‌ای', 'Planned progress'],
  ['پیشرفت تأییدشده', 'Approved progress'],
  ['PV (ارزش برنامه‌ای)', 'PV (planned value)'],
  ['BAC پایه × پیشرفت برنامه‌ای', 'Base BAC × planned progress'],
  ['EV (ارزش کسب‌شده)', 'EV (earned value)'],
  ['AC (هزینهٔ واقعی)', 'AC (actual cost)'],
  ['بالاسری + پیمانکاران + خرید کارفرمایی', 'Overhead + contractors + employer purchases'],
  ['CV (انحراف هزینه)', 'CV (cost variance)'],
  ['SV (انحراف زمانی)', 'SV (schedule variance)'],
  ['EAC (برآورد تکمیل)', 'EAC (estimate at completion)'],
  ['ETC (هزینهٔ باقی‌مانده)', 'ETC (estimate to complete)'],
  ['VAC (انحراف از BAC کل)', 'VAC (variance vs total BAC)'],
  ['BAC کل − EAC', 'Total BAC − EAC'],
  ['حاشیهٔ قراردادی پیش‌بینی', 'Forecast contract margin'],
  ['ارزش قرارداد − EAC', 'Contract value − EAC'],
  ['پیش‌بینی زمان (Earned Schedule)', 'Schedule forecast (Earned Schedule)'],
  ['مدت برنامه (PD)', 'Planned duration (PD)'],
  ['منحنی PV مبنا', 'Baseline PV curve'],
  ['مدت پیش‌بینی (EAC(t))', 'Forecast duration (EAC(t))'],
  ['PD ÷ SPI(t)', 'PD ÷ SPI(t)'],
  ['تأخیر پیش‌بینی‌شده', 'Forecast delay'],
  ['(EAC(t) − PD) × 30.44', '(EAC(t) − PD) × 30.44'],
  ['پایان پیش‌بینی‌شده با SPI(t): ', 'Forecast finish with SPI(t): '],
  ['پایان مبنای برنامه: ', 'Baseline finish: '],
  ['پایان مصوب (تنظیمات): ', 'Approved finish (settings): '],
  ['پیش‌نمایش با داده‌های فعلی؛ برآورد هنوز ذخیره نشده است.', 'Preview with current data; estimate not saved yet.'],
  ['هزینهٔ واقعی (AC) و منابع آن', 'Actual cost (AC) and its sources'],
  ['همان مدل تب «هزینه تا این لحظه» حسابداری. هر خرید فقط یک بار شمرده می‌شود.', 'Same model as the accounting “cost to date” tab. Each purchase is counted once.'],
  ['AC تا امروز', 'AC to date'],
  ['فقط برای مرجع (در AC جمع نمی‌شود)', 'Reference only (not summed into AC)'],
  [' مورد، ', ' items, '],
  [' — ', ' — '],
  ['پروژه‌ای انتخاب نشده است', 'No project selected'],
  ['تلاش دوباره', 'Retry'],
  ['در حال به‌روزرسانی…', 'Updating…'],
  ['روند پیشرفت', 'Progress trend'],
  ['همان منحنی S داشبورد: برنامه (PV)، پیشرفت ثبت‌شده و ارزش کسب‌شده به درصد تجمعی.', 'Same dashboard S-curve: plan (PV), recorded progress and earned value as cumulative %.'],
  ['فعالیت', 'Activity'],
  // WEEKLY
  ['در هدف', 'On target'],
  ['زیر هدف', 'Below target'],
  ['پایین', 'Low'],
  ['طبق برنامه', 'On plan'],
  ['کمی عقب', 'Slightly behind'],
  ['عقب از برنامه', 'Behind plan'],
  ['خطای ', 'Error '],
  ['خطای شبکه', 'Network error'],
  ['راهنمای کامل ', 'Full help: '],
  ['توضیح کامل', 'Full explanation'],
  ['بستن', 'Close'],
  ['بدون داده', 'No data'],
  ['—٪', '—%'],
  ['کار ناتمام', 'Unfinished work'],
  ['هدف ', 'Target '],
  ['هفتهٔ —', 'Week —'],
  ['علت —', 'Cause —'],
  ['مصالح', 'Materials'],
  ['اکیپ', 'Crew'],
  ['نقشه و اطلاعات فنی', 'Drawings & tech info'],
  ['تجهیزات', 'Equipment'],
  ['مجوز', 'Permit'],
  ['روند هفتگی PPC', 'Weekly PPC trend'],
  ['هفتهٔ ', 'Week '],
  [' · جاری، تا این لحظه', ' · live, to date'],
  ['هفتهٔ جاری', 'Current week'],
  ['سهم علل عدم تحقق', 'Share of non-completion causes'],
  [
    'ثبت «قفل‌ها» (محدودیت‌های Look-ahead هر فعالیت: نوع قفل، تاریخ رفع مورد انتظار، وضعیت و اثر روی مسیر بحرانی) هنوز در سامانه وجود ندارد؛ بدون آن تعداد قفل‌ها و آمادگی کارهای هفته‌های آینده قابل محاسبه نیست.',
    'Recording “locks” (per-activity look-ahead constraints: lock type, expected clearance date, status and critical-path impact) is not in the system yet; without it, lock counts and readiness of future weeks cannot be calculated.',
  ],
  ['هفته', 'week'],
  ['بارگذاری برنامهٔ هفتگی ناموفق بود: ', 'Failed to load weekly plan: '],
  ['هفتهٔ جاری تا این لحظه', 'Current week to date'],
  ['آخرین هفتهٔ بسته‌شده', 'Last closed week'],
  [' است؛ ', ' is; '],
  [' واحد زیر هدف.', ' points below target.'],
  [' است و به هدف ', ' and has reached the '],
  [' رسیده.', ' target.'],
  ['علت ریشه‌ای اصلی در ', 'Top root cause in the last '],
  [' هفتهٔ اخیر «', ' weeks was “'],
  ['» بوده (', '” ('],
  ['PPC هنوز قابل محاسبه نیست: ', 'PPC cannot be calculated yet: '],
  ['SPI برابر ', 'SPI is '],
  [' و SPI(t) برابر ', ' and SPI(t) is '],
  [' است.', '.'],
  [
    'PPC نشان می‌دهد کارگاه به قول‌های هفتگی‌اش چقدر پایبند بوده (شاخص پیشرو)؛ SPI و SPI(t) نشان می‌دهند پروژه نسبت به برنامهٔ مبنا کجاست (شاخص پسرو). کنار هم، هم «چرا» را می‌بینی و هم «چقدر».',
    'PPC shows how well the site kept weekly commitments (leading); SPI and SPI(t) show where the project sits vs baseline (lagging). Together you see both “why” and “how much”.',
  ],
  ['شاخص تعهدات هفتگی (PPC)', 'Weekly commitments index (PPC)'],
  ['تا این لحظه', 'To date'],
  ['فعالیت برنامهٔ هفتهٔ ', 'Schedule activity for week '],
  [' سهم هفته را کامل کرد', ' completed its weekly share'],
  ['کار تعهدشدهٔ هفتهٔ ', 'Committed work for week '],
  [' کامل شد', ' completed'],
  [' واحد درصد نسبت به هفتهٔ قبل', ' percentage points vs previous week'],
  ['هفتهٔ قبلی برای مقایسه نیست', 'No previous week to compare'],
  [' · میانگین ', ' · average of '],
  [' هفتهٔ بسته‌شده ', ' closed weeks '],
  ['داده‌ای نیست', 'No data'],
  ['شاخص عملکرد زمانی (SPI)', 'Schedule performance index (SPI)'],
  ['ارزش کار انجام‌شده ', 'Earned work value '],
  [' از ', ' of '],
  [' برنامه‌شده', ' planned'],
  ['یعنی هر 100 واحد کار برنامه‌شده، ', 'i.e. for every 100 planned work units, '],
  [' واحد انجام شده', ' were completed'],
  ['شاخص عملکرد زمانی (SPI(t))', 'Time-based schedule index (SPI(t))'],
  ['پیشرفت فعلی معادل ', 'Current progress equals '],
  [' برنامه است، در حالی که ', ' of plan, while '],
  [' گذشته', ' have passed'],
  ['حدود ', 'About '],
  [' عقب‌تر از برنامه', ' behind plan'],
  ['هم‌پای برنامه یا جلوتر', 'On or ahead of plan'],
  ['قفل‌های هفتهٔ آینده', 'Next-week locks'],
  ['کارهایی که به‌خاطر یک محدودیت هنوز آمادهٔ اجرا نیستند', 'Work still not ready because of a constraint'],
  ['قفل‌ها هنوز در سامانه ثبت نمی‌شوند؛ جزئیات در کادر «قفل‌های هفته‌های آینده».', 'Locks are not recorded in the system yet; details are in the “Upcoming-week locks” box.'],
  [' هفتهٔ بسته‌شدهٔ اخیر', ' recent closed weeks'],
  [' و هفتهٔ جاری (خط‌چین)', ' and current week (dashed)'],
  [' در برابر هدف', ' vs target'],
  ['هفته‌های بسته‌شدهٔ اخیر در برابر هدف', 'Recent closed weeks vs target'],
  ['هفتهٔ بسته‌شده‌ای نیست', 'No closed week yet'],
  ['فعالیت‌های برنامهٔ', 'Schedule activities for'],
  ['کارهای تعهدشدهٔ', 'Committed work for'],
  ['کارهای تعهدشدهٔ آخرین هفته', 'Committed work from the last week'],
  [
    'هر کادر یک فعالیت است: درصد ثبت‌شده در برابر درصدی که برنامه تا پایان پنج‌شنبه می‌خواهد؛ عقب‌مانده‌ها اول آمده‌اند',
    'Each tile is an activity: recorded % vs the share the plan wants by Thursday; late items first',
  ],
  ['هر کادر یک کار است؛ ناتمام‌ها اول آمده‌اند', 'Each tile is a commitment; unfinished first'],
  [' برنامه', ' plan'],
  [' پیشرفت', ' progress'],
  ['انجام نشد', 'Not done'],
  [
    'فعالیتی نمره می‌گیرد که پیشرفت ثبت‌شده‌اش در این هفته (شنبه تا پنج‌شنبه) به سهم برنامهٔ هفته برسد یا از آن بیشتر شود؛ حتی کمی کمتر یعنی «انجام‌نشده» و ثبت علت لازم دارد.',
    'An activity scores when recorded progress in the week (Sat–Thu) meets or exceeds the week’s plan share; even slightly less means “not done” and needs a cause.',
  ],
  [
    'کار نیمه‌تمام در PPC صفر حساب می‌شود؛ حتی کاری که بخشی از آن پیش رفته هنوز «انجام‌نشده» است.',
    'Partial work scores zero in PPC; even partially progressed work is still “not done”.',
  ],
  ['برای این هفته تعهدی ثبت نشده است', 'No commitment recorded for this week'],
  ['علل ریشه‌ای عدم تحقق (RNC)', 'Root causes of non-completion (RNC)'],
  ['Reasons for Non-Completion · سهم هر علت در ', 'Reasons for Non-Completion · share of each cause in the last '],
  [' هفتهٔ اخیر', ' weeks'],
  [' ناتمامی‌ها از ', ' of unfinished items come from '],
  [' علت ریشه‌ای اول است: ', ' as the top root cause: '],
  ['. روی همین‌ها تمرکز کنید.', '. Focus on these.'],
  [
    'ثبت علت عدم تحقق برای هر تعهد، همراه با ورود برنامهٔ تعهدات هفتگی در فاز بعد اضافه می‌شود.',
    'Recording a non-completion cause per commitment will arrive with weekly commitment entry in a later phase.',
  ],
  ['در این هفته‌ها همهٔ تعهدات انجام شده و علتی ثبت نشده است.', 'All commitments in these weeks were met; no causes recorded.'],
  ['قفل‌های هفته‌های آینده', 'Upcoming-week locks'],
  ['تعداد کارهایی که به‌علت هر قفل (محدودیت) هنوز آماده اجرا نیستند', 'Count of work items still not ready because of each lock (constraint)'],
  ['این شاخص‌ها یعنی چه؟ (توضیح کامل)', 'What do these metrics mean? (full detail)'],
  ['PPC · شاخص تعهدات هفتگی', 'PPC · weekly commitments index'],
  ['RNC · علل ریشه‌ای عدم تحقق', 'RNC · root causes of non-completion'],
  ['SPI · شاخص عملکرد زمانی', 'SPI · schedule performance index'],
  ['SPI(t) · شاخص زمانی بر پایهٔ Earned Schedule', 'SPI(t) · time-based index via Earned Schedule'],
]

function translateString(s) {
  let out = s
  // sort by length desc already in DICT order if we sort
  const sorted = [...DICT].sort((a, b) => b[0].length - a[0].length)
  for (const [fa, en] of sorted) {
    if (out.includes(fa)) out = out.split(fa).join(en)
  }
  return out
}

function transformBlock(src, exportName) {
  // rename export
  let body = src
    .replace(`export const ${exportName.replace('_EN', '')}_COPY = {`, `export const ${exportName} = {`)
    .replace(/export const \w+_COPY = \{/, `export const ${exportName} = {`)

  // translate string literals '...' and `...`
  const persian = /[\u0600-\u06FF]/
  body = body.replace(/'((?:\\'|[^'])*)'/g, (m, inner) => {
    if (!persian.test(inner)) return m
    const t = translateString(inner).replace(/\\/g, '\\\\').replace(/'/g, "\\'")
    return `'${t}'`
  })
  body = body.replace(/`((?:\\`|[^`])*)`/g, (m, inner) => {
    if (!persian.test(inner)) return m
    const t = translateString(inner).replace(/\\/g, '\\\\').replace(/`/g, '\\`')
    return `\`${t}\``
  })
  return body
}

const parts = []
parts.push(`/**
 * @file features/manager/lib/i18n/panels-en-rest.ts
 * @purpose English overlays for ESTIMATE/WEEKLY/WEEKLY_HELP/BACKGROUND
 * @safe-to-edit YES
 * @affects manager ui-copy live catalogs
 * @depends-on nothing
 */
`)

for (const [file, name] of [
  ['scripts/tmp-ESTIMATE.txt', 'ESTIMATE_EN'],
  ['scripts/tmp-WEEKLY.txt', 'WEEKLY_EN'],
  ['scripts/tmp-WEEKLY_HELP.txt', 'WEEKLY_HELP_EN'],
  ['scripts/tmp-BACKGROUND.txt', 'BACKGROUND_EN'],
]) {
  const src = fs.readFileSync(file, 'utf8')
  parts.push(transformBlock(src, name))
  parts.push('')
}

const out = parts.join('\n')
fs.writeFileSync('features/manager/lib/i18n/panels-en-rest.ts', out)

// report leftover Persian
const leftover = [...out.matchAll(/['`]([^'`]*[\u0600-\u06FF][^'`]*)['`]/g)].map((m) => m[1])
const uniq = [...new Set(leftover)]
console.log('wrote panels-en-rest.ts', out.length, 'chars')
console.log('remaining Persian string fragments:', uniq.length)
uniq.slice(0, 40).forEach((s) => console.log(' -', s.slice(0, 100)))
