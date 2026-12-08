/**
 * @file features/weather/lib/i18n/copy.ts
 * @purpose Localized weather UI, condition labels, and outdoor-risk messages
 * @safe-to-edit YES
 * @affects header weather, outdoor alert, daily-report weather, fetch-weather
 * @depends-on features/project-init/lib/i18n/types, shared/lib/i18n/pick-messages, shared/lib/i18n/make-live-copy
 */

import type { FormLocale } from '@/features/project-init/lib/i18n/types'
import { makeLiveCopy } from '@/shared/lib/i18n/make-live-copy'
import { pickMessages } from '@/shared/lib/i18n/pick-messages'


const UI_FA = {
  windKmh: (label: string) => `${label} کیلومتر/ساعت`,
  humidityPct: (label: string) => `${label}٪`,
  today: 'امروز',
  ariaLabel: 'وضعیت هوا',
  loading: 'در حال خواندن وضعیت هوا…',
  humidity: 'رطوبت',
  wind: 'باد',
  past7: 'هفت روز گذشته',
  next7: 'هفت روز آینده',
  chipTitle: (name: string | undefined, description: string, humidity: string, wind: string) =>
    `${name} · ${description} · رطوبت ${humidity} · باد ${wind}`,
  status: 'وضعیت هوا',
  weather: 'هوا',
  reasonsSuffix: (joined: string) => ` (${joined})`,
  listSep: '، ',
  inserting: 'در حال درج وضعیت هوا…',
  bannerLine: (name: string, description: string, temp: string) =>
    `وضعیت هوا · ${name} · ${description} · ${temp}°`,
  loadFailed: 'خواندن وضعیت هوا ناموفق بود.',
  tehran: 'تهران',
}

export const WEATHER_COPY = makeLiveCopy({
  fa: UI_FA,
})

export function getWeatherUi(locale: FormLocale): typeof UI_FA {
  return pickMessages(locale, { fa: UI_FA })
}

type ConditionKey =
  | 'thunder'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'fog'
  | 'clear'
  | 'clouds'
  | 'unknown'


const CONDITION_FA: Record<ConditionKey, string> = {
  thunder: 'رعدوبرق',
  drizzle: 'نم‌نم باران',
  rain: 'بارانی',
  snow: 'برفی',
  fog: 'مه‌آلود',
  clear: 'آفتابی',
  clouds: 'ابری',
  unknown: 'نامشخص',
}

export function conditionKeyFor(weatherId: number): ConditionKey {
  if (weatherId >= 200 && weatherId < 300) return 'thunder'
  if (weatherId >= 300 && weatherId < 400) return 'drizzle'
  if (weatherId >= 500 && weatherId < 600) return 'rain'
  if (weatherId >= 600 && weatherId < 700) return 'snow'
  if (weatherId >= 700 && weatherId < 800) return 'fog'
  if (weatherId === 800) return 'clear'
  if (weatherId > 800 && weatherId < 900) return 'clouds'
  return 'unknown'
}

export function conditionLabel(weatherId: number, locale: FormLocale): string {
  const key = conditionKeyFor(weatherId)
  return pickMessages(locale, { fa: CONDITION_FA })[key]
}


const RISK_FA = {
  heavyRain: 'بارندگی شدید',
  thunder: 'رعدوبرق',
  veryStrongWind: 'باد خیلی تند',
  heavySnow: 'برف سنگین',
  snow: 'برف',
  rain: 'بارندگی',
  moderateWind: 'باد نسبتاً تند',
  severeTitle: 'هشدار کارهای فضای باز',
  severeMessage: 'شرایط جوی نامساعد است. بتن‌ریزی، نما و سایر کارهای فضای باز را متوقف کنید.',
  cautionTitle: 'احتیاط کارهای فضای باز',
  cautionMessage:
    'هوا برای بتن‌ریزی و کارهای فضای باز مساعد نیست؛ با احتیاط ادامه دهید یا برنامه را جابه‌جا کنید.',
}

export function getWeatherRiskCopy(locale: FormLocale): typeof RISK_FA {
  return pickMessages(locale, { fa: RISK_FA })
}


const STAMP_FA = {
  prefix: 'وضعیت هوا:',
  humidity: (v: string) => `رطوبت ${v}`,
  wind: (v: string) => `باد ${v}`,
  windKmh: (v: string) => `${v} کیلومتر/ساعت`,
  weatherDeg: (desc: string, temp: string) => `${desc}، ${temp} درجه`,
  windSigns: (v: string) => `باد ${v} کیلومتر بر ساعت`,
}

export function getWeatherStampCopy(locale: FormLocale): typeof STAMP_FA {
  return pickMessages(locale, { fa: STAMP_FA })
}
