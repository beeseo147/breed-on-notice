import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { BreedTalk, Dog, Shelter, TalkLine } from '../src/lib/types.ts'
import {
  askDog, askText, breedHead, buildHeads, countLine, foundLine, moreLabel, num, quote, BUT_MIN, headCaveats, centers, dogFacts, dogRow, esc, factHtml, firstPick, fitsSize, initials, matchesBreed, photoAgain, groupDogs, mixLine, josa, keptLine, noticeUrl, orderDogs, SORTS, sortDogs, pickLine, saidCaveats, shownName, siteOf, stamp, statusNote, statusTag, statusText, breedChips, emptyGroup, otherBreeds, savedLabel, shareText, dogActs, hoursLine, maybeClosed, topQuestion, pageBreeds, chipBreeds, recordedOf, lateWeek, absentLine, askedLine, inOrder,
} from '../src/lib/render.ts'

const dog = (over: Partial<Dog> = {}): Dog => ({
  id: '441417202602204', kind: '믹스견', breed: 'mix', born: 2023, puppy: false, kg: 8.9, sex: 'M', neuter: 'U',
  color: '흰색', mark: '온순함', found: '양평읍', start: '2026-12-23', end: '2027-01-02', state: 'notice',
  shelter: 's1', org: '경기도 양평군', photo: 'https://example.org/a.jpg', like: [['q1', 0.9]], ...over,
})
const shelter = (over: Partial<Shelter> = {}): Shelter => ({
  id: 's1', name: '양평군유기동물보호소', addr: '경기도 양평군 양평읍', tel: '031-000-0000', lat: 37.49, lng: 127.49,
  open: '09:00', close: '18:00', closedDays: null, ...over,
})
const line = (over: Partial<TalkLine> = {}): TalkLine => ({
  breed: 'q1', q: 'apt', week: '2026-12-20', model: 'Gemini', text: '털이 덜 빠져 초보자에게 맞습니다', topics: ['털 빠짐'], caveat: false, ...over,
})
const opts = { day: '2026-12-24', photos: true }

test('상태 문구: 남은 날, 오늘까지, 보호 중, 지난 공고', () => {
  assert.equal(statusText(dog(), '2026-12-24'), '공고 9일 남음')
  assert.equal(statusText(dog({ end: '2026-12-24' }), '2026-12-24'), '공고 오늘까지')
  assert.equal(statusText(dog({ state: 'protect', end: '2026-12-01' }), '2026-12-24'), '공고 끝남 · 입양은 보호소에 문의')
  assert.doesNotMatch(dogRow(dog({ state: 'protect', end: '2026-12-01', mark: '신고자 입양 예정' }), shelter(), opts), /입양 문의 가능/)
  assert.match(statusText(dog({ end: '2026-12-20' }), '2026-12-24'), /보호소에 확인/)
})

