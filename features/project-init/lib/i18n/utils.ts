import type { FormDictionary, FormLocale, OptionMap } from './types'
import { fa } from './locales/fa'

const dictionaries: Record<FormLocale, FormDictionary> = { fa }

/** Normalize cookie/query values; always Persian. */
export function normalizeLocale(value?: string): FormLocale {
  return 'fa'
}

export function getDictionary(locale?: string): FormDictionary {
  return dictionaries.fa
}

export function isRtlLocale(locale?: string): boolean {
  return true
}

export function localizeOptions(
  locale: string | undefined,
  map: OptionMap,
  values: readonly { value: string }[]
) {
  return values.map((item) => ({
    value: item.value,
    label: map[item.value] ?? item.value,
  }))
}

export function tPath(dict: FormDictionary, path: string): string {
  const parts = path.split('.')
  let current: unknown = dict
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = (current as Record<string, unknown>)[part]
    } else {
      return path
    }
  }
  return typeof current === 'string' ? current : path
}

/** Merge locale-specific standard labels over English catalog labels */
export function getStandardLabel(locale: string | undefined, value: string, fallback: string): string {
  const dict = getDictionary(locale)
  return dict.standards[value] ?? fallback
}

export function getStandardRegionLabel(locale: string | undefined, region: string, fallback: string): string {
  const dict = getDictionary(locale)
  return dict.standardRegionGroups[region] ?? fallback
}
