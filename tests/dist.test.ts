// 빌드 결과(dist/)를 본다. dist가 없으면 건너뛴다(npm test에 함께 있어도 된다). 다른 폴더의 빌드는 DIST_DIR로 알려 준다.
// 마릿수·품종 같은 그날의 값은 고정하지 않고 그 빌드가 실은 자료(dist/data/*.json)와 맞춰 본다. 날마다 바뀌어도 배포가 멈추지 않아야 한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pickSample } from '../scripts/build-data.ts'
import { absentLine, mapUrl, noticeUrl, num, today, type HeadsFile } from '../src/lib/render.ts'
import { KEY_PATTERN } from '../src/lib/secrets.ts'
import type { BreedTalk, DogsFile } from '../src/lib/types.ts'

const dist = resolve(import.meta.dirname, '..', process.env.DIST_DIR ?? 'dist')
const skip = !existsSync(join(dist, 'index.html')) && 'dist가 없다(npm run build 뒤에 본다)'
const read = (path: string) => readFileSync(join(dist, path), 'utf8')
const files = (ext: RegExp) => readdirSync(dist, { recursive: true, encoding: 'utf8' }).map(f => f.replaceAll('\\', '/')).filter(f => ext.test(f))
const heads = () => (JSON.parse(read('data/heads.json')) as HeadsFile).heads
const dogsFile = () => JSON.parse(read('data/dogs.json')) as DogsFile
const attr = (html: string, re: RegExp) => re.exec(html)?.[1] ?? ''
const titleOf = (html: string) => attr(html, /<title>(.*?)<\/title>/)
const canonicalOf = (html: string) => attr(html, /<link rel="canonical" href="([^"]*)"/)
const imageOf = (html: string) => attr(html, /<meta property="og:image" content="([^"]*)"/)

test('싣지 않기로 한 것이 없다: 키, 대표자 이름, 동물등록번호 칸, 휴대전화 번호, 인용 주소', { skip }, () => {
  // 앞이 숫자나 소수점이면 사진 파일 이름, 유기번호, 점수의 일부다
  const mobile = /(?<![\d.])01[016789][-. ]?\d{3,4}[-. ]?\d{4}(?!\d)/
  assert.ok(mobile.test('(010-' + '1234-5678)') && !mobile.test('files/2026/12/202612010123456789.jpg'))
  for (const f of files(/\.(html|json|xml|txt|js|css)$/)) {
    const text = read(f)
    // 찾은 값은 오류 글에 옮기지 않는다
    for (const [what, re] of [['키', KEY_PATTERN], ['대표자 이름', /careOwnerNm/], ['등록번호', /rfidCd/]] as const) assert.ok(!re.test(text), `${f}: ${what}`)
    if (!/\.(js|css)$/.test(f)) assert.ok(!mobile.test(text) && !text.includes('"citations"'), `${f}: 휴대전화 번호 또는 인용 주소`)
  }
})

test('꾸밈 규칙이 첫 HTML에 있다: 색 토큰과 휴대폰·넓은 화면의 규칙', { skip }, () => {
  for (const f of ['index.html', 'about/index.html']) for (const rule of ['--paper: #f4f5f0', '.chips {', '@media (min-width: 900px)']) assert.ok(read(f).includes(rule), `${f}: ${rule}`)
})

test('다시 온 사람의 맨 위 자리: 높이를 적는 쪽(스크립트)과 읽는 쪽(첫 HTML)이 같은 이름을 쓴다', { skip }, () => {
  const key = 'gonggo:again-h'
  assert.ok(read('index.html').includes(key), '첫 HTML')
  assert.ok(files(/^_astro\/.*\.js$/).some(f => read(f).includes(key)), '스크립트')
})

test('큰 제목의 자리: 글꼴을 기다리는 표시를 붙이는 쪽과 그때의 크기를 정한 쪽이 첫 HTML에 함께 있다', { skip }, () => {
  const html = read('index.html')
  assert.match(html, /classList\.add\('font-wait'\)/)
  assert.match(html, /\.font-wait \.title-poster/)
  assert.ok(html.indexOf('@font-face') < html.indexOf("classList.add('font-wait')"), '글꼴 선언이 먼저 있어야 기다릴 글꼴을 안다')
})

