import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { breedOf, buildBreeds } from '../src/lib/names.ts'
import { careFor, shelterTalk, AI_NOTE, buildTalk, loadAnswers, type Answer } from '../src/lib/talk.ts'

const fixture = loadAnswers('tests/fixtures/genrank')
const firstMonth = loadAnswers().filter(a => a.week >= '2026-11-29' && a.week <= '2026-12-20')
const breeds = buildBreeds(fixture.flatMap(a => a.entities), ['푸들', '믹스견'], JSON.parse(readFileSync('data/names.json', 'utf8')))
const catalog = buildBreeds(firstMonth.flatMap(a => a.entities), [], JSON.parse(readFileSync('data/names.json', 'utf8')))
const poodle = breedOf('푸들', breeds)!
const answer: Answer = {
  q: 'q', qText: '어떤 품종인가요?', qUrl: 'https://www.genrank.com/ko-kr/q/q',
  week: '2026-12-20', model: '네이버', text: '푸들은 영리합니다.', entities: ['토이 푸들', '푸들'],
}

test('질문 두 개의 답 12편에서 비숑을 권한 6+5편 중 미용 주의는 4편이다', () => {
  assert.equal(fixture.length, 12)
  const talk = buildTalk(fixture, breeds).get(breedOf('비숑 프리제', breeds)!)!
  assert.deepEqual([talk.answers, talk.recAnswers, talk.models], [12, 11, 5])
  assert.deepEqual(talk.byQuestion.map(q => [q.rec, q.answers]), [[6, 6], [5, 6]])
  // 아파트 질문의 Claude, ChatGPT, 구글 검색, 네이버 브리핑만 한 품종을 말한 줄에 미용 주의가 있다.
  const grooming = talk.caveats.find(c => c.topic === '미용')!
  assert.equal(grooming.said, 4)
  assert.equal(grooming.lines.every(l => l.q === 'dog-breeds-apartment-living-ko' && l.caveat), true)
  assert.ok(grooming.lines.every(l => !/[|*#]|https?:/.test(l.text)))
  assert.ok(talk.byQuestion.every(q => q.url === 'https://www.genrank.com/ko-kr/q/' + q.q))
})

test('비숑 제목 아래 푸들과 견주는 Gemini의 설명은 비숑에만 붙인다', () => {
  const gemini = firstMonth.find(a => a.week === '2026-12-20' && a.model === 'Gemini' && a.q === 'dogs-best-general')!
  const talk = buildTalk([gemini], catalog)
  const comparison = '특징: 푸들과 비슷하게 곱슬거리고 풍성한 털을 가졌으며, 털 빠짐이 적은 대표적인 견종입니다.'
  assert.ok(!talk.get(poodle)!.praise.some(l => l.text === comparison))
  const bichon = talk.get(breedOf('비숑 프리제', catalog)!)!
  assert.ok(bichon.praise.some(l => l.text === comparison))
  assert.equal(bichon.caveats.find(c => c.topic === '미용')?.said, 1)
})

test('단모종을 골든과 비교한 설명은 원래 제목인 래브라도에 붙인다', () => {
  const row = firstMonth.find(a => a.text.includes('단모종이라 골든 리트리버에 비해'))!
  const talk = buildTalk([row], catalog)
  const comparison = '장점: 단모종이라 골든 리트리버에 비해 털이 덜 날리는 편이고 튼튼합니다.'
  assert.ok(!talk.get(breedOf('골든 리트리버', catalog)!)!.praise.some(l => l.text === comparison))
  assert.ok(talk.get(breedOf('래브라도 리트리버', catalog)!)!.praise.some(l => l.text === comparison))
})

test('번호와 굵은 품종 제목을 이어받되 다른 제목과 답에서는 멈춘다', () => {
  const text = [
    '1. 푸들', '매일 빗질이 필요해요.',
    '**비숑 프리제**', '푸들처럼 미용이 필요해요.',
    '**3. 푸들**', '비숑 프리제보다 운동이 더 필요해요.',
    '## 공통 사항', '건강에 유의하세요.',
    '### 비숑 프리제', '푸들과 달리 털 관리가 필요해요.',
  ].join('\n')
  const entities = ['푸들', '비숑 프리제']
  const talk = buildTalk([{ ...answer, text, entities }, { ...answer, text: '푸들처럼 훈련이 필요해요.', entities }], breeds)
  assert.deepEqual(talk.get(poodle)!.caveats.map(c => c.topic), ['미용', '운동량'])
  const bichon = talk.get(breedOf('비숑 프리제', breeds)!)!
  assert.deepEqual(bichon.caveats.map(c => [c.topic, c.said, c.lines.length]), [['미용', 1, 2]])
})

test('일반 제목의 “시 추가”와 여러 품종을 견주는 예를 한 품종의 말로 붙이지 않는다', () => {
  const text = [
    '### 품종 선택 시 추가 고려사항', '충분한 산책이 필요합니다.',
    '푸들, 비숑, 슈나우저처럼 털이 계속 자라는 품종은 미용해야 합니다.',
    '**푸들은 영리합니다.**', '보호자 교육이 필요합니다.',
  ].join('\n')
  const talk = buildTalk([{ ...answer, text, entities: ['푸들', '시추', '슈나우저'] }], catalog)
  assert.deepEqual(talk.get(breedOf('시추', catalog)!)!.caveats, [])
  assert.deepEqual(talk.get(poodle)!.caveats, [])
  assert.deepEqual(talk.get(poodle)!.praise.map(l => l.text), ['푸들은 영리합니다.'])
})

test('제목 다음 빈 줄과 설명 항목을 지나도 품종을 기억하고 목록 뒤의 일반 문단은 뺀다', () => {
  const text = [
    '### 1. 푸들 (Poodle)', '', '* **특징 및 장점:**', ' * 영리하고 활발해요.',
    '* **주의할 점:**', ' * 털이 쉽게 엉킵니다.', '',
    '어디에서 키우시나요? 산책 시간에 따라 추천해 드릴 수 있는 품종이 달라요.',
    '1. 말티즈', '2. 푸들', '', '이 순위는 조사마다 다릅니다.',
  ].join('\n')
  const { praise, caveats } = buildTalk([{ ...answer, text }], breeds).get(poodle)!
  assert.deepEqual(praise.map(l => l.text), ['영리하고 활발해요.'])
  assert.deepEqual(caveats.map(c => [c.topic, c.lines[0].text]), [['미용', '털이 쉽게 엉킵니다.']])
})

test('운동 신경이 좋다는 말과 운동을 시켜야 한다는 말을 구분한다', () => {
  const text = '### 푸들\n운동 신경과 학습 능력이 뛰어납니다.\n에너지가 넘쳐서 충분히 놀아주고 운동시켜야 합니다.'
  const { praise, caveats } = buildTalk([{ ...answer, text }], breeds).get(poodle)!
  assert.deepEqual(praise.map(l => l.text), ['운동 신경과 학습 능력이 뛰어납니다.'])
  assert.deepEqual(caveats.map(c => c.topic), ['운동량'])
})

test('품종 아래 목록은 빈 줄을 건너 이어지고 한 답의 운동량 두 구절은 한 편이다', () => {
  const row = firstMonth.find(a => a.text.includes('단, 운동량이 매우 많아 초보자에게는'))!
  const border = buildTalk([row], catalog).get(breedOf('보더 콜리', catalog)!)!
  const exercise = border.caveats.find(c => c.topic === '운동량')!
  assert.equal(exercise.said, 1)
  assert.equal(exercise.lines.length, 2)
  assert.ok(exercise.lines.some(l => l.text === '단, 운동량이 매우 많아 초보자에게는 난이도가 높을 수 있음.'))
})

test('견주는 대상만 있는 줄의 비추천을 추천 항목 하나에 돌리지 않는다', () => {
  const talk = buildTalk([{ ...answer, text: '푸들과 달리 이 품종은 추천하지 않습니다.' }], breeds).get(poodle)!
  assert.deepEqual([talk.recAnswers, talk.praise, talk.caveats], [1, [], []])
})

test('보더 콜리의 활동량과 들여야 할 노력을 칭찬으로 싣지 않는다', () => {
  const rows = firstMonth.filter(a => /단, 활동량과 자극|많은 시간과 노력을 들여야/.test(a.text))
  const border = buildTalk(rows, catalog).get(breedOf('보더 콜리', catalog)!)!
  assert.equal(border.caveats.find(c => c.topic === '운동량')?.said, 2)
  assert.deepEqual(border.praise, [])
})

test('쉼표 뒤의 조건과 마침표까지 주의 문장을 통째로 싣고 같은 문장은 주제마다 한 번만 센다', () => {
  const warning = '다만 자주 미용해야 하고, 자극에 예민해 짖음 훈련이 필요할 수 있어요.'
  const text = '푸들은 영리해요. ' + warning + ' 매일 빗질이 필요하고, 정기 미용도 필수입니다.'
  const { caveats, praise } = buildTalk([{ ...answer, text }], breeds).get(poodle)!
  assert.deepEqual(praise, [])
  const grooming = caveats.find(c => c.topic === '미용')!
  assert.deepEqual(grooming.lines.map(l => l.text), [warning, '매일 빗질이 필요하고, 정기 미용도 필수입니다.'])
  assert.partialDeepStrictEqual(grooming, { said: 1, phrases: 2 })
  assert.equal(caveats.find(c => c.topic === '짖음')!.lines[0].text, warning)
  assert.ok(caveats.every(c => c.lines.every(l => !l.table)))
  const row = firstMonth.find(a => a.text.includes('자극이 많이 필요한 편이라'))!
  const border = buildTalk([row], catalog).get(breedOf('보더 콜리', catalog)!)!
  assert.equal(border.caveats.find(c => c.topic === '운동량')!.lines[0].text,
    '다만 에너지가 아주 높고 자극이 많이 필요한 편이라, 초보 보호자에게 꼭 가장 쉬운 선택은 아닙니다.')
})

test('같은 답의 여러 이름과 여러 줄은 한 편, 같은 곳의 서로 다른 답은 각각 센다', () => {
  const text = '- **푸들**은 털 빠짐이 적지만 빗질이 필요합니다.\n푸들은 정기 미용이 필요해요.\n푸들, 말티즈, 시추'
  const talk = buildTalk([{ ...answer, text }, answer], breeds).get(poodle)!
  assert.deepEqual([talk.recAnswers, talk.models, talk.byQuestion[0].rec], [2, 1, 2])
  assert.deepEqual(talk.caveats.map(c => [c.topic, c.said, c.lines.length]), [['미용', 1, 2]])
  assert.deepEqual(talk.praise.map(l => l.text), [answer.text])
  assert.deepEqual(talk.praise[0].topics, ['훈련'])
})

test('추천에 없는 말, 여러 품종을 나열한 줄, 부적합하다는 말만 있는 답을 구별한다', () => {
  const talk = buildTalk([
    { ...answer, entities: [], text: '푸들은 털 관리가 필요해요.' },
    { ...answer, text: '푸들은 이 집에 부적합합니다.' },
    { ...answer, text: '푸들·말티즈는 모두 미용이 필요합니다.' },
    { ...answer, text: '푸들은 추천하지 않습니다.' },
    { ...answer, text: '부적합' },
  ], breeds).get(poodle)!
  assert.deepEqual([talk.answers, talk.recAnswers, talk.praise, talk.caveats], [5, 1, [], []])
})

test('4주 중 가장 새 주에만 나온 주제를 고른다. 다섯째 주 자료로 빠진 주를 채우지 않는다', () => {
  const last = { ...answer, text: '푸들은 미용이 필요합니다.\n푸들은 분리불안에 주의하세요.' }
  const old = { ...answer, week: '2026-11-29', text: '푸들은 미용이 필요합니다.' }
  const stale = { ...answer, week: '2026-11-22', text: last.text }
  const talk = buildTalk([stale, old, last], breeds).get(poodle)!
  assert.equal(talk.answers, 2)
  assert.deepEqual(talk.caveats.map(c => [c.topic, c.said]), [['분리불안', 1], ['미용', 2]])
  assert.deepEqual(talk.newThisWeek, ['분리불안'])
  assert.deepEqual(buildTalk([old, answer], breeds).get(poodle)!.newThisWeek, [])
  assert.deepEqual(buildTalk([stale, old, last], breeds, 5).get(poodle)!.newThisWeek, [])
  assert.equal(buildTalk([old, last], breeds, 1).get(poodle)!.answers, 1)
  assert.equal(buildTalk([], breeds).get(poodle)!.answers, 0)
})

for (const [week, phrase, topic] of [
  ['2026-12-06', '털 빠짐이 상상 이상', '털 빠짐'],
  ['2026-12-13', '심심하면 짖거나 물건을 씹을 수 있으니', '짖음'],
] as const) {
  test(`사모예드의 ${topic}은 ${week} 답에도 있어 12월 20일이 처음이 아니다`, () => {
    const old = firstMonth.find(a => a.week === week && a.text.includes(phrase))
    assert.ok(old)
    const last = firstMonth.filter(a => a.week === '2026-12-20')
    const key = breedOf('사모예드', catalog)!
    assert.ok(buildTalk(last, catalog).get(key)!.newThisWeek.includes(topic))
    const talk = buildTalk([...last, old], catalog).get(key)!
    assert.ok(talk.caveats.some(c => c.topic === topic))
    assert.ok(!talk.newThisWeek.includes(topic))
  })
}

test('앞선 답의 비교 대상도 보되 서로 다른 답의 품종과 주제를 합치지 않는다', () => {
  const old = { ...answer, week: '2026-12-13', text: '푸들처럼 영리합니다.', entities: [] }
  const other = { ...old, text: '비숑 프리제는 미용이 쉽습니다.' }
  const last = { ...answer, text: '푸들은 훈련이 필요합니다. 미용도 필요합니다.' }
  assert.deepEqual(buildTalk([old, other, last], breeds).get(poodle)!.newThisWeek, ['미용'])
})

test('처음 받은 4주의 성공한 답 156편은 AI 8갈래를 6곳으로 묶어도 그대로 남는다', () => {
  assert.equal(firstMonth.length, 156)
  assert.equal(new Set(firstMonth.map(a => a.model)).size, 6)
  assert.match(AI_NOTE, /네이버.*구글/)
  for (const week of new Set(firstMonth.map(a => a.week))) {
    const json = readFileSync(`data/genrank/${week}.json`, 'utf8')
    assert.ok(!/"citations"\s*:|https?:\/\/|01[016789]-?\d{3,4}-?\d{4}/i.test(json), week)
  }
})

test('출처 제목은 빼고 원문의 숫자 범위는 유지하며 표에서 주의가 붙은 칸만 센다', () => {
  const text = '[2] 푸들은 어떻게 손질하나요?\n| **푸들** | 20~32kg | 털 빠짐이 적음 | 4~6주마다 미용 필수 |'
  const talk = buildTalk([{ ...answer, text }], breeds).get(poodle)!
  assert.deepEqual(talk.praise, [])
  assert.deepEqual(talk.caveats.map(c => c.topic), ['미용'])
  assert.equal(talk.caveats[0].lines[0].text, '4~6주마다 미용 필수')
  assert.deepEqual(talk.caveats[0].lines[0].topics, ['미용'])
  assert.equal(talk.caveats[0].lines[0].table, true)
})

test('한 품종 이름이 다른 이름의 뒷부분이어도 한 줄로 바르게 센다', () => {
  const collies = buildBreeds(['보더 콜리', '콜리'], [], JSON.parse(readFileSync('data/names.json', 'utf8')))
  const talk = buildTalk([{ ...answer, entities: ['보더 콜리', '콜리'], text: '보더콜리에게는 충분한 산책이 필요해요.' }], collies)
  assert.equal(talk.get(breedOf('보더 콜리', collies)!)!.caveats[0].said, 1)
  assert.deepEqual(talk.get(breedOf('콜리', collies)!)!.caveats, [])
})

test('이어지지 않은 품종을 함께 나열한 줄은 앞 품종의 주의점으로 돌리지 않는다', () => {
  const text = '푸들, 골든두들: 빗질에 신경 써야 합니다.'
  const talk = buildTalk([{ ...answer, text, entities: ['푸들', '골든두들'] }], breeds).get(poodle)!
  assert.equal(talk.recAnswers, 1)
  assert.deepEqual(talk.caveats, [])
})

test('답의 굵은 이름도 자모로 확인해 나열을 거르고 별점과 그림 기호는 싣지 않는다', () => {
  const text = '**몰티즈**는 작고 온순합니다.\n푸들과 몰티즈는 빗질이 필요합니다.\n푸들 | ★★★★☆ | 적합도 높음\n푸들은 영리합니다. ' + String.fromCodePoint(0x1f436)
  const talk = buildTalk([{ ...answer, text, entities: ['말티즈', '푸들'] }], breeds)
  assert.deepEqual(talk.get(breedOf('말티즈', breeds)!)!.praise.map(l => l.text), ['몰티즈는 작고 온순합니다.'])
  assert.deepEqual(talk.get(poodle)!.praise, [])
  assert.deepEqual(talk.get(poodle)!.caveats, [])
})

test('한 답에서 주의점 아홉 가지를 말해도 주제마다 한 편으로 센다', () => {
  const words = ['미용', '털 빠짐', '짖음', '분리불안', '운동량', '훈련', '건강', '크기', '비용']
  const text = words.map(word => '푸들 ' + word + ' 주의').join('\n')
  const talk = buildTalk([{ ...answer, text }], breeds).get(poodle)!
  assert.deepEqual(talk.caveats.map(c => [c.topic, c.said]), words.map(t => [t, 1]))
})

test('주의 낱말을 부정한 표현과 주의가 붙은 표현을 구별한다', () => {
  const text = '푸들은 미용이 필요하지 않습니다.\n푸들은 훈련이 어렵지 않지만 빗질이 필요해요.'
  const talk = buildTalk([{ ...answer, text }], breeds).get(poodle)!
  assert.deepEqual(talk.praise.map(l => l.text), ['푸들은 미용이 필요하지 않습니다.'])
  assert.deepEqual(talk.caveats.map(c => [c.topic, c.lines.length]), [['미용', 1]])
})

test('표의 일반 인용은 순위와 이름 칸을 빼고 수치와 설명 사이를 가른다', () => {
  const text = '| 3 | **믹스견** | 15.1% | 여러 품종이 섞였어요 |\n2위 | 푸들 | 20~32kg | 매우 적음 | 높음'
  const talk = buildTalk([{ ...answer, text, entities: ['푸들', '믹스견'] }], breeds)
  assert.equal(talk.get('mix')!.praise[0].text, '15.1% · 여러 품종이 섞였어요')
  assert.equal(talk.get('mix')!.praise[0].table, true)
  assert.equal(talk.get(poodle)!.praise[0].text, '20~32kg · 매우 적음 · 높음')
})

test('주제는 주의점과 같은 구절에서만 찾고 인용은 칸이나 문장 전체로 한다', () => {
  for (const mark of [',', '·', '/', '.', '!', '?']) {
    const text = '| 푸들 | 높은 지능, 헛짖음 적음' + mark + ' 정기 미용 필수 |'
    const { caveats } = buildTalk([{ ...answer, text }], breeds).get(poodle)!
    assert.deepEqual(caveats.map(c => [c.topic, c.lines[0].text]), [['미용', '높은 지능, 헛짖음 적음' + mark + ' 정기 미용 필수']], mark)
  }
  const text = '푸들은 3.5kg 이상이면 주의, 꾸준한 빗질이 필요해요.'
  const { caveats } = buildTalk([{ ...answer, text }], breeds).get(poodle)!
  assert.deepEqual(caveats.map(c => [c.topic, c.lines[0].text]).sort(),
    [['미용', text], ['크기', text]])
})

test('걱정이 적다는 구절은 주의 낱말이 붙어도 세지 않는다', () => {
  const text = ['헛짖음 부담 적음', '운동 부담 덜함', '비용 부담 없음', '질환 위험 낮음', '훈련이 쉬움',
    '훈련 이해도 빠름', '훈련이 쉬워요', '미용 부담이 덜합니다', '뛰어난 훈련성', '털 빠짐 부담이 비교적 적은 편입니다', '털 빠짐 최소화']
    .map(t => '푸들 | 다만 ' + t).join('\n')
  assert.deepEqual(buildTalk([{ ...answer, text }], breeds).get(poodle)!.caveats, [])
})

test('첫 4주에 제목 아래의 푸들 짖음을 포함하되 다른 구절의 털 빠짐과 래브라도 훈련은 뺀다', () => {
  const talk = buildTalk(firstMonth, catalog)
  const p = talk.get(poodle)!
  const lab = talk.get(breedOf('래브라도 리트리버', catalog)!)!
  assert.equal(p.recAnswers, 143)
  assert.equal(lab.recAnswers, 60)
  const barking = p.caveats.find(c => c.topic === '짖음')!
  assert.equal(barking.said, 3)
  assert.deepEqual(barking.lines.map(l => [l.week, l.model]), [
    ['2026-12-20', 'ChatGPT'], ['2026-12-06', '네이버'], ['2026-11-29', '네이버'],
  ])
  assert.equal(p.caveats.find(c => c.topic === '털 빠짐')?.said ?? 0, 0)
  assert.equal(lab.caveats.find(c => c.topic === '훈련')?.said ?? 0, 0)
  const mix = talk.get('mix')!
  assert.equal(mix.recAnswers, 32)
  assert.equal(mix.byQuestion.find(q => q.q === 'dog-breeds-apartment-living-ko')?.rec, 2)
})

test('다른 대상의 설명과 특유의 장점을 주의점으로 넘기지 않는다', () => {
  const text = [
    '중대형견은 털 관리가 필요합니다. 털 빠짐이 적은 푸들을 보세요.',
    '푸들 계열은 미용 비용이 들고, 리트리버 계열은 털갈이 시기에 브러싱이 필요합니다.',
    '푸들 특유의 지능과 친화력을 가지고 있습니다.',
    '푸들은 매일 운동시킬 수 있는 집에 잘 맞아요.',
    '푸들은 털이 잘 빠지지 않아 알레르기가 있는 가정에도 맞을 수 있습니다.',
    '푸들은 털이 빠지지 않고 자라서 털 관리가 필요하지만 빠짐은 적습니다.',
    '푸들은 털이 쉽게 엉켜 빗질이 필요합니다.',
  ].join('\n')
  const { caveats } = buildTalk([{ ...answer, text }], breeds).get(poodle)!
  assert.deepEqual(caveats.map(c => [c.topic, c.said, c.lines.length]), [['미용', 1, 2]])
})

test('훈련이 쉬운 것과 분리불안이 생기기 쉬운 것을 구별한다', () => {
  const text = '푸들 | 다만 훈련이 쉽고 적응이 빠름 | 분리불안이 생기기 쉽고 털이 잘 엉켜 빗질 필수'
  const { caveats } = buildTalk([{ ...answer, text }], breeds).get(poodle)!
  assert.deepEqual(caveats.map(c => c.topic), ['미용', '분리불안'])
})

test('분류에 쓰인 대형과 산책 중 목줄을 크기나 운동량에 대한 경고로 세지 않는다', () => {
  const text = '푸들 같은 대형 품종은 심장 질환에 주의합니다.\n푸들은 짖음이 잦아 산책 중 목줄 관리가 필요합니다.'
  const { caveats } = buildTalk([{ ...answer, text }], breeds).get(poodle)!
  assert.deepEqual(caveats.map(c => c.topic), ['건강', '짖음'])
})

test('앞 구절의 성향을 뒤 구절의 주의점으로 세지 않는다', () => {
  const text = '푸들 | 고집이 있거나 체력이 약한 편이라 짧은 산책이 중요해요 | 활동량이 많고 이중모 관리에 신경 써야 합니다'
  const { caveats } = buildTalk([{ ...answer, text }], breeds).get(poodle)!
  assert.deepEqual(caveats.map(c => [c.topic, c.lines.length]), [['운동량', 1]])
})

test('보호소를 말한 답을 질문마다 세고, 인용한 글의 제목 줄은 세지 않는다', () => {
  const a = (q: string, model: string, text: string) => ({ q, qText: q, qUrl: 'u/' + q, week: '2026-12-27', model, text, entities: [] })
  const t = shelterTalk([
    a('가족', 'Claude', '- **성견**을 보호소에서 만나 보세요. 산책도 해 보세요.'),
    a('가족', 'Gemini', '푸들이 좋아요.\n[1] 유기견 입양 후기'),
    a('훈련', 'ChatGPT', '보더 콜리입니다.'),
  ])
  assert.equal(t.said, 1)
  assert.equal(t.answers, 3)
  assert.deepEqual(t.byQuestion.map(q => [q.q, q.said, q.answers]), [['가족', 1, 2], ['훈련', 0, 1]])
  assert.deepEqual(t.lines.map(l => l.text), ['성견을 보호소에서 만나 보세요.'])
})

test('주제에 맞는 돌봄 질문을 고르고 고양이와 장례 질문은 고르지 않는다', () => {
  const care = careFor([{ slug: 'cat', text: '고양이 미용 잘하는 곳 추천해 줘' }, { slug: 'dog', text: '강아지 미용 잘하는 곳 추천해 줘' }])
  assert.equal(care['미용']?.url, 'https://www.genrank.com/ko-kr/q/dog')
  assert.equal(care['짖음'], undefined)
})

test('품종마다 답에 가장 많이 나온 GenRank 이름의 쪽을 잇는다', () => {
  const breeds = [{ key: 'q1', ko: '푸들', en: 'Poodle', names: ['푸들', '토이 푸들'] }]
  const a = (name: string, slug: string) => ({ q: 'q', qText: 'q', qUrl: 'u', week: '2026-12-27', model: 'Claude', text: '', entities: [name], slugs: [slug] })
  assert.equal(buildTalk([a('토이 푸들', '토이-푸들'), a('푸들', '푸들'), a('푸들', '푸들')], breeds).get('q1')?.page, 'https://www.genrank.com/ko-kr/e/' + encodeURIComponent('푸들'))
})
