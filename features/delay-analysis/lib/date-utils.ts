import { toGregorian } from 'jalaali-js'

export function jalaaliToGregorianDays(iso: string): number {
  const [y, m, d] = iso.split('/').map((x) => parseInt(x, 10))
  const g = toGregorian(y, m, d)
  return Math.floor(Date.UTC(g.gy, g.gm - 1, g.gd) / 86400000)
}
