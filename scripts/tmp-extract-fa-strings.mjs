import fs from 'fs'

const files = [
  'scripts/tmp-ESTIMATE.txt',
  'scripts/tmp-WEEKLY.txt',
  'scripts/tmp-WEEKLY_HELP.txt',
  'scripts/tmp-BACKGROUND.txt',
]
const set = new Set()
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8')
  for (const m of s.matchAll(/'((?:\\'|[^'])*)'/g)) {
    if (/[\u0600-\u06FF]/.test(m[1])) set.add(m[1])
  }
  for (const m of s.matchAll(/`((?:\\`|[^`])*)`/g)) {
    if (/[\u0600-\u06FF]/.test(m[1])) set.add(m[1])
  }
}
const arr = [...set].sort((a, b) => b.length - a.length)
fs.writeFileSync('scripts/tmp-fa-strings.json', JSON.stringify(arr, null, 2))
console.log('unique', arr.length)
