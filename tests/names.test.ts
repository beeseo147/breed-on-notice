import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { breedOf, buildBreeds, type WikiBreed } from '../src/lib/names.ts'

const wiki: WikiBreed[] = JSON.parse(readFileSync('data/names.json', 'utf8'))
const ai = ['시추', '래브라도 리트리버', '진돗개', '푸들', '푸들 (토이 / 미니어처)', '웰시 코기', '말티즈',
  '말티푸', '마스티프', '성견', '유기견 보호소', '포메라니안', '프렌치 불독', '믹스견']
const shelter = ['시츄', '라브라도 리트리버', '진도견', '미니어쳐 푸들', '웰시 코기 펨브로크', '믹스견', '기타']
const breeds = buildBreeds(ai, shelter, wiki)
const key = (name: string) => breedOf(name, breeds)

test('실제 이름표, 별명, 자모 하나 차이, 크기와 갈래를 차례로 잇는다', () => {
  for (const [kind, name] of [['시츄', '시추'], ['라브라도 리트리버', '래브라도 리트리버'],
    ['진도견', '진돗개'], ['미니어쳐 푸들', '푸들'], ['웰시 코기 펨브로크', '웰시 코기'],
    ['푸들 (토이 / 미니어처)', '푸들'], ['프렌치 불독', '프렌치 불도그']]) {
    assert.ok(key(name)?.startsWith('q'), name)
    assert.equal(key(kind), key(name), kind)
  }
  assert.equal(key('포메라니안'), 'q39579')
  assert.equal(key('믹스견'), 'mix')
  const poodle = breeds.find(b => b.key === 'q38904')!
  assert.equal(poodle.en?.toLowerCase(), 'poodle')
  assert.deepEqual(poodle.names.sort(), ['푸들', '미니어쳐 푸들', '푸들 (토이 / 미니어처)'].sort())
})

test('다른 품종과 품종이 아닌 말을 잘못 잇지 않는다', () => {
  assert.notEqual(key('마스티프'), key('말티즈'))
  assert.notEqual(key('말티푸'), key('말티즈'))
  assert.equal(breedOf('말티푸', breeds.filter(b => b.ko === '말티즈')), null)
  for (const name of ['성견', '유기견 보호소', '기타', '']) assert.equal(key(name), null)
})

test('보호소에만 있는 이름은 영어 이름 없이 묶고 사람 손으로 별명을 더하지 않는다', () => {
  const rows = buildBreeds(['새 품종', '없는 품종'], ['새·품종', '새 품종'], [])
  assert.deepEqual(rows, [{ key: '새품종', ko: '새 품종', en: null, names: ['새 품종', '새·품종'] }])
})

test('자모 거리가 같은 후보가 둘이면 고르지 않고, 정확히 맞는 이름을 먼저 고른다', () => {
  const data = [{ id: 'Q1', ko: '시추', en: null, alts: [] }, { id: 'Q2', ko: '시초', en: null, alts: [] }]
  const result = buildBreeds(['시츄', '시초', '시추'], [], data)
  assert.equal(breedOf('시초', result), 'q2')
  assert.equal(breedOf('시츄', result), null)
})
