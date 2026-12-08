/**
 * @file features/compliance/lib/labels.ts
 * @purpose منطق دامنه — انطباق (labels)
 * @safe-to-edit CAREFUL
 * @affects انطباق
 * @depends-on nothing
 */

/**
 * Localized standard labels — code + name per locale.
 * Fallback chain: requested locale → en → catalog default.
 */

import { getStandardByKey } from './catalog'

export type ComplianceLabelLocale = 'en' | 'fa' | 'de' | 'fr' | 'ar'

export interface StandardLabel {
  code: string
  name: string
}

type LabelMap = Record<string, StandardLabel>


const FA: LabelMap = {
  iso_9001: { code: 'ISO 9001', name: 'سیستم‌های مدیریت کیفیت' },
  iso_14001: { code: 'ISO 14001', name: 'سیستم‌های مدیریت محیط زیست' },
  iso_45001: { code: 'ISO 45001', name: 'سیستم‌های مدیریت ایمنی و بهداشت شغلی' },
  iso_19650: { code: 'ISO 19650', name: 'مدیریت اطلاعات BIM' },
  iso_50001: { code: 'ISO 50001', name: 'سیستم‌های مدیریت انرژی' },
  ifc_4: { code: 'IFC 4', name: 'مدل داده باز BIM' },
  de_din_general: { code: 'DIN', name: 'استانداردهای DIN آلمان' },
  de_din_en: { code: 'DIN EN', name: 'استانداردهای اروپایی DIN EN' },
  de_vob: { code: 'VOB', name: 'رویه‌های قراردادی ساخت و ساز آلمان' },
  de_dguv: { code: 'DGUV', name: 'قوانین پیشگیری از حوادث DGUV' },
  de_arbschg: { code: 'ArbSchG', name: 'قانون ایمنی شغلی آلمان' },
  de_betr_sichv: { code: 'BetrSichV', name: 'آیین‌نامه ایمنی بهره‌برداری' },
  de_trbs: { code: 'TRBS', name: 'قواعد فنی ایمنی بهره‌برداری' },
  de_mbo: { code: 'MBO', name: 'آیین‌نامه نمونه ساختمان' },
  de_din_4108: { code: 'DIN 4108', name: 'حفاظت حرارتی در ساختمان' },
  de_din_4109: { code: 'DIN 4109', name: 'عایق‌بندی صوتی در ساختمان' },
  de_bimschg: { code: 'BIMSchG', name: 'قانون ارائه مدل BIM' },
  de_dgnb: { code: 'DGNB', name: 'شورای ساختمان پایدار آلمان' },
  de_geg: { code: 'GEG', name: 'قانون انرژی ساختمان آلمان' },
  eu_en_1990: { code: 'EN 1990', name: 'یوروکد — مبانی طراحی سازه' },
  eu_en_1991: { code: 'EN 1991', name: 'یوروکد 1 — بارگذاری بر سازه‌ها' },
  eu_en_1992: { code: 'EN 1992', name: 'یوروکد 2 — سازه‌های بتنی' },
  eu_en_1993: { code: 'EN 1993', name: 'یوروکد 3 — سازه‌های فولادی' },
  eu_en_1994: { code: 'EN 1994', name: 'یوروکد 4 — سازه‌های مرکب' },
  eu_en_1995: { code: 'EN 1995', name: 'یوروکد 5 — سازه‌های چوبی' },
  eu_en_1996: { code: 'EN 1996', name: 'یوروکد 6 — سازه‌های بنایی' },
  eu_en_1997: { code: 'EN 1997', name: 'یوروکد 7 — طراحی ژئوتکنیک' },
  eu_en_1998: { code: 'EN 1998', name: 'یوروکد 8 — طراحی لرزه‌ای' },
  eu_en_1999: { code: 'EN 1999', name: 'یوروکد 9 — سازه‌های آلومینیومی' },
  eu_en_general: { code: 'EN', name: 'استانداردهای اروپایی (EN)' },
  eu_en_81: { code: 'EN 81', name: 'قواعد ایمنی آسانسورها' },
  eu_directive_89_391: { code: '89/391/EEC', name: 'دستورالعمل چارچوب اتحادیه اروپا — ایمنی شغلی' },
  eu_directive_92_57: { code: '92/57/EEC', name: 'کارگاه‌های موقت/سیار ساختمانی' },
  eu_cpr_305: { code: 'CPR 305/2011', name: 'مقررات محصولات ساختمانی اتحادیه اروپا' },
  eu_emas: { code: 'EMAS', name: 'طرح مدیریت و ممیزی محیط زیست' },
  eu_breeam: { code: 'BREEAM', name: 'ارزیابی زیست‌محیطی ساختمان BREEAM' },
  eu_epbd: { code: 'EPBD', name: 'دستورالعمل عملکرد انرژی ساختمان‌ها' },
  us_ibc: { code: 'IBC', name: 'کد بین‌المللی ساختمان' },
  us_irc: { code: 'IRC', name: 'کد بین‌المللی ساختمان‌های مسکونی' },
  us_iecc: { code: 'IECC', name: 'کد بین‌المللی صرفه‌جویی انرژی' },
  us_imc: { code: 'IMC', name: 'کد بین‌المللی تاسیسات مکانیکی' },
  us_ipc: { code: 'IPC', name: 'کد بین‌المللی لوله‌کشی' },
  us_ifc_fire: { code: 'IFC Fire', name: 'کد بین‌المللی حریق' },
  us_aci_318: { code: 'ACI 318', name: 'بتن سازه‌ای' },
  us_astm_general: { code: 'ASTM', name: 'استانداردهای ASTM' },
  us_aisc_360: { code: 'AISC 360', name: 'ساختمان‌های فولادی سازه‌ای' },
  us_asce_7: { code: 'ASCE 7', name: 'حداقل بارهای طراحی' },
  us_aashto: { code: 'AASHTO', name: 'طراحی راه و پل' },
  us_osha_1926: { code: 'OSHA 1926', name: 'ایمنی ساخت و ساز' },
  us_osha_1910: { code: 'OSHA 1910', name: 'ایمنی صنعت عمومی' },
  us_nfpa_70e: { code: 'NFPA 70E', name: 'ایمنی برق در محیط کار' },
  us_nfpa_101: { code: 'NFPA 101', name: 'کد ایمنی جان' },
  us_epa_nepa: { code: 'NEPA', name: 'حفاظت محیط زیست' },
  us_leed: { code: 'LEED', name: 'گواهی ساختمان سبز LEED' },
  us_ashrae_901: { code: 'ASHRAE 90.1', name: 'استاندارد انرژی برای ساختمان‌ها' },
  ca_nbcc: { code: 'NBC', name: 'کد ملی ساختمان کانادا' },
  ca_nfc: { code: 'NFC', name: 'کد ملی حریق کانادا' },
  ca_npl: { code: 'NPC', name: 'کد ملی لوله‌کشی کانادا' },
  ca_csa_general: { code: 'CSA', name: 'استانداردهای CSA' },
  ca_csa_a23: { code: 'CSA A23', name: 'مصالح و اجرای بتن' },
  ca_csa_s16: { code: 'CSA S16', name: 'طراحی سازه‌های فولادی' },
  ca_csa_o86: { code: 'CSA O86', name: 'طراحی مهندسی چوب' },
  ca_electrical_code: { code: 'CEC', name: 'کد برق کانادا' },
  ca_ohs_ontario: { code: 'OHSA ON', name: 'قانون ایمنی انتاریو' },
  ca_ohs_alberta: { code: 'OHS AB', name: 'کد ایمنی آلبرتا' },
  ca_ohs_bc: { code: 'OHS BC', name: 'مقررات WorkSafeBC' },
  ca_cepaa: { code: 'CEPA', name: 'قانون حفاظت محیط زیست کانادا' },
  ca_leed_ca: { code: 'LEED Canada', name: 'گواهی LEED کانادا' },
  ca_national_energy_code: { code: 'NECB', name: 'کد ملی انرژی ساختمان کانادا' },
}

const LOCALE_MAP: Partial<Record<ComplianceLabelLocale, LabelMap>> = {
  fa: FA,
}

export function getStandardLabel(key: string, locale: string): StandardLabel {
  const map = LOCALE_MAP[locale as ComplianceLabelLocale] ?? FA
  const localized = map[key]
  if (localized) return localized
  const std = getStandardByKey(key)
  if (std) return { code: std.code, name: std.name }
  return { code: key, name: key }
}

export function getCategoryLabel(category: string, locale: string): string {
  const labels: Record<string, Record<string, string>> = {
    en: { safety: 'Safety', quality: 'Quality', environmental: 'Environmental', bim: 'BIM', contract: 'Contract', general: 'General' },
    fa: { safety: 'ایمنی', quality: 'کیفیت', environmental: 'محیط زیست', bim: 'BIM', contract: 'قرارداد', general: 'عمومی' },
  }
  const lang = locale in labels ? locale : 'en'
  return labels[lang]?.[category] ?? category
}
