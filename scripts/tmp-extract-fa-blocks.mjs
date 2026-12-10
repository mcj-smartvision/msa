import fs from 'fs'
const s = fs.readFileSync('features/manager/lib/ui-copy.ts', 'utf8')
const names = ['ESTIMATE', 'WEEKLY', 'WEEKLY_HELP', 'BACKGROUND']
for (const n of names) {
  const start = s.indexOf(`export const ${n}_COPY = {`)
  if (start < 0) {
    console.log('missing', n)
    continue
  }
  // find matching close `} as const` at brace depth 0
  let i = s.indexOf('{', start)
  let depth = 0
  for (; i < s.length; i++) {
    const ch = s[i]
    if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) {
        const end = s.indexOf('as const', i)
        const block = s.slice(start, end + 'as const'.length)
        fs.writeFileSync(`scripts/tmp-${n}.txt`, block)
        console.log('wrote', n, block.length)
        break
      }
    }
  }
}
