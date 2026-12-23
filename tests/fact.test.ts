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

test('GenRank의 수와 보호소의 수를 한 문장에: 10편 이상 권한 품종으로 기록된 개, 믹스견, 믹스견을 꼽은 답', () => {
  // 푸들 11편(10편 이상), 말티즈 9편(미만), 믹스견 5편. 같은 답의 믹스견은 한 번만 센다
  const rows = [...answers('A', 13, 2), ...answers('B', 12, 3, '말티즈', 'anthropic/y')]
  const old = { ...rows[0], q: 'old', week: '2026-11-22' }   // 4주 창 밖
  const shelter = [...dogs(1234, 'mix'), ...dogs(200, poodle), ...dogs(100, maltese), ...dogs(66, null)]
  const fact = pickFact([...rows, old], breeds, shelter)
  assert.equal(fact.text, 'AI 2곳이 1주 동안 10편 이상 권한 품종 1개로 기록된 개는 오늘 보호소의 개 1,600마리 가운데 200마리(13%)입니다.'
    + ' 믹스견은 1,234마리(77%)이고, 답 25편 중 5편이 믹스견을 꼽았습니다.')
  assert.equal(fact.week, fixture[0].week)
  assert.doesNotMatch(fact.text, /그래서|때문|탓|따라서|결과/)
})

test('링크: 믹스견을 가장 많이 꼽은 질문과, 그 밖에서 답이 가장 많은 질문. 같으면 먼저 나온 질문', () => {
  const rows = [...answers('A', 10, 1), ...answers('B', 4, 3), ...answers('C', 10, 0), ...answers('D', 4, 3)]
  const links = (rows: Answer[]) => pickFact(rows, breeds, dogs(3, 'mix')).links.map(l => l.label)
  assert.deepEqual(links(rows), ['A', 'B'])
  assert.deepEqual(pickFact(rows, breeds, dogs(3, 'mix')).links[1], { label: 'B', url: 'https://www.genrank.com/ko-kr/q/B' })
  // 답이 가장 많은 질문이 믹스견을 가장 많이 꼽은 질문이면 그다음 질문을 잇는다(같은 링크를 두 번 두지 않는다)
  assert.deepEqual(links([...answers('A', 10, 5), ...answers('B', 4, 3)]), ['B', 'A'])
  // 믹스견을 꼽은 답이 없으면 그 링크는 없다. 질문이 하나면 하나만
  assert.deepEqual(links(answers('A', 3, 0)), ['A'])
  assert.deepEqual(links(answers('A', 3, 2)), ['A'])
})

test('빈 자료면 없는 사실을 만들지 않는다. 보호소 자료가 없는 날에도 측정 주는 남긴다', () => {
  assert.deepEqual(pickFact([], breeds, dogs(3, 'mix')), { text: '', week: '', links: [] })
  assert.deepEqual(pickFact(answers('A', 3, 1), breeds, []), { text: '', week: fixture[0].week, links: [] })
})

test('고정 자료: 측정 주와 두 원본, 수는 품종 머리와 같은 셈', () => {
  const fact = pickFact(fixture, breeds, [...dogs(9, 'mix'), poodle])
  const talk = buildTalk(fixture, breeds)
  assert.equal(fact.week, '2026-12-20')
  assert.match(fact.text, new RegExp(`답 ${talk.get('mix')!.answers}편 중 ${talk.get('mix')!.recAnswers}편이 믹스견을 꼽았습니다\\.$`))
  assert.match(fact.text, /오늘 보호소의 개 10마리 가운데 .*믹스견은 9마리\(90%\)/)
  assert.equal(fact.links.length, 2)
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
  assert.match(pickFact(rows, catalog, ['mix']).text, /답 3편 중 1편이 믹스견을/)
})
