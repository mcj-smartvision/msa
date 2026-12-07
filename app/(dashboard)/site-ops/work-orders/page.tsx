import Link from 'next/link'
import { ArrowRight, ClipboardList } from 'lucide-react'
import { Button } from '@/shared/components/ui/button'

export const metadata = { title: 'دستور کار — Liparta' }

/**
 * Work orders are opened from a daily plan (`/site-ops/work-orders/[id]`);
 * there is no list page, so this index explains that instead of a bare 404.
 */
export default function WorkOrdersIndexPage() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-2xl border bg-white p-8 text-center shadow-sm">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <ClipboardList className="h-6 w-6" aria-hidden />
      </span>
      <h1 className="text-lg font-bold">دستور کار از برنامهٔ روزانه باز می‌شود</h1>
      <p className="text-sm leading-7 text-muted-foreground">
        هر دستور کار شناسهٔ خودش را دارد و از روی برنامهٔ روزانه یا فعالیت‌های امروز باز می‌شود.
        برای دیدن فهرست دستور کارها ابتدا یک برنامهٔ روزانه را باز کنید.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button asChild className="gap-1">
          <Link href="/site-ops/daily-plans">
            برنامه‌های روزانه
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/site-ops/today">فعالیت‌های امروز</Link>
        </Button>
      </div>
    </div>
  )
}