test('첫 화면의 첫 HTML: 사실 한 줄, 출처 둘, 오늘의 짝의 글과 두 사진', { skip }, () => {
  const html = read('index.html')
  assert.match(attr(html, /<p class="fact-text"[^>]*>([\s\S]*?)<\/p>/), /답 \d+편 중 \d+편/)
  for (const s of ['https://www.genrank.com/ko-kr/q/', 'GenRank.com', '국가동물보호정보시스템(농림축산검역본부)', '받은 시각', '<meta name="description"']) assert.ok(html.includes(s), s)

  // 그날 자료에서 견본이 나오면 그 두 마리가 첫 HTML에 있어야 한다. 사진 점수가 없는 빌드에는 견본이 없다
  // 견본의 조건(주의점을 말한 답의 수)은 품종 쪽에 실린 수로 본다
  const talk = Object.fromEntries(Object.entries(heads()).filter(([, h]) => h.rec >= 10).map(([key, h]) => {
    const said = [...read(`breed/${key}/index.html`).matchAll(/꼽은 답 [\d,]+편 중 ([\d,]+)편<\/mark>/g)].map(m => Number(m[1].replaceAll(',', '')))
    return [key, { recAnswers: h.rec, caveats: said.map(n => ({ said: n, lines: [{}] })) } as BreedTalk]
  }))
  const sample = pickSample(dogsFile().dogs, talk, Number(today().slice(0, 4)))
  assert.equal(html.includes('id="sample"'), sample !== null)
  if (!sample) return
  const part = html.slice(html.indexOf('id="sample"'))
  for (const dog of [sample.dog, sample.twin]) {
    assert.ok(part.includes(noticeUrl(dog.id).replaceAll('&', '&amp;')) || part.includes(noticeUrl(dog.id).replaceAll('&', '&#38;')), dog.id)
    if (html.includes('data-photos="1"')) assert.ok(part.includes(`src="${dog.photo}"`), dog.id)
  }
  assert.ok(part.includes('혈통을 뜻하지는 않습니다') && part.includes('class="slip"'))
})

test('품종 쪽: 답에 1편 이상 나왔거나 오늘 기록된 개가 있는 품종마다 한 장, 꼽은 답 수와 기록된 마릿수가 첫 HTML에 있고 첫 화면에서 이어진다', { skip }, () => {
  const { dogs } = dogsFile()
  const recorded = (key: string) => dogs.filter(d => d.breed === key).length
  const pages = Object.entries(heads()).filter(([key, h]) => h.rec >= 1 || recorded(key) > 0)
  const answers = Number(/답 (\d+)편 중 [\d,]+편에서 꼽음/.exec(Object.values(heads()).find(h => h.rec > 0)?.html ?? '')?.[1])
  assert.ok(pages.some(([, h]) => h.rec >= 10) && answers > 0)
  assert.deepEqual(readdirSync(join(dist, 'breed')).sort(), pages.map(([key]) => key).sort())
  const home = read('index.html')
  const rows = home.match(/<tr>[\s\S]*?<\/tr>/g) ?? []
  for (const [key, { ko, rec }] of pages) {
    const html = read(`breed/${key}/index.html`)
    assert.ok(titleOf(html).startsWith(ko), key)
    // 설명 글과 본문이 모두 같은 수, 같은 말이어야 한다. 답에 없는 품종은 그렇다고 적고 수를 내지 않는다
    assert.deepEqual([...new Set(html.match(/편 중 [\d,]+편에서 [가-힣]+/g))], rec ? [`편 중 ${num(rec)}편에서 꼽음`] : [], key)
    assert.equal(html.split(absentLine(answers)).length - 1 >= 2, rec === 0, `답에 나오지 않은 품종의 글: ${key}`)
    const count = `${num(recorded(key))}마리`
    assert.ok(html.includes(`기록된 강아지 ${count}`), key)
    assert.equal(html.includes('적힌 강아지가 없습니다'), recorded(key) === 0, `빈 결과의 글: ${key}`)
    assert.ok(home.includes(`breed/${key}/"`) || home.includes(`breed/${encodeURIComponent(key)}/"`), `첫 화면에서 이어지지 않는다: ${key}`)
    // 첫 화면의 표에는 10편 이상 나온 품종만 있다
    const row = rows.find(r => r.includes(`breed/${key}/"`))
    assert.equal(row !== undefined, rec >= 10, `첫 화면의 표: ${key}`)
    if (row) assert.ok(row.includes(`>${num(rec)}편`) && row.includes(`>${count}<`), `첫 화면의 표: ${key}`)
  }
  const titles = files(/\.html$/).map(f => titleOf(read(f)))
  assert.ok(!titles.includes('') && new Set(titles).size === titles.length, '쪽마다 제목이 달라야 한다')
})

