import { DataError, field, numeric, record, rows, stripUrls, trimResult } from './trim.ts'
import type { Panel, Status, WeekCitation, WeekFile } from './types.ts'

export const PLATFORMS = {
  'comic.naver.com': '네이버웹툰', 'm.comic.naver.com': '네이버웹툰', 'series.naver.com': '네이버시리즈',
  'webtoon.kakao.com': '카카오웹툰', 'page.kakao.com': '카카오페이지', 'www.lezhin.com': '레진코믹스', 'ridibooks.com': '리디',
} as const
export const OFFICIAL_HOSTS = Object.keys(PLATFORMS)

/** 받은 자료에서 작품 한 편을 가리키는 것으로 확인한 경로만 쓴다. */
export function workUrl(raw: string): string | null {
  const u = URL.parse(raw)
  if (!u || u.protocol !== 'https:' || u.username || u.password || !OFFICIAL_HOSTS.includes(u.host)) return null
  if (u.host === 'comic.naver.com' || u.host === 'm.comic.naver.com') {
    const ids = u.searchParams.getAll('titleId')
    if (u.pathname === '/webtoon/list' && ids.length === 1 && /^\d+$/.test(ids[0])) {
      return 'https://comic.naver.com/webtoon/list?titleId=' + ids[0]
    }
  }
  if (u.host === 'page.kakao.com') {
    const path = u.pathname.match(/^(\/content\/\d+)(?:\/product-list)?\/?$/)
    if (path) return u.origin + path[1]
  }
  if (u.host === 'webtoon.kakao.com') {
    const path = u.pathname.match(/^\/content\/([^/]+)\/(\d+)$/)
    if (!path) return null
    try {
      const name = decodeURIComponent(path[1])
      if (/^[\w가-힣-]+$/.test(name)) return u.origin + '/content/' + encodeURIComponent(name) + '/' + path[2]
    } catch {
      return null
    }
  }
  return null
}

function citations(raw: unknown): WeekCitation[] {
  if (!Array.isArray(raw)) return []
  const result: WeekCitation[] = []
  for (const c of raw) {
    if (typeof c?.url !== 'string' || typeof c.title !== 'string') continue
    const url = workUrl(field(c, 'url'))
    if (!url) continue
    const title = stripUrls(field(c, 'title'))
    if (title) result.push({ url, title })
  }
  return result
}

export function weekQuestion(raw: Record<string, unknown>): WeekFile['questions'][number] {
  const q = trimResult(raw)
  const ok = rows(raw.responses).filter(a => a.status === 'ok')
  return { ...q, answers: q.answers.map((a, i) => ({ ...a, citations: citations(ok[i].citations) })) }
}

export function paceMs(limitPerMin: number): number {
  return Number.isSafeInteger(limitPerMin) && limitPerMin > 0 ? Math.ceil(66000 / limitPerMin) : 6600
}

export function weeksToFetch(latest: string, have: string[], n = 5): string[] {
  const weeks: string[] = []
  const date = new Date(latest)
  for (let i = 0; i < n; i++) {
    const week = date.toISOString().slice(0, 10)
    if (!have.includes(week)) weeks.unshift(week)
    date.setUTCDate(date.getUTCDate() - 7)
  }
  return weeks
}

export function isSundayKST(d: Date): boolean {
  return new Date(d.getTime() + 9 * 3600000).getUTCDay() === 0
}

type ErrorCode = 'UNAUTHORIZED' | 'FORBIDDEN' | 'RATE_LIMITED' | 'QUOTA_EXCEEDED' | 'UNAVAILABLE' | `HTTP_${number}`

export class GenrankError extends Error {
  code: ErrorCode
  constructor(code: ErrorCode) {
    super(code)
    this.code = code
  }
}

async function errorCode(response: Response): Promise<ErrorCode> {
  if (response.status === 401) return 'UNAUTHORIZED'
  if (response.status === 403) return 'FORBIDDEN'
  if (response.status === 429) {
    const body = await response.json().catch(() => null)
    const code = body?.error?.code ?? body?.code ?? body?.error
    return code === 'QUOTA_EXCEEDED' ? code : 'RATE_LIMITED'
  }
  if (response.status === 503) return 'UNAVAILABLE'
  return `HTTP_${response.status}`
}

