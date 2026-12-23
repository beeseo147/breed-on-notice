import assert from 'node:assert/strict'
import test from 'node:test'
import { createClient, GenrankError, isSundayKST, paceMs, refresh, weeksToFetch } from '../src/lib/genrank.ts'
import { stripUrls, trimResult } from '../src/lib/trim.ts'

const KEY = 'grk_' + 'k'.repeat(40)
const SUNDAY = new Date('2026-12-19T15:30:00Z')
const MONDAY = new Date('2026-12-20T15:30:00Z')
const options = { have: [], now: MONDAY, force: false, category: 'content-webtoons' }
const entity = { id: '1', slug: 'work', name: '작품', rank: 1 }
const answer = {
  status: 'ok', model_id: 'm', measured_at: '2026-12-19T15:11:13Z',
  response_text: '보기 https://a.b/c', citations: [],
  entities: [{ ...entity, role: 'answer' }],
}
const RAW = {
  question: { slug: 'q1', text: '질문' },
  responses: [answer, { status: 'failed' }, { ...answer, model_id: 'm2' }],
}

function fake(fetch: typeof globalThis.fetch) {
  const slept: number[] = []
  const client = createClient({ key: KEY, fetch, sleep: async ms => { slept.push(ms) } })
  return { client, slept }
}

test('한도에 따른 대기 시간과 빠진 주를 계산한다', () => {
  assert.equal(paceMs(10), 6600)
  assert.equal(paceMs(30), 2200)
  assert.deepEqual(weeksToFetch('2026-12-20', ['2026-12-13', '2026-12-06']),
    ['2026-11-22', '2026-11-29', '2026-12-20'])
  assert.equal(isSundayKST(SUNDAY), true)
  assert.equal(isSundayKST(MONDAY), false)
})

test('주소는 지우고 링크의 설명은 남긴다', () => {
  assert.equal(stripUrls('보기 ([comic.naver.com](https://comic.naver.com/x?y=1)) 끝 https://a.b/c [글](https://d.e)'), '보기 끝 글')
  assert.equal(stripUrls('작품 ([t.co](https://t.co/a)) ([site.dev](https://site.dev)) 소개'), '작품 소개')
})

test('표의 옆 칸은 남기고, 빗금이 붙은 짧은 주소도 지운다', () => {            // 마지막 검수 Minor 10의 재현
  assert.equal(stripUrls('| https://a.com/b|다음 칸 |'), '| |다음 칸 |')
  assert.equal(stripUrls('| a.com/b|다음 칸 |'), '| |다음 칸 |')
  assert.equal(stripUrls('영상 youtu.be/abc123 지도 kko.to/x-1 끝'), '영상 지도 끝')
  assert.equal(stripUrls('닥터 프로스트(Dr.Frost/이종범) 1.5/2 D.P/개의 날'), '닥터 프로스트(Dr.Frost/이종범) 1.5/2 D.P/개의 날')   // 제목과 숫자는 그대로
})

test('인용을 붙이기 전 본문에서 주소를 걷어 낸다', () => {
  const q = trimResult(RAW)
  assert.equal(q.answers.length, 2)
  assert.ok(!('citations' in q.answers[0]))
  assert.ok(!JSON.stringify(q).includes('http'))
  assert.deepEqual(q.answers[0], { model: 'm', measured_at: answer.measured_at, text: '보기', entities: [entity] })
})

test('요청은 genrank로만 가고 언어가 붙는다', async () => {
  const calls: { url: string; method?: string; redirect?: string }[] = []
  const { client } = fake(async (url, init) => {
    assert.ok(new Headers(init?.headers).get('Authorization') === 'Bearer ' + KEY)
    calls.push({ url: String(url), method: init?.method, redirect: init?.redirect })
    return Response.json({})
  })
  await client.get('/runs')
  const u = new URL(calls[0].url)
  assert.equal(u.origin + u.pathname, 'https://www.genrank.com/api/v2/runs')
  assert.equal(u.searchParams.get('language'), 'ko')
  assert.equal(calls[0].redirect, 'error')
  assert.equal(calls[0].method, 'GET')
  await assert.rejects(client.get('https://example.org/'), GenrankError)
  await assert.rejects(client.get('/../outside'), GenrankError)
  assert.equal(calls.length, 1)
})

test('429는 코드로 알리고 메시지에 키가 없다', async () => {
  const { client } = fake(async () => new Response(KEY, { status: 429 }))
  await assert.rejects(client.get('/runs'), (e: unknown) =>
    e instanceof GenrankError && e.code === 'RATE_LIMITED' && !e.message.includes(KEY))
})

