import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { createClient, refresh, weeksToFetch } from '../src/lib/genrank.ts'
import { KEY_PATTERN } from '../src/lib/secrets.ts'

function cacheClient(root: string) {
  const files = readdirSync(root).filter(f => /^dog[\w-]*\.\d{4}-\d{2}-\d{2}\.json$/.test(f))
  const weeks = new Set(files.map(f => f.slice(-15, -5)))
  const read = (file: string) => JSON.parse(readFileSync(join(root, file), 'utf8'))
  return {
    weeks,
    async get(path: string, params?: Record<string, string>): Promise<unknown> {
      if (path === '/runs') return { runs: [...weeks].map(week_start => ({ week_start, status: 'completed' })) }
      if (path === '/models') return { models: read(files[0]).models }
      if (path.endsWith('/questions')) return read('animals-dogs.questions.json')
      return read(`${path.split('/')[2]}.${params!.week}.json`)
    },
  }
}

const { values } = parseArgs({ options: { 'from-cache': { type: 'string' } } })
const cache = values['from-cache']
const local = cache === undefined ? null : cacheClient(cache)
const client = local ?? createClient({ key: process.env.GENRANK_API_KEY ?? '', fetch, sleep })

const dir = 'data/genrank'
mkdirSync(dir, { recursive: true })
const have = readdirSync(dir).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).map(f => f.slice(0, -5))
// refresh의 5주 범위에서 처음 가져온 자료보다 앞선 주는 요청하지 않는다.
const first = [...have, ...(local?.weeks ?? [])].sort()[0]
if (first) have.push(...weeksToFetch(first, [first]))
const { weeks, status } = await refresh({
  client, have, now: new Date(), force: cache !== undefined, category: 'animals-dogs',
})
for (const week of weeks) {
  const path = join(dir, week.week + '.json')
  const json = JSON.stringify(week, null, 2)
    .replace(/01[016789][- .]?\d{3,4}[- .]?\d{4}/g, '')
  if (KEY_PATTERN.test(json)) throw new Error('저장할 수 없는 주간 자료입니다.')
  writeFileSync(path + '.tmp', json + '\n')
  renameSync(path + '.tmp', path)
}
if (!status.ok) {
  console.error(status.reason)
  process.exitCode = 1
} else {
  console.log(`GenRank ${status.week} 기준, 새로 저장한 주 ${weeks.length}개`)
}
