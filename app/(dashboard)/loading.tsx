/**
 * @file app/(dashboard)/loading.tsx
 * @purpose کامپوننت UI — اسکلت بارگذاری سبک برای ناوبری سریع بین صفحه‌های داشبورد
 * @safe-to-edit SAFE
 * @affects مسیرها و layout
 * @depends-on nothing
 */

export default function DashboardLoading() {
  return (
    <div className="space-y-4 p-4 md:p-6" aria-busy="true" aria-live="polite">
      <div className="h-7 w-48 animate-pulse rounded-md bg-slate-200/70 dark:bg-slate-700/60" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-24 animate-pulse rounded-xl border border-slate-200/70 bg-slate-100/70 dark:border-slate-700/60 dark:bg-slate-800/40"
          />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl border border-slate-200/70 bg-slate-100/70 dark:border-slate-700/60 dark:bg-slate-800/40" />
    </div>
  )
}