test('개 한 줄: 사진과 이름은 공고 원문으로, 전화와 기억해 두기 단추', () => {
  const html = dogRow(dog(), shelter(), opts)
  assert.equal(html.split(`href="${noticeUrl('441417202602204').replaceAll('&', '&amp;')}"`).length - 1, 2)   // 사진과 이름
  assert.match(html, /href="tel:0310000000"[^>]*>보호소 전화</)
  assert.match(html, /data-keep="441417202602204"[^>]*aria-pressed="false"[^>]*>기억해 두기</)
  assert.match(html, /공고 9일 남음/)
  assert.match(html, /2023년생 · 8\.9kg · 수컷/)
  assert.match(html, /경기도 양평군/)
  assert.match(html, /data-ics="441417202602204"/)
  assert.match(html, /map\.kakao\.com\/link\/to\//)
})

test('개 한 줄: 전화가 없으면 전화 단추가 없다', () => {
  const html = dogRow(dog(), shelter({ tel: null }), opts)
  assert.doesNotMatch(html, /tel:/)
  assert.match(html, /<a class="btn" href="https:\/\/www\.animal\.go\.kr\/[^"]*441417202602204[^"]*"[^>]*>공고에서 전화 확인<\/a>/)   // 글이 아니라 누를 수 있는 단추
  assert.doesNotMatch(dogRow(dog(), undefined, opts), /tel:/)
})

test('개 한 줄: 사진이 없거나 사진을 끈 빌드에서는 사진 자리에 글', () => {
  const none = dogRow(dog({ photo: null }), shelter(), opts)
  assert.doesNotMatch(none, /<img/)
  assert.match(none, /사진이 없습니다/)
  const off = dogRow(dog(), shelter(), { ...opts, photos: false })
  assert.doesNotMatch(off, /<img/)
  assert.match(off, /공고 원문에서 사진 보기/)
})

test('개 한 줄: 내 사진이 있으면 나란히, 보호 중이면 달력 단추가 없다, 좌표가 없으면 주소로 찾는다', () => {
  assert.match(dogRow(dog(), shelter(), { ...opts, mine: 'blob:x' }), /<img class="ph" src="blob:x" alt="내 사진"/)
  assert.doesNotMatch(dogRow(dog({ state: 'protect' }), shelter(), opts), /data-ics/)
  assert.match(dogRow(dog(), shelter({ lat: null, lng: null }), opts), /map\.kakao\.com\/link\/search\//)
})

test('자료에서 온 글은 이스케이프한다', () => {
  assert.equal(esc(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;')
  assert.doesNotMatch(dogRow(dog({ mark: '<script>x</script>' }), shelter(), opts), /<script>/)
})

test('나이·체중 글: 60일 미만, 모르는 값은 뺀다', () => {
  assert.equal(dogFacts(dog({ born: 2026, puppy: true, kg: null, sex: 'Q' })), '2026년생(60일 미만)')
  assert.equal(dogFacts(dog({ born: null, kg: 3.6, sex: 'F' })), '3.6kg · 암컷')
})

test('조사와 받은 시각', () => {
  assert.equal(josa('푸들', '을', '를'), '을')
  assert.equal(josa('시추', '을', '를'), '를')
  assert.equal(josa('푸들', '으로', '로'), '로')
  assert.equal(josa('믹스견', '으로', '로'), '으로')
  assert.equal(josa('Poodle', '을', '를'), '을(를)')
  assert.equal(stamp('2026-12-23T19:12:00.000Z'), '12월 24일 04:12')
})

test('대표 문장은 새 주의 것, 그 안에서는 짧은 것. 토막은 뒤로 미룬다', () => {
  const fit = '털이 덜 빠져 처음 키우는 사람에게 맞습니다'
  const picked = pickLine([line({ text: '긴 문장입니다 '.repeat(5) }), line({ text: fit }), line({ text: '3 푸들 11.5%' }), line({ week: '2026-12-13', text: '지난 주의 문장은 새 주의 문장이 있으면 고르지 않습니다' })])
  assert.equal(picked?.text, fit)
  assert.equal(pickLine([line({ text: '토막' })])?.text, '토막')
  assert.equal(pickLine([]), null)
})


const talk: BreedTalk = {
  breed: 'q1', recAnswers: 93, answers: 144, models: 6,
  byQuestion: [{ q: 'apt', text: '아파트에서 키우기 좋은 강아지', rec: 21, answers: 24, url: 'https://www.genrank.com/ko-kr/q/apt' }],
  praise: [line()],
  caveats: [
    { topic: '비용', said: 0, lines: [] },
    { topic: '분리불안', said: 4, lines: [line({ caveat: true, model: 'Claude', text: '혼자 두면 불안해할 수 있습니다', topics: ['분리불안'] })] },
    { topic: '미용', said: 35, lines: [line({ caveat: true, text: '미용 비용이 듭니다', topics: ['미용'] })] },
    { topic: '짖음', said: 40, lines: [line({ caveat: true, text: '짖음이 있습니다', topics: ['짖음'] })] },
  ],
  newThisWeek: ['미용'],
}
const headOpts = { questions: [{ q: 'apt', text: '아파트에서 키우기 좋은 강아지', url: 'https://www.genrank.com/ko-kr/q/apt' }], week: '2026-12-20' }

test('품종의 머리: 꼽은 답 수, AI의 말 한 줄, 덜 말해진 "다만" 둘, 원본 링크와 측정 주', () => {
  const html = breedHead('푸들', talk, headOpts)
  assert.match(html, /AI 6곳이 4주 동안 답 144편 중 93편에서 꼽음/)
  assert.match(html, /털이 덜 빠져 초보자에게 맞습니다/)
  assert.match(html, /Gemini · 12월 20일 측정/)
  assert.match(html, /href="https:\/\/www\.genrank\.com\/ko-kr\/q\/apt"/)
  assert.match(html, /출처: <a [^>]*>GenRank\.com<\/a>/)
  assert.match(html, /꼽은 답 93편 중 40편/)
  assert.match(html, /꼽은 답 93편 중 35편/)
  assert.match(html, /4주 안에서 이번 주에 처음 나옴/)
  assert.doesNotMatch(html, /불안해할/)   // 셋째(4편)는 품종 쪽에서
  assert.doesNotMatch(html, /중 0편/)
  assert.ok(html.indexOf('짖음이 있습니다') < html.indexOf('미용 비용'))   // 많이 말해진 것부터(40편, 35편)
  assert.match(html, /data-copy="푸들에 대해 여쭙니다\./)
})

test('품종의 머리: 한 줄이 두 주제에 걸려도 "다만" 둘에 같은 문장을 두 번 쓰지 않는다', () => {
  const both = line({ caveat: true, text: '곱슬털이 엉키기 쉬워 정기 미용이 필요하고 털 관리가 듭니다', topics: ['미용', '털 빠짐'] })
  const other = line({ caveat: true, text: '털이 빠지는 시기에는 빗질을 자주 해 주어야 합니다', topics: ['털 빠짐'] })
  const html = breedHead('푸들', { ...talk, caveats: [{ topic: '미용', said: 3, lines: [both] }, { topic: '털 빠짐', said: 4, lines: [both, other] }] }, headOpts)
  assert.equal(html.split(both.text).length - 1, 1)
  assert.match(html, /빗질을 자주/)
})

test('머리의 "다만": 꼽은 답 3편 이상이 말한 주제 가운데 많이 말해진 것부터 둘. 없으면 가장 많이 말해진 것 하나. 품종 쪽은 많이 말해진 순으로 전부', () => {
  const c = (topic: BreedTalk['caveats'][number]['topic'], said: number) => ({ topic, said, lines: [line({ caveat: true, text: `${topic}에 대해 주의할 점을 말한 문장입니다 ${said}`, topics: [topic] })] })
  assert.equal(BUT_MIN, 3)
  assert.deepEqual(headCaveats({ ...talk, caveats: [c('크기', 1), c('비용', 2), c('짖음', 3), c('분리불안', 5), c('미용', 42)] }).map(x => x.topic), ['미용', '분리불안'])
  assert.deepEqual(saidCaveats({ ...talk, caveats: [c('크기', 1), c('미용', 42), { topic: '비용', said: 0, lines: [] }, c('짖음', 3)] }).map(x => x.topic), ['미용', '짖음', '크기'])
  assert.deepEqual(headCaveats({ ...talk, caveats: [c('크기', 1), c('건강', 2), c('운동량', 1)] }).map(x => x.topic), ['건강'])
  assert.deepEqual(headCaveats({ ...talk, caveats: [{ topic: '비용', said: 0, lines: [] }] }), [])
  const html = breedHead('푸들', { ...talk, caveats: [c('크기', 1), c('짖음', 3)] }, headOpts)
  assert.doesNotMatch(html, /크기에 대해/)
  assert.match(html, /꼽은 답 93편 중 3편/)
  assert.match(html, /data-copy="푸들에 대해 여쭙니다\.&#10;1\. 짖음은|data-copy="푸들에 대해 여쭙니다\.\n1\. 짖음은/)
})

test('품종의 머리: 답에 나오지 않은 품종은 그 사실을 적고 수를 지어내지 않는다', () => {
  const html = breedHead('진도견', { ...talk, recAnswers: 0, answers: 156, praise: [], caveats: [] }, headOpts)
  assert.match(html, /AI 답 156편에 이 품종은 나오지 않았습니다\. 아래는 보호소의 기록입니다/)
  assert.doesNotMatch(html, /꼽은 답|꼽음|data-copy/)
  assert.equal(absentLine(), 'AI 답에 이 품종은 나오지 않았습니다.')   // 답의 수를 모르면 수를 적지 않는다
  assert.match(breedHead('진도견', undefined, headOpts), /AI 답에 이 품종은 나오지 않았습니다/)
})

test('인용할 문장이 없는 품종의 머리: 그 품종이 나온 질문의 GenRank 원본을 잇는다. 문장이 있으면 적지 않는다', () => {
  const bare: BreedTalk = { ...talk, recAnswers: 2, praise: [], caveats: [], byQuestion: [
    { q: 'apt', text: '아파트에서 키우기 좋은 강아지', rec: 2, answers: 26, url: 'https://www.genrank.com/ko-kr/q/apt' },
    { q: 'many', text: '많이 키우는 품종', rec: 0, answers: 26, url: 'https://www.genrank.com/ko-kr/q/many' }] }
  const html = breedHead('푸숑', bare, headOpts)
  assert.match(html, /나온 질문: <a class="tap" href="https:\/\/www\.genrank\.com\/ko-kr\/q\/apt" target="_blank" rel="noopener">아파트에서 키우기 좋은 강아지<\/a><\/p>/)
  assert.doesNotMatch(html, /q\/many/)   // 한 편도 나오지 않은 질문은 잇지 않는다
  assert.equal(askedLine({ ...bare, byQuestion: [] }), '')
  assert.doesNotMatch(breedHead('푸들', { ...talk, byQuestion: bare.byQuestion }, headOpts), /나온 질문/)
})

test('물을 말: 주의점마다 한 줄', () => {
  const text = askText('푸들', ['미용', '분리불안'])
  assert.equal(text.split('\n').length, 4)
  assert.match(text, /1\. 미용은/)
  assert.match(text, /3\. 지금도 보호 중인가요/)
})

test('개 묶음: 기록된 개와 닮은 개를 가르고, 기준에 못 미치면 닮았다고 하지 않는다', () => {
  const a = dog({ id: '1', breed: 'q1' }), b = dog({ id: '2' }), c = dog({ id: '3' })
  const ranked = [{ dog: a, score: 1 }, { dog: b, score: 0.85 }, { dog: c, score: 0.5 }]
  const g = groupDogs([a, b, c], 'q1', ranked, 0.8)
  assert.deepEqual(g.recorded.map(d => d.id), ['1'])
  assert.deepEqual(g.alike.map(d => d.id), ['2'])
  // 믹스견이라고 했으면: 사진이 있을 때는 닮은 개만, 없을 때는 믹스견으로 기록된 개
  assert.deepEqual(groupDogs([a, b, c], 'mix', ranked, 0.8), { recorded: [], alike: [a, b], close: [] })
  assert.deepEqual(groupDogs([a, b, c], 'mix', null, 0.8), { recorded: [b, c], alike: [], close: [] })
  // 기준을 넘는 개가 없으면 가까운 순으로 여섯까지만, 0.3이 안 되는 개는 빼고 따로 낸다
  const far = [0.7, 0.6, 0.29].map((score, i) => ({ dog: { ...b, id: `far${i}` }, score }))
  assert.deepEqual(groupDogs([], 'q1', far, 0.8).close.map(d => d.id), ['far0', 'far1'])
  assert.deepEqual(groupDogs([], 'q1', [...far, { dog: b, score: 0.9 }], 0.8).close, [])
})

test('순서: 처음에는 공고 종료일이 이른 순, 지역을 고르면 가까운 순', () => {
  const far = dog({ id: 'far', end: '2026-12-25', org: '제주특별자치도', shelter: 'j' })
  const near = dog({ id: 'near', end: '2027-01-05', org: '경기도 양평군', shelter: 's1' })
  const noCoord = dog({ id: 'nc', end: '2027-01-09', org: '경기도 가평군', shelter: 'g' })
  const shelters = { s1: shelter(), j: shelter({ id: 'j', lat: 33.4, lng: 126.5 }), g: shelter({ id: 'g', lat: null, lng: null }) }
  const all = [near, far, noCoord]
  assert.deepEqual(orderDogs(all, shelters, null).map(d => d.id), ['far', 'near', 'nc'])
  const c = centers(all, shelters)
  assert.ok(Math.abs(c['경기도'].lat - 37.49) < 1e-9)
  assert.deepEqual(orderDogs(all, shelters, '경기도').map(d => d.id), ['near', 'far', 'nc'])   // 좌표가 없으면 같은 시도여도 거리를 모른다
  assert.match(dogRow(noCoord, shelters.g, { ...opts, lost: true }), /경기도 가평군[^<]*· 거리 모름/)
  assert.doesNotMatch(dogRow(noCoord, shelters.g, opts), /거리 모름/)
  assert.deepEqual(orderDogs(all, shelters, '제주특별자치도').map(d => d.id), ['far', 'near', 'nc'])
})

test('고른 순서: 공고가 곧 끝나는 순은 공고 중인 개부터, 나이 많은 순은 모르는 개를 맨 뒤에, 같으면 놓인 순서 그대로', () => {
  const a = dog({ id: 'a', start: '2026-12-20', end: '2027-01-05', born: 2020 })
  const b = dog({ id: 'b', start: '2026-12-01', end: '2026-12-11', born: null })   // 공고가 끝남
  const c = dog({ id: 'c', start: '2026-12-22', end: '2027-01-02', born: 2015 })
  const d = dog({ id: 'd', start: '2026-12-21', end: '2027-01-05', born: 2020 })
  const ids = (how: string) => sortDogs([a, b, c, d], how, '2026-12-30').map(x => x.id).join('')
  assert.equal(ids(''), 'abcd')
  assert.equal(ids('end'), 'cadb')
  assert.equal(ids('old'), 'cadb')
  assert.equal(ids('wait'), 'badc')
  assert.deepEqual(Object.keys(SORTS), ['end', 'old', 'wait'])
})

test('기억해 둔 개: 지금 상태, 목록에서 내려갔으면 공고 원문으로', () => {
  const kept = { id: '441417202602204', kind: '믹스견', org: '경기도 양평군' }
  assert.match(keptLine(kept, dog(), '2026-12-24'), /믹스견\(경기도 양평군\)<\/a>: 공고 9일 남음/)
  const gone = keptLine(kept, undefined, '2026-12-24')
  assert.match(gone, /오늘 목록에는 보이지 않습니다\. 공고 원문에서 확인해 주세요/)
  assert.match(gone, /publicDtl\.do\?desertionNo=441417202602204/)
})

test('사실 한 줄: 문장 속의 질문 글이 원본 링크가 되고, 문장에 없는 질문은 뒤에 붙는다', () => {
  const html = factHtml({ text: '‘많이 키우는 품종’에 대한 답 26편 중 24편이 믹스견을 품종으로 꼽았습니다.',
    links: [{ label: '많이 키우는 품종', url: 'https://www.genrank.com/ko-kr/q/a' }, { label: '훈련이 쉬운 품종', url: 'https://www.genrank.com/ko-kr/q/b' }] })
  assert.match(html, /^‘<a href="https:\/\/www\.genrank\.com\/ko-kr\/q\/a"[^>]*>많이 키우는 품종<\/a>’에 대한 답 26편 중 24편/)
  assert.match(html, /\(질문 원본: <a href="https:\/\/www\.genrank\.com\/ko-kr\/q\/b"[^>]*>훈련이 쉬운 품종<\/a>\)$/)
})

test('미리 그린 머리: 품종마다 하나, 믹스견은 늘 있다. 사진의 첫 선택은 AI가 꼽은 답이 있는 품종', () => {
  const site = {
    breeds: [{ key: 'q1', ko: '푸들', en: 'poodle', names: [] }, { key: 'q2', ko: '풍산개', en: 'Pungsan', names: [] }],
    talk: { q1: talk }, questions: headOpts.questions, fact: { text: '', links: [], week: '2026-12-20', bars: [] }, sample: null,
    stats: { notice: 1, protect: 0, mix: 0, fetchedAt: '2026-12-23T19:12:00.000Z', fixture: false, likeMin: 0.8 }, aiNote: '',
  }
  const file = buildHeads(site, '/base/', new Set(['q1']))
  assert.deepEqual(Object.keys(file.heads), ['q1', 'q2', 'mix'])
  assert.equal(file.heads.q1.rec, 93)
  assert.equal(file.heads.q2.rec, 0)
  assert.deepEqual([file.heads.q1.cand, file.heads.q2.cand, buildHeads(site, '/base/').heads.q2.cand], [true, false, true])   // 후보를 모르는 빌드에서는 가르지 않는다
  assert.match(file.heads.q1.html, /href="\/base\/breed\/q1\/"[^>]*>푸들의 주의점 주제 전부와 질문별 수 보기/)
  assert.doesNotMatch(file.heads.q2.html, /\/breed\//)   // 답이 없는 품종의 머리에는 "주의점 전부 보기"가 없다
  assert.deepEqual(file.heads.q1.fresh, ['미용'])
  const none = new Set<string | null>()
  assert.equal(firstPick([['q2', 0.5], ['q1', 0.3], ['zz', 0.1]], file.heads, none), 'q1')
  assert.equal(firstPick([['q2', 0.9], ['q1', 0.05]], file.heads, none), 'q2')   // 첫째가 뚜렷하면 답에 나오지 않은 품종이어도 첫째다
  assert.equal(firstPick([['q2', 0.5], ['mix', 0.3]], file.heads, none), 'q2')
  assert.equal(firstPick([['zz', 0.5]], file.heads, none), 'zz')
  // 꼽은 답도 있고 오늘 기록된 개도 있는 첫 품종이 먼저다(꼽은 답만 있고 0마리인 품종으로 시작하지 않는다)
  const both = { ...file.heads, q3: { ...file.heads.q1, ko: '포르투갈 워터 도그', rec: 4 } }
  assert.equal(firstPick([['q3', 0.5], ['q1', 0.3], ['q2', 0.1]], both, new Set(['q1', 'q2'])), 'q1')
  assert.equal(firstPick([['q3', 0.5], ['q2', 0.3]], both, new Set(['q2'])), 'q3')
})

test('화면에 내는 품종 이름: 끝의 괄호 설명을 뺀다. 이름을 잇지는 않는다', () => {
  assert.equal(shownName('포인터 (개)'), '포인터')
  assert.equal(shownName('빠삐용(콘티넨탈 토이 스파니엘)'), '빠삐용')
  assert.equal(shownName('시추'), '시추')
  assert.equal(shownName('(이름 없음)'), '(이름 없음)')
  const site = siteOf({ breeds: [{ key: 'q1', ko: '포인터 (개)', en: 'Pointer', names: ['포인터'] }, { key: 'q2', ko: '파피용', en: null, names: [] }], talk: {} })
  assert.deepEqual(site.breeds.map(b => b.ko), ['포인터', '파피용'])
  assert.deepEqual(site.breeds[0].names, ['포인터'])
})

test('다시 왔을 때의 지난번 사진 줄: 지금 닮은 개의 수와 그 뒤 새로 들어온 수. 자료가 그때와 같아 셀 수 없으면 뒤의 수를 적지 않는다', () => {
  assert.equal(photoAgain(1080, 5), '지난번 사진과 닮은 강아지 1,080마리 · 그 뒤 새로 들어온 5마리')
  assert.equal(photoAgain(80, 0), '지난번 사진과 닮은 강아지 80마리 · 그 뒤 새로 들어온 0마리')
  assert.equal(photoAgain(80, null), '지난번 사진과 닮은 강아지 80마리')
})

test('낱말은 하나: 어느 품종이든 "꼽음"으로 적는다. 믹스견에는 어느 질문의 답이 많은지 한 줄을 더한다', () => {
  const mix: BreedTalk = { ...talk, breed: 'mix', recAnswers: 32, answers: 156, byQuestion: [
    { q: 'apt', text: '아파트에서 키우기 좋은 강아지', rec: 2, answers: 26, url: 'https://www.genrank.com/ko-kr/q/apt' },
    { q: 'many', text: '국내에서 많이 키우는 강아지 품종 순위 알려줘', rec: 24, answers: 26, url: 'https://www.genrank.com/ko-kr/q/many' }] }
  assert.equal(countLine(mix), 'AI 6곳이 4주 동안 답 156편 중 32편에서 꼽음')
  assert.equal(countLine(talk), 'AI 6곳이 4주 동안 답 144편 중 93편에서 꼽음')
  const html = breedHead('믹스견', mix, headOpts)
  assert.match(html, /32편 가운데 24편은 ‘<a [^>]*q\/many[^>]*>국내에서 많이 키우는 강아지 품종 순위 알려줘<\/a>’에 대한 답입니다/)
  assert.match(html, /꼽은 답 32편 중 40편|꼽은 답 32편 중/)
  assert.doesNotMatch(html + breedHead('푸들', talk, headOpts), /권한 답|권함|권하/)
  assert.doesNotMatch(breedHead('푸들', talk, headOpts), /가운데 \d+편은/)
})

test('수는 쉼표를 한 가지로', () => {
  assert.equal(num(2976), '2,976')
  assert.equal(num(79), '79')
})

test('개 한 줄: 연중무휴는 휴무라고 하지 않고, 달력 단추가 없는 줄의 펼침 제목에는 달력이 없다', () => {
  assert.match(dogRow(dog(), shelter({ closedDays: '연중무휴' }), opts), /18:00 · 연중무휴</)
  assert.doesNotMatch(dogRow(dog(), shelter({ closedDays: '연중무휴' }), opts), /휴무 연중무휴/)
  assert.match(dogRow(dog(), shelter({ closedDays: '토요일+일요일' }), opts), /휴무 토요일, 일요일</)
  assert.match(dogRow(dog(), shelter(), opts), /<summary>길찾기 · 달력 · 공유 · 특징</)
  assert.match(dogRow(dog({ state: 'protect' }), shelter(), opts), /<summary>길찾기 · 공유 · 특징</)
  assert.match(dogRow(dog({ state: 'protect' }), undefined, opts), /<summary>공유 · 특징</)
})

test('이 개에 대해 물을 말: 유기번호와 보호소 이름이 들어 있고, 전화 단추 옆에 단추가 있다', () => {
  const text = askDog(dog(), shelter())
  assert.match(text, /양평군유기동물보호소/)
  assert.match(text, /유기번호 441417202602204/)
  assert.match(text, /1월 2일/)   // 공고 중이면 공고가 끝나는 날을 묻는다
  assert.doesNotMatch(askDog(dog({ state: 'protect' }), shelter()), /공고가 끝나는/)
  assert.match(dogRow(dog(), shelter(), opts), /data-copy="[^"]*유기번호 441417202602204[^"]*"[^>]*>물을 말</)
  const row = dogRow(dog(), shelter(), opts)
  assert.ok(row.indexOf('>물을 말<') < row.indexOf('<details') && row.includes('확인 번호 441417202602204</p>'))
})

test('더 보기 단추: 한 번에 몇 마리를 더 보이고 몇 마리가 남았는지 적는다', () => {
  assert.equal(moreLabel(2976, 18, 12), '12마리 더 보기 · 2,958마리 남음')
  assert.equal(moreLabel(10, 6, 12), '4마리 더 보기')
  assert.equal(moreLabel(6, 6, 12), '')
})

test('주의점을 찾은 수: 답과 구절의 단위를 가르고, 구절 수가 없으면 줄 수로 적는다', () => {
  assert.equal(foundLine(39, 44, 3, true), '답 39편에서 구절 44개를 찾았습니다. 그중 3개입니다.')
  assert.equal(foundLine(39, 44, 3, false), '답 39편에서 44줄을 찾았습니다. 그중 3줄입니다.')
  assert.equal(foundLine(2, 2, 2, false), '')   // 다 실었으면 적지 않는다
})

test('표에서 온 줄은 따옴표 없이 "표의 칸"이라고 밝힌다', () => {
  const cell = quote({ ...line({ text: '헛짖음 적음 · 정기 미용 필수' }), table: true } as TalkLine, headOpts.questions)
  assert.match(cell, /^<span class="cell">표의 칸: 헛짖음 적음 · 정기 미용 필수<\/span>/)
  assert.doesNotMatch(cell, /<q>/)
  assert.match(quote(line(), headOpts.questions), /^<q>/)
})

test('내 사진과 나란히 놓는 줄은 사진을 위에, 글을 아래에 둔다(글이 좁은 칸에서 꺾이지 않게)', () => {
  assert.match(dogRow(dog(), shelter(), { ...opts, mine: 'blob:x' }), /<li class="dog dog-pair"/)
  assert.match(dogRow(dog(), shelter(), opts), /<li class="dog"/)
})

test('개 한 줄의 상태는 짧은 꼬리표로: 보호 중 / 공고 N일 남음. 뜻풀이는 목록 위에 한 번', () => {
  assert.deepEqual(statusTag(dog({ state: 'protect', end: '2026-12-01' }), '2026-12-24'), ['보호 중', '공고 12월 1일 끝남'])
  assert.deepEqual(statusTag(dog(), '2026-12-24'), ['공고 9일 남음', '공고 1월 2일까지'])
  assert.deepEqual(statusTag(dog({ end: '2026-12-24' }), '2026-12-24'), ['공고 오늘까지', '공고 12월 24일까지'])
  assert.deepEqual(statusTag(dog({ end: '2026-12-20' }), '2026-12-24'), ['공고 종료일 지남', '공고 12월 20일까지 · 보호소에 확인해 주세요'])
  const row = dogRow(dog({ state: 'protect', end: '2026-12-01' }), shelter(), opts)
  assert.match(row, /<p class="dog-top small"><span>공고 12월 1일 끝남<\/span><span class="tag">보호 중<\/span><\/p>/)
  assert.doesNotMatch(row, /입양은 보호소에 문의/)   // 줄마다 되풀이하지 않는다
  assert.match(statusNote, /“보호 중”은 공고 기간이 끝나 보호소에서 지내는 강아지입니다. 입양은 보호소에 문의해 주세요/)
})

test('대표 문장은 글 문장을 먼저 고르고, 표의 칸은 글 문장이 없을 때만', () => {
  const cell = { ...line({ text: '속털이 없는 단일모, 온순함 · 털 빠짐이 매우 적음' }), table: true } as TalkLine
  const prose = line({ week: '2026-12-06', text: '말티즈는 털 빠짐이 적어 실내에서 키우기 좋은 품종으로 꼽힙니다' })
  assert.equal(pickLine([cell, prose])?.text, prose.text)   // 지난 주의 글 문장이 새 주의 표의 칸보다 먼저
  assert.equal(pickLine([cell])?.text, cell.text)
  // 이름표로 시작하거나 비율을 적은 토막은 지난 주의 온전한 문장보다 뒤로
  for (const text of ['알레르기: 가족 중 알레르기가 있다면 먼저 만나 보세요', '포메라니안 (12.8%) – 풍성한 털로 꾸준히 사랑받는 견종입니다']) assert.equal(pickLine([line({ text }), prose])?.text, prose.text)
  assert.equal(pickLine([line({ text: '푸들 (12.8%) – 꾸준히 사랑받는 견종입니다 정말로' }), line({ text: '특징: 작고 동글동글한 체구에 풍성한 털을 가진 여우 상 외모의 소형견입니다.' })])?.text.slice(0, 3), '특징:')
})

test('운영 시각: 줄에 적고, 지금 전화를 받지 않을 수 있는지 한국 시각으로 가른다', () => {
  assert.match(hoursLine(shelter({ closedDays: '토요일+일요일' })), />평일 운영 09:00~18:00 · 휴무 토요일, 일요일</)
  assert.equal(hoursLine(shelter({ open: null, close: null })), '')
  assert.equal(hoursLine(undefined), '')
  assert.doesNotMatch(hoursLine(shelter({ open: '00:00', close: '00:00', closedDays: '일요일' })), /00:00/)   // 뜻을 알 수 없는 시각은 적지 않는다
  const at = (t: string) => Date.parse(`${t}:00+09:00`)
  const closed = (t: string, off = '', open = '09:00', close = '18:00') => maybeClosed(open, close, off, at(t))
  assert.equal(closed('2026-12-29T09:00'), false)   // 화요일
  assert.equal(closed('2026-12-29T08:59'), true)
  assert.equal(closed('2026-12-29T18:00'), true)
  assert.equal(closed('2026-12-28T10:00', '월요일'), true)
  assert.equal(closed('2026-12-27T10:00'), true)   // 일요일: 자료의 시각은 평일의 것이다
  assert.equal(closed('2026-12-27T10:00', '연중무휴'), false)
  assert.equal(closed('2026-12-29T03:00', '', '', ''), false)   // 시각을 모르면 말하지 않는다
  assert.equal(closed('2026-12-29T23:59', '', '00:00', '24:00'), false)
})

test('개 한 줄은 공고 쪽지 모양: 맨 위에 공고 줄과 상태 도장, 본문, 절취선 아래에 단추', () => {
  const row = dogRow(dog(), shelter(), opts)
  const at = (s: string) => { const i = row.indexOf(s); assert.ok(i >= 0, s); return i }
  assert.ok(at('<p class="dog-top small"><span>공고 1월 2일까지</span><span class="tag">공고 9일 남음</span></p>') < at('<div class="dog-body">'))
  assert.ok(at('<div class="dog-body">') < at('<div class="dog-cut">'))
  assert.ok(at('<div class="dog-cut">') < at('보호소 전화') && at('<div class="dog-cut">') < at('data-keep='))
  assert.ok(at('<div class="dog-cut">') > at('class="dog-name"'))
})

test('가장 앞의 한 마리는 크게: 내 사진이 있으면 두 사진을 나란히, 없으면 한 장', () => {
  assert.match(dogRow(dog(), shelter(), { ...opts, big: true }), /<li class="dog dog-big"/)
  assert.match(dogRow(dog(), shelter(), { ...opts, big: true, mine: 'blob:x' }), /<li class="dog dog-big dog-pair"/)
  assert.doesNotMatch(dogRow(dog(), shelter(), opts), /dog-big/)
})

test('공유할 글: 지역과 품종, 공고 날짜. 단추는 펼침 안에 있고 그 품종의 결과 주소를 가리킨다', () => {
  assert.equal(shareText(dog(), '2026-12-24'), '경기도 양평군 보호소의 믹스견, 공고 1월 2일까지')
  assert.equal(shareText(dog({ state: 'protect', end: '2026-12-01' }), '2026-12-24'), '경기도 양평군 보호소의 믹스견, 공고 12월 1일 끝남')
  assert.match(dogRow(dog(), shelter(), opts), /<button class="btn" type="button" data-share="경기도 양평군 보호소의 믹스견, 공고 1월 2일까지" data-b="mix" data-d="441417202602204">공유<\/button>/)
})

test('품종 칩: 10편 이상 나온 품종을 답이 많은 순으로, 이름과 수. 품종 쪽은 답이 1편 이상이거나 오늘 기록된 개가 있는 품종 전부', () => {
  const t2 = (breed: string, rec: number): BreedTalk => ({ ...talk, breed, recAnswers: rec })
  const site = {
    breeds: [{ key: 'q1', ko: '푸들', en: 'poodle', names: [] }, { key: 'q2', ko: '풍산개', en: null, names: [] }, { key: 'q3', ko: '시추', en: 'Shih Tzu', names: [] }, { key: 'q4', ko: '아키타', en: null, names: [] }, { key: 'mix', ko: '믹스견', en: null, names: [] }],
    talk: { q1: t2('q1', 93), q2: t2('q2', 4), q3: t2('q3', 1432), mix: t2('mix', 32) }, questions: headOpts.questions, fact: { text: '', links: [], week: '2026-12-20', bars: [] }, sample: null,
    stats: { notice: 1, protect: 0, mix: 0, fetchedAt: '2026-12-23T19:12:00.000Z', fixture: false, likeMin: 0.8 }, aiNote: '',
  }
  const chips = breedChips(site, '/base/')
  assert.deepEqual([...chips.matchAll(/data-pick="([^"]+)"/g)].map(m => m[1]), ['q3', 'q1', 'mix'])
  assert.match(chips, /<a class="chip" href="\/base\/breed\/q1\/" data-pick="q1"><span class="chip-box"><b>푸들<\/b> <span class="small">93편<\/span><span class="chip-on small">고름<\/span><\/span><\/a>/)
  assert.match(chips, /<b>시추<\/b> <span class="small">1,432편<\/span>/)
  // 칩의 조건(10편)과 품종 쪽의 조건(답 1편 이상이거나 오늘 기록된 개 1마리 이상)은 따로다
  const q5 = { key: 'q5', ko: '시바견', en: null, names: [] }
  const more = { ...site, breeds: [...site.breeds, q5], talk: { ...site.talk, q5: t2('q5', 0) } }
  const recorded = recordedOf([dog({ breed: 'q5' }), dog({ breed: null })])
  assert.deepEqual(chipBreeds(more).map(b => b.key), ['q1', 'q3', 'mix'])
  assert.deepEqual(pageBreeds(more, recorded).map(b => b.key), ['q1', 'q2', 'q3', 'mix', 'q5'])   // q4는 답도 개도 없다
  assert.deepEqual(pageBreeds(more, new Set()).map(b => b.key), ['q1', 'q2', 'q3', 'mix'])
  // 나머지 품종은 대화 상자의 목록에(가나다순). 쪽이 있으면 그 쪽으로 가는 링크, 없으면 단추. 답이 없으면 수를 적지 않는다
  const rest = otherBreeds(more, '/base/', recorded)
  assert.deepEqual([...rest.matchAll(/data-pick="([^"]+)"/g)].map(m => m[1]), ['mix', 'q5', 'q3', 'q4', 'q1', 'q2'])
  // 칩에 있는 품종은 처음에 숨어 있고, 이름으로 찾으면 나온다
  assert.deepEqual([...rest.matchAll(/data-name="([^"|]+)[^"]*" data-top hidden/g)].map(m => m[1]), ['믹스견', '시추', '푸들'])
  assert.match(rest, /<li data-name="풍산개"><a class="btn pick-row" href="\/base\/breed\/q2\/" data-pick="q2">풍산개 <span class="small soft">4편<\/span><\/a><\/li>/)
  assert.match(rest, /<li data-name="시바견"><a class="btn pick-row" href="\/base\/breed\/q5\/" data-pick="q5">시바견<\/a><\/li>/)
  assert.match(rest, /<li data-name="아키타"><button class="btn pick-row" type="button" data-pick="q4">아키타<\/button><\/li>/)
  // 미리 그린 머리의 "주의점 전부 보기"도 쪽이 있는 품종에만
  assert.match(buildHeads(more, '/base/', undefined, recorded).heads.q2.html, /href="\/base\/breed\/q2\/"/)
})

test('빈 결과: 왜 비었는지와 바로 갈 곳(믹스견 보기, 다른 품종 고르기)', () => {
  const html = emptyGroup('오늘 받은 공고 3,446마리 가운데 품종이 풍산개로 적힌 강아지가 없습니다.', true)
  assert.match(html, /품종이 풍산개로 적힌 강아지가 없습니다/)
  assert.match(html, /<button class="btn" type="button" data-pick="mix">믹스견 보기<\/button>/)
  assert.match(html, /<button class="btn" type="button" data-other>다른 품종 고르기<\/button>/)
  assert.match(emptyGroup('없습니다', true, true), /<div class="btn-row mt-8"><button class="btn" type="button" data-all-sizes>체중 모두 보기</)
  assert.doesNotMatch(emptyGroup('없습니다', false), /data-all-sizes|data-pick="mix"/)   // 믹스견을 보는 중이면 믹스견으로 보내지 않는다
})

test('“다만”은 꼬리표로, 말한 답의 수에는 형광 표시(면)', () => {
  const html = breedHead('푸들', talk, headOpts)
  assert.match(html, /<p class="but-h"><span class="tag">다만<\/span> <span class="small soft">돌볼 때 주의할 점<\/span><\/p>/)   // 풀이는 꼬리표 옆에 한 번
  assert.equal(html.split('돌볼 때 주의할 점').length - 1, 1)
  assert.match(html, /<mark class="hl small">꼽은 답 93편 중 \d+편<\/mark>/)
})

test('결과의 묶음 순서: 사진으로 찾았으면 닮은 개가 먼저, 품종만 골랐으면 기록된 개가 먼저', () => {
  assert.equal(inOrder(true, '<기록>', '<닮음>'), '<닮음><기록>')
  assert.equal(inOrder(false, '<기록>', '<닮음>'), '<기록><닮음>')
})

test('GenRank 주간 자료가 늦을 때: 가장 새 측정 주가 오늘보다 9일 넘게 앞이면 마지막 측정 주와 함께 알린다', () => {
  assert.equal(lateWeek('2026-12-20', '2026-12-24'), '')
  assert.equal(lateWeek('2026-12-20', '2026-12-29'), '')   // 9일째까지는 알리지 않는다
  assert.equal(lateWeek('2026-12-20', '2026-12-30'), '이번 주 GenRank 측정을 아직 받지 못했습니다. 마지막 측정 주: 12월 20일')
})

test('기억해 둔 개 막대의 글', () => {
  assert.equal(savedLabel(2), '기억해 둔 강아지 2마리')
})

test('개 한 마리에 바로 할 일: 보호소 전화와 기억해 두기. 견본과 개 한 줄이 같은 단추를 쓴다', () => {
  const acts = dogActs(dog(), shelter())
  assert.match(acts, /<a class="btn" href="tel:0310000000" aria-label="보호소 전화: 믹스견, 양평군유기동물보호소, 확인 번호 끝 2204">보호소 전화<\/a><button [^>]*data-copy=[^>]*>물을 말<\/button><button class="btn" type="button" data-keep="441417202602204"[^>]*aria-pressed="false" aria-label="기억해 두기: 믹스견, 경기도 양평군">기억해 두기<\/button>/)
  assert.match(dogActs(dog(), shelter({ tel: '' })), /공고에서 전화 확인/)
  assert.ok(dogRow(dog(), shelter(), opts).includes(acts))
})

test('가장 많이 나온 질문: 품종 표의 답 수를 그 질문의 원본에 잇는다. 꼽은 답이 없으면 없다', () => {
  const q = (slug: string, rec: number) => ({ q: slug, text: slug, rec, answers: 26, url: 'https://www.genrank.com/ko-kr/q/' + slug })
  assert.equal(topQuestion({ ...talk, byQuestion: [q('a', 3), q('b', 24), q('c', 0)] })?.q, 'b')
  assert.equal(topQuestion({ ...talk, byQuestion: [q('a', 0)] }), undefined)
})

test('사실 한 줄: 링크가 셋 이상이어도 문장 속의 질문마다 원본을 잇는다', () => {
  const links = ['아파트에서 키우기 좋은 강아지', '훈련이 가장 쉬운 강아지 품종은?', '국내에서 많이 키우는 강아지 품종 순위 알려줘'].map((label, i) => ({ label, url: 'https://www.genrank.com/ko-kr/q/q' + i }))
  const html = factHtml({ text: links.map(l => `‘${l.label}’`).join(', ') + '에 대한 답 78편 중 60편이 푸들을 권했고, 오늘 보호소에는 푸들 79마리가 있습니다.', links })
  assert.equal(html.split('<a ').length - 1, 3)
  assert.match(html, /‘<a href="https:\/\/www\.genrank\.com\/ko-kr\/q\/q2"[^>]*>국내에서 많이 키우는 강아지 품종 순위 알려줘<\/a>’/)
  assert.doesNotMatch(html, /질문 원본:/)
})

test('품종 찾기: 이름의 일부, 첫소리, 영어, 다른 이름으로 찾는다', () => {
  assert.equal(initials('이탈리안 그레이'), 'ㅇㅌㄹㅇ ㄱㄹㅇ')
  const name = '이탈리안 그레이하운드|Italian Greyhound|이태리 그레이하운드'
  for (const q of ['', '그레이', '이탈리안그레이', 'ㅇㅌㄹㅇ', 'ㄱㄹㅇㅎㅇㄷ', 'greyhound', 'ITALIAN g', '이태리']) assert.ok(matchesBreed(name, q), q)
  assert.ok(!matchesBreed('스카이 테리어', 'ㅇㅌㄹㅇ'))   // 낱말 가운데서 시작하는 첫소리는 맞추지 않는다
  for (const q of ['푸들', 'ㅍㄷ', 'poodle']) assert.ok(!matchesBreed(name, q), q)
})

test('지금 체중으로 거르기: 경계는 위 칸에 들고, 체중을 모르는 개는 고른 칸에 넣지 않는다', () => {
  assert.deepEqual([9.9, 10, 25, null].map(kg => ['s', 'm', 'l', ''].map(size => fitsSize({ kg }, size))), [
    [true, false, false, true], [false, true, false, true], [false, false, true, true], [false, false, false, true]])
})

test('닮은 개 가운데 믹스견의 수를 한 줄로 말하고, 없으면 말하지 않는다', () => {
  assert.match(mixLine([{ breed: 'mix' }, { breed: 'q1' }, { breed: null }]), /이 가운데 1마리는 믹스견/)
  assert.match(mixLine([{ breed: 'mix' }]), /모두 믹스견/)
  assert.equal(mixLine([{ breed: 'q1' }]), '')
})
