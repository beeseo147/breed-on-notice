import assert from 'node:assert/strict'
import test from 'node:test'
import { likeFromVector, likeness, rankDogs } from '../src/lib/likeness.ts'
import type { Dog } from '../src/lib/types.ts'

const dog = (id: string, like: Dog['like'], end = '2027-01-01') => ({ id, like, end }) as Dog

test('닮음: 같은 묶음 1, 겹치지 않으면 0, 빈 묶음 0', () => {
  const a: Dog['like'] = [['q1', 0.7], ['q2', 0.2], ['q3', 0.1]]
  assert.ok(Math.abs(likeness(a, a) - 1) < 1e-12)
  assert.ok(Math.abs(likeness(a, [['q3', 0.1], ['q1', 0.7], ['q2', 0.2]]) - 1) < 1e-12)   // 순서와 무관
  assert.equal(likeness(a, [['q9', 1]]), 0)
  assert.equal(likeness(a, []), 0)
  assert.equal(likeness([], []), 0)
  // 품종만 고른 경우: 그 품종 하나에 1
  assert.ok(Math.abs(likeness([['q1', 1]], [['q1', 0.6], ['q2', 0.8]]) - 0.6) < 1e-12)
})

test('닮은 순으로 늘어놓고, 같은 점수면 공고 종료일이 이른 순', () => {
  const mine: Dog['like'] = [['q1', 1]]
  const ranked = rankDogs(mine, [
    dog('없음', []), dog('늦게', [['q1', 1]], '2027-01-09'), dog('덜 닮음', [['q1', 0.5], ['q2', 0.5]], '2026-12-25'),
    dog('먼저', [['q1', 1]], '2027-01-02'),
  ])
  assert.deepEqual(ranked.map(r => r.dog.id), ['먼저', '늦게', '덜 닮음', '없음'])
  assert.deepEqual(ranked.map(r => +r.score.toFixed(3)), [1, 1, 0.707, 0])
})

test('그림 벡터에서 닮은 품종 점수 상위 8을 만든다', () => {
  const axis = (i: number) => Array.from({ length: 7 }, (_, j) => +(i === j))
  const model = { scale: 100, breeds: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], vectors: [0, 1, 2, 3, 4, 5, 6].map(axis) }
  // a와 b에 똑같이 가깝고(코사인 같음) c는 0.01 멀다 → exp(-1)배. 벡터의 길이는 결과를 바꾸지 않는다.
  const like = likeFromVector([5, 5, 4.9, 0, 0, 0, 0].map(x => x * 3), model)
  assert.deepEqual(like.map(l => l[0]), ['a', 'b', 'c'])   // 0이 된 것은 싣지 않는다
  assert.equal(like[0][1], like[1][1])
  assert.ok(like[2][1] < like[0][1] && like[2][1] > 0)
  assert.ok(Math.abs(like.reduce((s, l) => s + l[1], 0) - 1) < 1e-3)
  const ten = { scale: 100, breeds: 'abcdefghij'.split(''), vectors: Array.from({ length: 10 }, (_, i) => Array.from({ length: 10 }, (_, j) => +(i === j))) }
  assert.equal(likeFromVector(Array.from({ length: 10 }, () => 1), ten).length, 8)   // 여덟 개까지만 싣는다
  assert.deepEqual(likeFromVector(new Float32Array(7), model), [])
})

test('가산점(prior): 비슷할 때만 순서를 바꾸고, 뚜렷하면 바꾸지 않는다. 없으면 앞서 하던 셈과 같다', () => {
  const model = { scale: 100, breeds: ['a', 'b'], vectors: [[1, 0], [0, 1]] }
  const near = [0.71, 0.70], clear = [0.8, 0.6]
  assert.equal(likeFromVector(near, model)[0][0], 'a')
  assert.equal(likeFromVector(near, { ...model, prior: [0, 2.6] })[0][0], 'b')
  assert.equal(likeFromVector(clear, { ...model, prior: [0, 2.6] })[0][0], 'a')
  assert.deepEqual(likeFromVector(near, { ...model, prior: [0, 0] }), likeFromVector(near, model))
})
