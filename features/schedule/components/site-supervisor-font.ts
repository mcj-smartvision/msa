/**
 * @file features/schedule/components/site-supervisor-font.ts
 * @purpose کامپوننت UI — زمان‌بندی، WBS و گانت (site-supervisor-font)
 * @safe-to-edit YES
 * @affects داشبورد سرپرست کارگاه
 * @depends-on next/font/local
 */

import localFont from 'next/font/local'

/**
 * B Nazanin (Borna Rayaneh, free font) for the supervisor workspace.
 * Koloche — the app-wide face — is a single-weight display face; B Nazanin ships
 * real regular/bold cuts, so the data-heavy workspace gets a proper bold.
 */
export const siteSupervisorFont = localFont({
  src: [
    { path: './fonts/BNazanin.ttf', weight: '400', style: 'normal' },
    { path: './fonts/BNazaninBold.ttf', weight: '700', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-site-supervisor',
  fallback: ['Tahoma', 'ui-sans-serif', 'sans-serif'],
})
