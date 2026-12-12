/**
 * @file shared/lib/monitoring/config.ts
 * @purpose پیکربندی سیستم مانیتورینگ و هشداردهی تلگرام (ربات مستقل پشتیبانی فنی)
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on nothing
 */

export type AlertSeverity = 'critical' | 'warning' | 'info'

export const MONITOR_CONFIG = {
  // Environment variable names (must differ from the report bot's vars)
  botTokenEnv: 'MONITOR_TELEGRAM_BOT_TOKEN',
  chatIdEnv: 'MONITOR_TELEGRAM_CHAT_ID',
  cronSecretEnv: 'MONITOR_CRON_SECRET',
  // Rate limits
  globalMaxPerMinute: 20,
  clientErrorMaxPerMinutePerUser: 5,
  // Health check
  slowThresholdMs: 3000,
  consecutiveFailuresBeforeAlert: 2,
  criticalReminderIntervalMs: 30 * 60 * 1000, // 30 min
  telegramTimeoutMs: 3000,
  // Message
  maxMessageChars: 1000,
}

export function monitorBotToken(): string {
  return process.env[MONITOR_CONFIG.botTokenEnv]?.trim() ?? ''
}

export function monitorChatId(): string {
  return process.env[MONITOR_CONFIG.chatIdEnv]?.trim() ?? ''
}

export function monitorCronSecret(): string {
  return process.env[MONITOR_CONFIG.cronSecretEnv]?.trim() ?? ''
}

export function monitorConfigured(): boolean {
  return Boolean(monitorBotToken() && monitorChatId())
}

export const SEVERITY_EMOJI: Record<AlertSeverity, string> = {
  critical: '🔴',
  warning: '🟠',
  info: '🔵',
}

export const SEVERITY_LABEL: Record<AlertSeverity, string> = {
  critical: 'CRITICAL',
  warning: 'WARNING',
  info: 'INFO',
}
