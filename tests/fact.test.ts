import assert from 'node:assert/strict'
import test from 'node:test'
import { pickFact } from '../src/lib/fact.ts'
import { breedOf, buildBreeds } from '../src/lib/names.ts'
import { buildTalk, loadAnswers, type Answer } from '../src/lib/talk.ts'

const breeds = buildBreeds(['믹스견'], [], [])
const fixture = loadAnswers('tests/fixtures/genrank')

test('고정 자료에서 국내 순위 6편 중 5편, 아파트 6편 중 1편과 두 원본을 내놓는다', () => {
  const fact = pickFact(fixture, breeds)
  assert.equal(fact.week, '2026-12-20')
  assert.match(fact.text, /국내에서.*6편 중 5편.*아파트에서.*6편 중.*1편/)
  assert.deepEqual(fact.links, [fixture[6], fixture[0]].map(a => ({ label: a.qText, url: a.qUrl })))
})

test('개수가 아닌 비율로 정하며, 같은 답의 믹스견은 한 번만 센다', () => {
  function answers(q: string, count: number, mix: number): Answer[] {
    return Array.from({ length: count }, (_, i) => ({ ...fixture[0], q, qText: q, qUrl: q,
      text: i < mix ? '믹스견을 꼽습니다.' : '푸들을 꼽습니다.', entities: i < mix ? ['믹스견', '믹스견'] : ['푸들'] }))
  }
  const rows = [...answers('A', 10, 4), ...answers('B', 2, 2), ...answers('C', 3, 0)]
  const fact = pickFact([...rows, { ...rows[0], q: 'old', week: '2026-11-22' }], breeds)
  assert.deepEqual(fact.links.map(l => l.label), ['B', 'C'])
  assert.match(fact.text, /2편 중 2편.*3편 중.*0편/)
})

test('질문이 한 개면 한 개만, 빈 자료면 없는 사실을 만들지 않는다', () => {
  assert.deepEqual(pickFact([], breeds), { text: '', week: '', links: [] })
  assert.equal(pickFact([fixture[0]], breeds).links.length, 1)
})

test('같은 최저 비율이면 먼저 나온 질문을 고르고 품종을 설명하는 일반 낱말은 세지 않는다', () => {
  const base = { ...fixture[0], entities: ['말티푸'], text: '말티푸는 믹스견입니다.' }
  const trial = [base, { ...base, q: 'b', qText: '다른 질문' }, { ...base, q: 'c', qText: '가장 높은 질문', entities: ['믹스견'] }]
  const fact = pickFact(trial, breeds)
  assert.deepEqual(fact.links.map(l => l.label), ['가장 높은 질문', base.qText])
  assert.match(fact.text, /1편 중 0편/)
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
  assert.match(pickFact(rows, catalog).text, /3편 중 1편/)
})
