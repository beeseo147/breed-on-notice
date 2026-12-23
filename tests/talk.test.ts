import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { breedOf, buildBreeds } from '../src/lib/names.ts'
import { AI_NOTE, buildTalk, loadAnswers, type Answer } from '../src/lib/talk.ts'

const fixture = loadAnswers('tests/fixtures/genrank')
const breeds = buildBreeds(fixture.flatMap(a => a.entities), ['푸들', '믹스견'], JSON.parse(readFileSync('data/names.json', 'utf8')))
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

test('빠진 주를 더 오래된 답으로 채우지 않고 최근 주에 처음 나온 주제를 가린다', () => {
  const last = { ...answer, text: '푸들은 미용이 필요합니다.\n푸들은 분리불안에 주의하세요.' }
  const old = { ...answer, week: '2026-11-29', text: '푸들은 미용이 필요합니다.' }
  const stale = { ...answer, week: '2026-11-22', text: last.text }
  const talk = buildTalk([stale, old, last], breeds).get(poodle)!
  assert.equal(talk.answers, 2)
  assert.deepEqual(talk.caveats.map(c => [c.topic, c.said]), [['분리불안', 1], ['미용', 2]])
  assert.deepEqual(talk.newThisWeek, ['분리불안'])
  assert.equal(buildTalk([old, last], breeds, 1).get(poodle)!.answers, 1)
  assert.equal(buildTalk([], breeds).get(poodle)!.answers, 0)
})

test('처음 받은 4주의 성공한 답 156편은 AI 8갈래를 6곳으로 묶어도 그대로 남는다', () => {
  const rows = loadAnswers().filter(a => a.week >= '2026-11-29' && a.week <= '2026-12-20')
  assert.equal(rows.length, 156)
  assert.equal(new Set(rows.map(a => a.model)).size, 6)
  assert.match(AI_NOTE, /네이버.*구글/)
  for (const week of new Set(rows.map(a => a.week))) {
    const json = readFileSync(`data/genrank/${week}.json`, 'utf8')
    assert.ok(!/"citations"\s*:|https?:\/\/|01[016789]-?\d{3,4}-?\d{4}/i.test(json), week)
  }
})

test('출처 제목은 빼고 원문의 숫자 범위는 유지하며 표에서 주의가 붙은 칸만 센다', () => {
  const text = '[2] 푸들은 어떻게 손질하나요?\n| **푸들** | 20~32kg | 털 빠짐이 적음 | 4~6주마다 미용 필수 |'
  const talk = buildTalk([{ ...answer, text }], breeds).get(poodle)!
  assert.deepEqual(talk.praise, [])
  assert.deepEqual(talk.caveats.map(c => c.topic), ['미용'])
  assert.equal(talk.caveats[0].lines[0].text, '푸들 20~32kg 털 빠짐이 적음 4~6주마다 미용 필수')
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
