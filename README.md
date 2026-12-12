# Liparta (لیبارتا)

Control Readiness & Site Operations (Next.js + Supabase).  
*Integrity before Intelligence.*

## Workshop user flow (Layer 2 — primary)

Field path (Persian UI, under 60 seconds):

1. Open `/site-ops` → lands on **برنامه**
2. Select a schedule row (from imported MSP — immutable)
3. **+ زیرمجموعه** (name, qty, UOM; optional location/crew/flag)
4. **ارسال به امروز** → **امروز** → ثبت عملکرد (done / partial / blocked)

Primary nav: `برنامه` · `امروز` · `پرچم‌ها`  
Advanced (hidden): CRE runs, old daily plans, Technical Office, Exceptions.

### Why MSP is immutable
MSP/`project_tasks` is the baseline snapshot. Workshop children live in `workshop_packages` linked by `project_task_id` — never rewrite source WBS for daily ops.

### How flags replace heavy change-request UX
Out-of-list or unclear work: still save + optional `flag_for_review`. Appears in **پرچم‌ها** for Technical Office later. Does **not** block actual entry. No VO ceremony in the main path.

### Demo: شمشه‌گیری گچ under WBS 10.1
1. Run SQL `database/46-workshop-ops-simple.sql`
2. Ensure vegas (or project) has MSP imported (Admin → Schedule)
3. Find row WBS `10.1` / name containing گچ و خاک…
4. Add child: `اجرای شمشه‌گیری گچ` · محل `واحد 201` · `120` · `m2` · گروه `گچ‌کار`
5. Send to today `30` → actual `25` status `partial`

## CRE Phase 1 (advanced / separate)
Readiness gate only (`CONTROL_READY` / `NOT_CONTROL_READY`). Not required for workshop entry. Routes under «ابزار پیشرفته».

## SQL order
`43` → `44` → `45` → **`46-workshop-ops-simple.sql`**

## Commands
```bash
npm run dev
npm run test:workshop
npm run test:site-ops
```

## Monitoring & alerting (Telegram, independent bot)

A separate Telegram bot sends technical alerts. It never touches the report/attendance bot.

### Environment variables (Vercel / .env.local)
- `MONITOR_TELEGRAM_BOT_TOKEN` — token of the new bot (different from `TELEGRAM_BOT_TOKEN`)
- `MONITOR_TELEGRAM_CHAT_ID` — private group chat id for alerts
- `MONITOR_CRON_SECRET` — shared secret protecting `/api/monitoring/*` and the daily cron

### Database
Run `database/126-monitoring-events.sql` in Supabase SQL Editor.

### Endpoints
- `GET /api/monitoring/health` — protected by `MONITOR_CRON_SECRET` (header `Authorization: Bearer ...` or `x-monitor-secret`). Checks Supabase, CPM, overhead, storage. Alerts after 2 consecutive failures.
- `POST /api/monitoring/test` — sends one sample of each severity.
- `POST /api/monitoring/client-error` — receives browser errors (rate-limited 5/min/user).

### Cron
- `vercel.json` runs `/api/cron/monitoring-daily` at 04:30 UTC (08:00 Tehran) for the daily report + integrity scan.

### External (free) setup
- For 5-minute checks, point UptimeRobot or Better Stack at `https://<host>/api/monitoring/health?secret=<MONITOR_CRON_SECRET>` (or with `x-monitor-secret` header). Vercel Hobby cron only runs daily.
- For dead-man switch, connect Healthchecks.io to the daily cron ping; if the daily report does not arrive, Healthchecks.io alerts separately.

### Business-logic alerts
Integrated into: MSP import, CPM calculation, overhead allocation, daily progress save, nightly integrity scan (weight sums, overhead allocation sums, progress/statement regressions).

### TODO
- Realtime subscription disconnect detection (client-side) not yet wired; add `sendAlert` on channel `CLOSED`/`CHANNEL_ERROR` where subscriptions are created.
- Supabase quota (DB size, storage, connections) check is a TODO; no direct API available on free plan — check manually in Supabase dashboard.
