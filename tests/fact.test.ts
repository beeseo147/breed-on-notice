import assert from 'node:assert/strict'
import test from 'node:test'
import { pickFact } from '../src/lib/fact.ts'
import { breedOf, buildBreeds } from '../src/lib/names.ts'
import { buildTalk, loadAnswers, type Answer } from '../src/lib/talk.ts'

const breeds = buildBreeds(['믹스견'], ['푸들', '말티즈'], [])   // 품종은 보호소가 적은 이름이나 위키데이터에서만 생긴다
const [poodle, maltese] = ['푸들', '말티즈'].map(name => breedOf(name, breeds)!)
const fixture = loadAnswers('tests/fixtures/genrank')

/** 질문 q에 답 count편. 앞의 mix편은 믹스견을, 나머지는 pick을 꼽는다 */
function answers(q: string, count: number, mix: number, pick = '푸들', model = 'openai/x'): Answer[] {
  return Array.from({ length: count }, (_, i) => ({ ...fixture[0], q, qText: q, qUrl: 'https://www.genrank.com/ko-kr/q/' + q, model,
    text: i < mix ? '믹스견을 꼽습니다.' : `${pick}을 꼽습니다.`, entities: i < mix ? ['믹스견', '믹스견'] : [pick] }))
}
const dogs = (n: number, key: string | null) => Array<string | null>(n).fill(key)

test('보호소의 믹스견, 믹스견을 가장 많이 꼽은 질문과 나머지 질문, 10편 이상 꼽은 다른 품종으로 기록된 개', () => {
  // 푸들 21편(10편 이상), 말티즈 9편(미만), 믹스견 A 2편·B 3편·C 0편. 같은 답의 믹스견은 한 번만 센다
  const rows = [...answers('A', 13, 2), ...answers('B', 12, 3, '말티즈', 'anthropic/y'), ...answers('C', 10, 0)]
  const old = { ...rows[0], q: 'old', week: '2026-11-22' }   // 4주 창 밖
  const shelter = [...dogs(1234, 'mix'), ...dogs(200, poodle), ...dogs(100, maltese), ...dogs(66, null)]
  const fact = pickFact([...rows, old], breeds, shelter)
  assert.equal(fact.text, '오늘 보호소의 강아지 1,600마리 가운데 믹스견은 1,234마리(77%)입니다.'
    + ' AI는 ‘B’의 답 12편 중 3편에서 믹스견을 꼽았고, 나머지 질문 2개의 답 23편 중에서는 2편에서 꼽았습니다.'
    + ' AI가 10편 이상 꼽은 다른 품종 1개로 기록된 강아지는 모두 합해 200마리(13%)입니다.')
  assert.equal(fact.week, fixture[0].week)
  assert.doesNotMatch(fact.text, /그래서|때문|탓|따라서|결과/)
  assert.deepEqual(fact.bars.map(b => [b.n, b.of, b.unit]), [[1234, 1600, '마리'], [3, 12, '편'], [2, 23, '편']])
  // 막대의 답 수를 더하면 4주 창의 답 전체다
  assert.equal(fact.bars[1].of + fact.bars[2].of, rows.length)
})

test('링크: 믹스견을 가장 많이 꼽은 질문. 같으면 먼저 나온 질문, 꼽은 답이 없으면 링크도 막대도 없다', () => {
  const of = (rows: Answer[]) => pickFact(rows, breeds, dogs(3, 'mix'))
  assert.deepEqual(of([...answers('A', 10, 1), ...answers('B', 4, 3), ...answers('D', 4, 3)]).links, [{ label: 'B', url: 'https://www.genrank.com/ko-kr/q/B' }])
  const none = of(answers('A', 3, 0))
  assert.deepEqual([none.links, none.bars.length], [[], 1])
  assert.match(none.text, /AI 답 3편 중 0편이 믹스견을 꼽았습니다/)
  const one = of(answers('A', 3, 2))   // 질문이 하나면 나머지는 없다
  assert.deepEqual([one.links.length, one.bars.length], [1, 2])
  assert.doesNotMatch(one.text, /나머지 질문/)
})

test('빈 자료면 없는 사실을 만들지 않는다. 보호소 자료가 없는 날에도 측정 주는 남긴다', () => {
  assert.deepEqual(pickFact([], breeds, dogs(3, 'mix')), { text: '', week: '', links: [], bars: [] })
  assert.deepEqual(pickFact(answers('A', 3, 1), breeds, []), { text: '', week: fixture[0].week, links: [], bars: [] })
})

test('고정 자료: 측정 주와 원본, 수는 품종 머리와 같은 셈', () => {
  const fact = pickFact(fixture, breeds, [...dogs(9, 'mix'), poodle])
  const mix = buildTalk(fixture, breeds).get('mix')!
  assert.equal(fact.week, '2026-12-20')
  assert.match(fact.text, /오늘 보호소의 강아지 10마리 가운데 믹스견은 9마리\(90%\)/)
  const answered = fact.bars.slice(1)
  assert.deepEqual([answered.reduce((n, b) => n + b.n, 0), answered.reduce((n, b) => n + b.of, 0)], [mix.recAnswers, mix.answers])
  for (const l of fact.links) assert.ok(fixture.some(a => a.qText === l.label && a.qUrl === l.url))
})

test('추천 항목의 성견·믹스견을 사실 한 줄과 품종 머리에서 똑같이 센다', () => {
  const name = '성격이 확인된 성견·믹스견'
  const catalog = buildBreeds([name], [], [])
  assert.equal(breedOf(name, catalog), 'mix')
  assert.equal(breedOf('성격이 확인된 성견·믹스 견', catalog), 'mix')
  const rows = [
    { ...fixture[0], text: name, entities: [name] },
    { ...fixture[0], text: '말티푸는 믹스견입니다.', entities: ['말티푸'] },
    { ...fixture[0], text: '믹스견은 부적합합니다.', entities: ['믹스견'] },
  ]
  const mix = buildTalk(rows, catalog).get('mix')!
  assert.deepEqual([mix.recAnswers, mix.byQuestion[0].rec], [1, 1])
  assert.match(pickFact(rows, catalog, ['mix']).text, /답 3편 중 1편에서 믹스견을/)
})
