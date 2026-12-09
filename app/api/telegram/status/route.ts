/**
 * @file app/api/telegram/status/route.ts
 * @purpose وضعیت اتصال تلگرام کاربر جاری
 * @safe-to-edit CAREFUL
 * @affects اتصال تلگرام
 * @depends-on shared/lib/supabase/server, features/notifications/lib/recipients, features/notifications/lib/telegram
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { getConnection } from '@/features/notifications/lib/recipients'
import { telegramBotUsername, telegramConfigured } from '@/features/notifications/lib/telegram'

function maskChatId(chatId: string | null): string | null {
  if (!chatId) return null
  if (chatId.length <= 4) return chatId
  return `••••${chatId.slice(-4)}`
}

export async function GET() {
  try {
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

    const connection = await getConnection(supabase, user.id)
    return NextResponse.json({
      configured: telegramConfigured(),
      botUsername: telegramBotUsername(),
      connected: Boolean(connection?.chat_id),
      notificationsEnabled: connection?.notifications_enabled ?? false,
      chatIdMasked: maskChatId(connection?.chat_id ?? null),
      preferences: connection?.preferences ?? {},
      connectedAt: connection?.connected_at ?? null,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'load failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