test('품종의 수가 있는 곳에는 GenRank의 그 품종 쪽으로 가는 링크가 있다', { skip }, () => {
  for (const [key, h] of Object.entries(heads())) {
    if (!h.rec) continue
    assert.match(h.html, /https:\/\/www\.genrank\.com\/ko-kr\/e\/[^"]+"/, key)
    assert.match(read(`breed/${key}/index.html`), /https:\/\/www\.genrank\.com\/ko-kr\/e\/[^"]+"/, key)
  }
})

test('질문 쪽: 질문마다 한 장, 원본 링크와 품종 표의 수가 품종 쪽과 같고 첫 화면에서 이어진다', { skip }, () => {
  const { dogs } = dogsFile(), home = read('index.html')
  const slugs = readdirSync(join(dist, 'question'))
  assert.ok(slugs.length > 0)
  const perBreed = new Map<string, number>()
  for (const q of slugs) {
    const html = read(`question/${q}/index.html`), text = attr(html, /<h1[^>]*>(.*?)<\/h1>/)
    assert.ok(text && titleOf(html).startsWith(text), q)
    assert.ok(html.includes(`https://www.genrank.com/ko-kr/q/${q}"`) && html.includes('측정 주') && home.includes(`question/${q}/"`), q)
    const rows = [...html.matchAll(/breed\/([^/"]+)\/"[^>]*>[^<]*<\/a><\/th><td[^>]*>(?:<a href="https:\/\/www\.genrank\.com\/ko-kr\/e\/[^"]+"[^>]*>)?([\d,]+)편(?:<\/a>)?<\/td><td[^>]*>([\d,]+)마리/g)]
    assert.ok(rows.length > 0, q)
    for (const [, raw, rec, count] of rows) {
      const key = decodeURIComponent(raw)
      perBreed.set(key, (perBreed.get(key) ?? 0) + Number(rec.replaceAll(',', '')))
      assert.equal(count, num(dogs.filter(d => d.breed === key).length), `${q}: ${key}`)
    }
  }
  // 질문마다의 수를 더하면 품종의 꼽은 답 수다
  for (const [key, h] of Object.entries(heads())) assert.equal(perBreed.get(key) ?? 0, h.rec, key)
})

test('걸 수 없는 전화와 (0, 0) 길찾기가 없다, 쓰이지 않는 실행기 사본을 싣지 않는다', { skip }, () => {
  for (const f of files(/\.html$/)) {
    const html = read(f)
    assert.ok(!/href="tel:(?!\+?\d)/.test(html), `${f}: 번호 없는 tel:`)
    assert.ok(!/map\.kakao\.com[^"]*,0,0"/.test(html), `${f}: (0, 0) 길찾기`)
  }
  // 첫 화면의 결과는 브라우저가 dogs.json으로 그리므로 자료도 본다
  for (const s of Object.values(dogsFile().shelters)) {
    assert.ok(s.tel === null || s.tel.replace(/\D/g, '').length >= 8, `${s.id}: 전화`)
    assert.ok(!mapUrl(s).endsWith(',0,0'), `${s.id}: 좌표`)
  }
  assert.deepEqual(files(/\.wasm$/), [])
})

// 배포 주소를 주고 낸 빌드에서만 본다. 빌드와 검사에 같은 SITE_URL, BASE_PATH를 준다.
const { SITE_URL, BASE_PATH } = process.env
test('배포 주소: 대표 주소·공유 그림·사이트맵·안쪽 링크가 그 주소 아래에 있고 파일이 있다',
  { skip: skip || (!SITE_URL || !BASE_PATH) && 'SITE_URL과 BASE_PATH가 없다(배포 작업에서 본다)' }, () => {
    const origin = new URL(BASE_PATH!, SITE_URL).href       // 'https://<계정>.github.io/<저장소>/'
    const check = (url: string, from: string) => {
      const { href, pathname } = new URL(url, origin)
      assert.ok(href.startsWith(origin), `${from}: 배포 주소 밖 ${url}`)
      const file = decodeURIComponent(pathname.slice(new URL(origin).pathname.length))
      assert.ok(existsSync(join(dist, file === '' || file.endsWith('/') ? file + 'index.html' : file)), `${from}: 파일이 없다 ${url}`)
    }
    const listed = [...read('sitemap-0.xml').matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1])
    for (const url of listed) check(url, 'sitemap')
    const indexed: string[] = []
    for (const f of files(/\.html$/)) {
      const html = read(f)
      check(imageOf(html), f)
      if (!html.includes('content="noindex"')) {
        check(canonicalOf(html), f)
        indexed.push(canonicalOf(html))
      }
      for (const [, url] of html.matchAll(/<(?:a|link|script|img)\b[^>]*?\s(?:href|src)="([^"]+)"/g)) {
        if (!/^(?:https?:|tel:|data:|#)/.test(url)) check(url.replaceAll('&amp;', '&'), f)
      }
    }
    assert.deepEqual(listed.sort(), indexed.sort())         // 색인할 쪽은 모두, 404는 빼고
  })