test('서버와 통신 오류는 안전한 코드로만 알린다', async () => {
  for (const [status, code] of [[401, 'UNAUTHORIZED'], [403, 'FORBIDDEN'], [429, 'QUOTA_EXCEEDED'],
    [503, 'UNAVAILABLE'], [404, 'HTTP_404']] as const) {
    const { client } = fake(async () => Response.json({ error: { code: status === 429 ? code : KEY } }, { status }))
    await assert.rejects(client.get('/runs'), { code })
  }
  const { client } = fake(async () => { throw new Error(KEY) })
  await assert.rejects(client.get('/runs'), (e: unknown) =>
    e instanceof GenrankError && e.code === 'UNAVAILABLE' && !e.message.includes(KEY))
})

test('요청 간격은 앞선 응답의 한도 헤더를 따르고, 첫 요청 앞에서는 쉬지 않는다', async () => {
  const { client, slept } = fake(async () => Response.json({}, { headers: { 'x-ratelimit-limit': '30' } }))
  await client.get('/runs')
  await client.get('/models')
  await client.get('/models')
  assert.deepEqual(slept, [2200, 2200])
})

test('한도 헤더가 없으면 6600ms 쉰다', async () => {
  const { client, slept } = fake(async () => Response.json({}))
  await client.get('/runs')
  await client.get('/models')
  assert.deepEqual(slept, [6600])
})

function failingAt(n: number, override?: Record<string, unknown>) {
  const calls: string[] = []
  const { client } = fake(async url => {
    const u = new URL(String(url))
    const path = u.pathname.slice('/api/v2'.length)
    calls.push(path)
    if (path === '/runs') return Response.json({ runs: [
      { status: 'completed', week_start: '2026-12-13' },
      { status: 'running', week_start: '2026-12-27' },
      { status: 'completed', week_start: '2026-12-20' },
    ] })
    if (path === '/models') return Response.json({ models: [{ model_id: 'm', name: '모델', weight: 1 }] })
    if (path === '/categories/content-webtoons/questions') return Response.json({ questions: [
      { slug: 'old', status: 'retired' }, { slug: 'local', status: 'active', region_id: 'seoul' },
      ...Array.from({ length: 7 }, (_, i) => ({ slug: 'q' + (i + 1), status: 'active', region_id: null })),
    ] })
    const fail = calls.length === n + 3
    if (fail && !override) return new Response(null, { status: 429 })
    return Response.json({ ...RAW, question: { ...RAW.question, slug: path.split('/')[2] },
      week_start: u.searchParams.get('week'), methodology_version: '7.2', ...(fail ? override : {}) })
  })
  return { client, calls }
}

test('질문 일곱 중 넷째에서 429가 오면 그 주는 통째로 버린다', async () => {
  const { client, calls } = failingAt(4)
  const r = await refresh({ ...options, client })
  assert.deepEqual(r.weeks, [])
  assert.equal(r.status.ok, false)
  assert.match(r.status.reason, /RATE_LIMITED/)
  assert.equal(calls.length, 7)
})

const REST = ['2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20']   // 첫 주(11-22)를 건너뛴 나머지

for (const responses of [[], [{ status: 'failed' }]]) {
  test(`답변이 ${responses.length ? '모두 실패한' : '비어 있는'} 질문이 있으면 그 주만 버리고 다음 주로 간다`, async () => {
    const { client, calls } = failingAt(4, { responses })
    const r = await refresh({ ...options, client })
    assert.equal(r.status.ok, false)
    assert.deepEqual(r.weeks.map(w => w.week), REST)
    assert.equal(r.status.reason, '성공한 답변이 없는 질문이 있습니다')
    assert.equal(calls.length, 3 + 4 + 7 * 4)                              // 그 주의 남은 질문은 부르지 않는다
  })
}

test('답변이 빈 주 하나가 그 뒤의 새 주를 막지 않는다', async () => {        // 마지막 검수 Important 5의 재현
  const have = ['2026-11-22', '2026-11-29', '2026-12-06']
  const { client, calls } = failingAt(4, { responses: [{ status: 'failed' }] })     // 12-13의 넷째 질문이 모두 실패
  const r = await refresh({ ...options, client, have })
  assert.deepEqual(r.weeks.map(w => w.week), ['2026-12-20'])
  assert.deepEqual(r.panel, { week: '2026-12-20', models: [{ id: 'm', name: '모델', weight: 1 }] })   // 최신 주를 받았으면 측정 AI 목록도 돌려준다
  assert.deepEqual([r.status.ok, r.status.week, r.status.reason], [false, '2026-12-20', '성공한 답변이 없는 질문이 있습니다'])
  assert.equal(calls.length, 3 + 4 + 7)
})

test('최신 주를 받지 못했으면 측정 AI 목록을 돌려주지 않는다', async () => {
  const have = ['2026-11-22', '2026-11-29', '2026-12-06']
  const { client } = failingAt(7 + 2, { responses: [] })                    // 12-20의 둘째 질문이 비었다
  const r = await refresh({ ...options, client, have })
  assert.deepEqual(r.weeks.map(w => w.week), ['2026-12-13'])
  assert.equal(r.panel, null)
  assert.equal(r.status.ok, false)
})