export function createClient(o: { key: string; fetch: typeof fetch; sleep: (ms: number) => Promise<void> }) {
  let wait = 0
  return {
    async get(path: string, params?: Record<string, string>): Promise<unknown> {
      if (!o.key) throw new GenrankError('UNAUTHORIZED')
      if (!/^\/[\w-]+(?:\/[\w-]+)*$/.test(path)) throw new GenrankError('UNAVAILABLE')
      const url = new URL('https://www.genrank.com/api/v2' + path)
      url.search = new URLSearchParams({ ...params, language: 'ko' }).toString()
      try {
        if (wait) await o.sleep(wait)
        const response = await o.fetch(url, {
          method: 'GET', redirect: 'error', headers: { Authorization: 'Bearer ' + o.key },
        })
        wait = paceMs(Number(response.headers.get('X-RateLimit-Limit')))
        if (!response.ok) throw new GenrankError(await errorCode(response))
        return await response.json()
      } catch (error) {
        if (error instanceof GenrankError) throw error
        throw new GenrankError('UNAVAILABLE')
      }
    },
  }
}

type RefreshOptions = {
  client: ReturnType<typeof createClient>
  have: string[]
  now: Date
  force: boolean
  category: string
}

export async function refresh({ client, have, now, force, category }: RefreshOptions):
  Promise<{ weeks: WeekFile[]; panel: Panel | null; status: Status }> {
  const weeks: WeekFile[] = []
  const status = { ok: false, week: '', attempted_at: now.toISOString(), reason: '' }
  if (!force && isSundayKST(now)) {
    status.reason = '일요일에는 자료를 받지 않습니다.'
    return { weeks, panel: null, status }
  }
  try {
    const runs = record(await client.get('/runs'))
    const latest = rows(runs.runs).filter(r => r.status === 'completed')
      .map(r => field(r, 'week_start')).sort().at(-1)
    if (!latest || !/^\d{4}-\d{2}-\d{2}$/.test(latest) || new Date(latest).toJSON()?.slice(0, 10) !== latest) {
      throw new DataError('완료된 주를 확인할 수 없습니다')
    }
    status.week = latest
    const models = rows(record(await client.get('/models')).models).map(m => ({
      id: field(m, 'model_id'), name: field(m, 'name'), weight: numeric(m, 'weight'),
    }))
    const list = record(await client.get(`/categories/${category}/questions`))
    const slugs = rows(list.questions).filter(q => q.status === 'active' && q.region_id == null)
      .map(q => field(q, 'slug'))
    if (!models.length || !slugs.length || new Set(slugs).size !== slugs.length) {
      throw new DataError('모델 또는 질문 목록이 잘못되었습니다')
    }
    for (const week of weeksToFetch(latest, have)) {
      const file: WeekFile = { week, methodology: '', questions: [] }
      try {
        for (const slug of slugs) {
          if (!/^[\w-]+$/.test(slug)) throw new DataError('잘못된 질문 주소입니다')
          const raw = record(await client.get(`/questions/${slug}/results`, { week }))
          const question = weekQuestion(raw)
          const version = field(raw, 'methodology_version')
          if (!question.answers.length) throw new DataError('성공한 답변이 없는 질문이 있습니다')
          if (raw.week_start !== week) throw new DataError('질문 결과가 요청한 주와 일치하지 않습니다')
          if (question.slug !== slug) throw new DataError('요청한 질문과 결과가 일치하지 않습니다')
          if (!version || (file.methodology && file.methodology !== version)) {
            throw new DataError('주간 측정 방식이 비어 있거나 일치하지 않습니다')
          }
          file.methodology = version
          file.questions.push(question)
        }
      } catch (error) {
        // 자료가 틀린 주는 그 주만 버리고 다음 주로 간다(빈 주 하나가 뒤의 새 주를 막지 않게). 다음 실행이 다시 받는다.
        // 요청 오류(401, 403, 429 등)는 바깥에서 잡아 그 자리에서 멈춘다.
        if (!(error instanceof DataError)) throw error
        status.reason ||= error.message
        continue
      }
      weeks.push(file)
    }
    status.ok = !status.reason
    // 최신 주의 자료가 있어야 그 주의 측정 AI 목록으로 개정을 낼 수 있다.
    const gotLatest = have.includes(latest) || weeks.some(w => w.week === latest)
    return { weeks, panel: gotLatest ? { week: latest, models } : null, status }
  } catch (error) {
    status.reason = error instanceof GenrankError ? error.code
      : error instanceof DataError ? error.message
      : '주간 자료를 확인할 수 없습니다.'
    return { weeks, panel: null, status }
  }
}
