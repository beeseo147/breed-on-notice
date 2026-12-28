import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { createClient, refresh, weeksToFetch } from '../src/lib/genrank.ts'
import { KEY_PATTERN } from '../src/lib/secrets.ts'
import { field, record, rows } from '../src/lib/trim.ts'

function cacheClient(root: string) {
  const files = readdirSync(root).filter(f => /^dog[\w-]*\.\d{4}-\d{2}-\d{2}\.json$/.test(f))
  const weeks = new Set(files.map(f => f.slice(-15, -5)))
  const read = (file: string) => JSON.parse(readFileSync(join(root, file), 'utf8'))
  return {
    weeks,
    async get(path: string, params?: Record<string, string>): Promise<unknown> {
      if (path === '/runs') return { runs: [...weeks].map(week_start => ({ week_start, status: 'completed' })) }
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
// 돌봄 질문의 목록만 받는다(답은 받지 않는다). 받지 못하면 앞서 받은 목록을 그대로 쓴다
if (!local) {
  try {
    const care = []
    for (const category of ['services-pets', 'products-pets']) {
      const list = record(await client.get(`/categories/${category}/questions`))
      care.push(...rows(list.questions).filter(q => q.status === 'active' && q.region_id == null)
        .map(q => ({ slug: field(q, 'slug'), text: field(q, 'text') })))
    }
    writeFileSync('data/care.json.tmp', JSON.stringify(care, null, 1) + '\n')
    renameSync('data/care.json.tmp', 'data/care.json')
  } catch { console.error('돌봄 질문의 목록을 받지 못했습니다. 앞서 받은 것을 씁니다.') }
}
if (!status.ok) {
  console.error(status.reason)
  process.exitCode = 1
} else {
  console.log(`GenRank ${status.week} 기준, 새로 저장한 주 ${weeks.length}개`)
}