for (const [item, override, reason] of [
  ['주', { week_start: '2026-12-13' }, '질문 결과가 요청한 주와 일치하지 않습니다'],
  ['질문', { question: RAW.question }, '요청한 질문과 결과가 일치하지 않습니다'],
  ['측정 방식', { methodology_version: '7.1' }, '주간 측정 방식이 비어 있거나 일치하지 않습니다'],
] as const) {
  test(`응답 불일치로 그 주를 버리고 까닭을 남긴다 (${item})`, async () => {
    const { client } = failingAt(2, override)
    const r = await refresh({ ...options, client })
    assert.deepEqual(r.weeks.map(w => w.week), REST)
    assert.equal(r.status.ok, false)
    assert.equal(r.status.reason, reason)
  })
}

test('자료 검사 오류에는 항목 이름만 남기고 다른 오류의 내용은 가린다', async () => {
  const { client } = failingAt(1, { responses: [{ ...answer, entities: [{ ...entity, rank: null }] }] })
  const r = await refresh({ ...options, client })
  assert.equal(r.status.reason, 'rank 항목은 잘못된 숫자입니다')
  const secret = failingAt(1, { responses: [{ ...answer, response_text: '응답 조각 ' + KEY }] })
  const rejected = await refresh({ ...options, client: secret.client })
  assert.ok(rejected.status.reason === 'response_text 항목은 잘못된 문자열입니다')
  const broken = { get: async () => { throw new Error('응답 조각 ' + KEY) } }
  const masked = await refresh({ ...options, client: broken })
  assert.ok(masked.status.reason === '주간 자료를 확인할 수 없습니다.')
})

test('다음 주 넷째 질문에서 실패해도 앞서 마친 주는 남긴다', async () => {
  const { client } = failingAt(7 + 4)
  const r = await refresh({ ...options, client })
  assert.equal(r.status.ok, false)
  assert.deepEqual(r.weeks.map(w => w.week), ['2026-11-22'])
  assert.equal(r.weeks[0].questions.length, 7)
})

test('일요일에는 부르지 않는다', async () => {
  const { client, calls } = failingAt(0)
  const r = await refresh({ ...options, client, now: SUNDAY })
  assert.equal(calls.length, 0)
  assert.equal(r.status.ok, false)
  assert.match(r.status.reason, /일요일/)
})

test('강제 실행도 끝난 주 중 빠진 주의 전국 질문만 받는다', async () => {
  const { client, calls } = failingAt(0)
  const have = ['2026-11-22', '2026-11-29', '2026-12-06', '2026-12-13']
  const r = await refresh({ ...options, client, have, now: SUNDAY, force: true })
  assert.equal(r.status.ok, true)
  assert.deepEqual(r.weeks.map(w => w.week), ['2026-12-20'])
  assert.deepEqual(r.weeks[0].questions.map(q => q.slug), ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7'])
  assert.equal(r.weeks[0].methodology, '7.2')
  assert.deepEqual(r.panel, { week: '2026-12-20', models: [{ id: 'm', name: '모델', weight: 1 }] })
  assert.equal(calls.length, 10)
})

test('저장할 때 성공한 답별로 공식 작품 주소만 줄여 남긴다', async () => {
  const outside = ['https:/', 'outside.invalid', 'work'].join('/')
  const title = '작품 : 네이버웹툰'
  const citations = [
    outside, 'http://comic.naver.com/webtoon/list?titleId=123',
    'https://comic.naver.com/', 'https://comic.naver.com/webtoon?week=sun',
    'https://comic.naver.com/webtoon/list?titleId=123x', 'https://ridibooks.com/blog/recommendation/42',
    'https://webtoon.kakao.com/content/a%2Fb/123', 'https://page.kakao.com/search?keyword=123', 'https://page.kakao.com:4000/content/12',
    'https://m.comic.naver.com/webtoon/list?week=sun&titleId=123&no=1#tab',
    'https://page.kakao.com/content/123/product-list?tab_type=1', 'https://webtoon.kakao.com/content/name/123?tab=1',
  ].map(url => ({ title, url }))
  const { client } = failingAt(1, { responses: [{ ...answer, citations, response_text: outside },
    { status: 'failed', citations }, { ...answer, model_id: 'm2' }] })
  const result = await refresh({ ...options, client })
  assert.ok(!JSON.stringify(result).includes('outside.invalid'))
  const answers = result.weeks[0].questions[0].answers
  assert.deepEqual(answers[0].citations, ['https://comic.naver.com/webtoon/list?titleId=123',
    'https://page.kakao.com/content/123', 'https://webtoon.kakao.com/content/name/123'].map(url => ({ title, url })))
  assert.deepEqual(answers[1].citations, [])
})
