import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildDogs, decodeVec, encodeVec, knownBreeds, pickCandidates, priorOf, pickSample, sampleFirst } from '../scripts/build-data.ts'
import { BUT_MIN } from '../src/lib/render.ts'
import type { Raw } from '../src/lib/shelter.ts'
import type { Breed, BreedTalk, Dog } from '../src/lib/types.ts'

const fixture: Raw[] = JSON.parse(readFileSync('tests/fixtures/shelter.json', 'utf8'))
const MOBILE = ['010', '1234', '5678'].join('-')
const CHIP = '410' + '1'.repeat(12)

test('고정 자료로 만든 dogs.json에 대표자·등록번호·휴대전화 번호가 없고, 점수가 없는 개는 like가 빈다', () => {
  const dirty = {
    ...fixture[0], desertionNo: '1', careRegNo: 'S1', careOwnerNm: '홍길동', rfidCd: CHIP, careTel: MOBILE,
    specialMark: `연락 ${MOBILE} 등록번호(${CHIP})`, careAddr: `어디 1 ${MOBILE.replaceAll('-', ' ')}`, adptnTxt: `문의 ${MOBILE}`,
  }
  const file = buildDogs({
    fetchedAt: '2026-12-23T06:00:00.000Z',
    notice: [...fixture, dirty, { ...dirty, desertionNo: '3', careRegNo: 'S2' }],
    protect: [{ ...fixture[1], desertionNo: '2' }, fixture[0]],   // 두 목록에 다 나온 개는 한 번만 싣는다
    shelters: [
      { careRegNo: 'S1', careTel: '02-123-4567', lat: 37.5, lng: 127, careOwnerNm: '홍길동' },
      { careRegNo: 'S2', careTel: '*'.repeat(11), lat: 0, lng: 0 },   // 가려진 전화와 (0, 0) 좌표가 실제로 온다
    ],
  }, kind => kind === '믹스견' ? 'mix' : kind === '기타' ? null : 'q1', id => id === '1' ? [['q1', 1]] : [])

  const text = JSON.stringify(file)
  assert.ok(!/careOwnerNm|rfidCd|adptnTxt|홍길동/.test(text))
  assert.ok(!/(?<!\d)01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/.test(text))
  assert.ok(!text.includes(CHIP))

  assert.equal(file.dogs.length, fixture.length + 3)
  // 전화는 숫자가 든 번호이거나 없다. 좌표는 한국 안이거나 없다
  assert.ok(Object.values(file.shelters).every(s => s.tel === null || s.tel.replace(/\D/g, '').length >= 8))
  assert.deepEqual([file.shelters.S2.tel, file.shelters.S2.lat, file.shelters.S2.lng], [null, null, null])
  assert.equal(new Set(file.dogs.map(d => d.id)).size, file.dogs.length)
  assert.deepEqual(file.dogs.filter(d => d.like.length).map(d => d.id), ['1'])   // likeOf가 '1'에만 점수를 준다
  assert.ok(file.dogs.every(d => Array.isArray(d.like) && d.photo?.startsWith('https://') && file.shelters[d.shelter]))
  assert.deepEqual(file.dogs.filter(d => d.state === 'protect').map(d => d.id), ['2'])
  assert.deepEqual(file.shelters.S1, {
    id: 'S1', name: String(fixture[0].careNm), addr: '어디 1', tel: '02-123-4567',
    lat: 37.5, lng: 127, open: null, close: null, closedDays: null,
  })
  // 고정 자료의 깨진 체중 셋과 60일 미만 셋
  const byId = Object.fromEntries(file.dogs.map(d => [d.id, d]))
  assert.deepEqual(['413588202600553', '450650202603081', '441416202600938'].map(id => byId[id].kg), [12, 28, 3.6])
  assert.equal(file.dogs.filter(d => d.puppy).length, 3)
  assert.equal(byId['447521202600814'].breed, null)   // 품종 칸이 '기타'
})

test('견본은 많이 권한 품종으로 기록된 다 자란 개와 그 개를 가장 닮은 믹스견이다', () => {
  const dog = (id: string, breed: string, like: Dog['like'], more: Partial<Dog> = {}) =>
    ({ id, breed, like, born: 2022, puppy: false, photo: 'https://a/' + id, ...more }) as Dog
  const talk = { q1: { recAnswers: 12 }, q9: { recAnswers: 3 }, mix: { recAnswers: 29 } } as unknown as Record<string, BreedTalk>
  const dogs = [
    dog('어린 개', 'q1', [['q1', 1]], { born: 2026 }),
    dog('60일 미만', 'q1', [['q1', 1]], { puppy: true }),
    dog('적게 권한 품종', 'q9', [['q9', 1]]),
    dog('사진이 다른 품종', 'q1', [['q2', 0.9], ['q1', 0.1]]),
    dog('사진 없음', 'q1', [['q1', 1]], { photo: null }),
    dog('견본', 'q1', [['q1', 0.9], ['q2', 0.1]]),
    dog('덜 닮은 믹스', 'mix', [['q2', 1]]),
    dog('닮은 믹스', 'mix', [['q1', 0.8], ['q2', 0.2]], { born: 2026, puppy: true }),
    dog('사진 없는 믹스', 'mix', [['q1', 0.9], ['q2', 0.1]], { photo: null }),
    dog('점수 없는 믹스', 'mix', []),
  ]
  const sample = pickSample(dogs, talk, 2026)
  assert.deepEqual([sample?.dog.id, sample?.twin.id, sample?.score], ['견본', '닮은 믹스', 0.991])
  assert.equal(pickSample(dogs.map(d => ({ ...d, like: [] })), talk, 2026), null)   // 사진 점수가 없는 빌드
  assert.equal(pickSample(dogs, talk, 2022), null)                                  // 다 자란 개가 없다
})

test('그림 벡터를 글자로 바꿨다가 되돌린다', () => {
  const vec = Float32Array.from([0.25, -1.5, 3, 0])
  assert.deepEqual([...decodeVec(encodeVec(vec))], [...vec])
})

test('사진으로 알아보는 품종: 영어 이름이 있는 것 전부에, 위키데이터의 널리 알려진 품종을 더한다. 믹스견은 아니다', () => {
  const breeds: Breed[] = [{ key: 'q1', ko: '푸들', en: 'poodle', names: ['푸들'] }, { key: '이름없음', ko: '이름없음', en: null, names: [] }, { key: 'mix', ko: '믹스견', en: null, names: ['잡종견'] }]
  assert.deepEqual(pickCandidates(breeds).map(b => b.key), ['q1'])
  const wiki = [
    { id: 'Q1', ko: '푸들', en: 'poodle', alts: [], links: 90 }, { id: 'Q2', ko: '보르조이', en: 'Borzoi', alts: ['러시안 울프하운드'], links: 40 },
    { id: 'Q3', ko: '드문개', en: 'Rare', alts: [], links: 29 }, { id: 'Q4', ko: '영어없음', en: null, alts: [], links: 90 }, { id: 'Q5', ko: '잡종견', en: 'mongrel', alts: ['믹스견'], links: 60 },
  ]
  assert.deepEqual(knownBreeds(wiki, breeds), [{ key: 'q2', ko: '보르조이', en: 'Borzoi', names: ['러시안 울프하운드'] }])
  // 받아 둔 실제 이름표: 이탈리안 그레이하운드가 들어 있고 믹스견은 없다
  const real = knownBreeds(JSON.parse(readFileSync('data/names.json', 'utf8')), [])
  assert.ok(real.length > 80 && real.some(b => b.en === 'Italian Greyhound') && !real.some(b => b.en === 'mongrel'))
})

test('가산점: 공고에 없으면 0, 많을수록 조금씩 높다', () => {
  const noticed = new Map([['q1', 76], ['q2', 1]])
  assert.deepEqual(['없음', 'q2', 'q1'].map(k => priorOf(k, noticed)), [0, 0.416, 2.606])
})

test('견본: 반올림하기 전의 닮음으로 견주고, 위쪽 동점은 사진의 그림 벡터가 가장 가까운 짝으로 가른다', () => {
  const dog = (id: string, breed: string, like: Dog['like']) =>
    ({ id, breed, like, born: 2022, puppy: false, photo: 'https://a/' + id }) as Dog
  const talk = { q1: { recAnswers: 12 } } as unknown as Record<string, BreedTalk>
  const pure = dog('품종견', 'q1', [['q1', 0.9], ['q2', 0.1]])
  // 닮음 0.99821과 0.99839: 셋째 자리로 반올림하면 둘 다 0.998이다. 뒤에 나오는 쪽이 더 닮았다
  const near = [dog('조금 덜', 'mix', [['q1', 0.9], ['q2', 0.155]]), dog('조금 더', 'mix', [['q1', 0.9], ['q2', 0.152]])]
  assert.equal(pickSample([pure, ...near], talk, 2026)?.twin.id, '조금 더')

  // 닮음이 0.999 이상인 짝이 여럿이면 like로는 가릴 수 없다. 사진끼리 가장 가까운 짝을 고른다
  const same = ['가', '나', '다'].map(id => dog(id, 'mix', [['q1', 0.9], ['q2', 0.1]]))
  const photo = (a: Dog, b: Dog) => ({ 가: 0.71, 나: 0.93, 다: 0.88 })[b.id] ?? 0
  const sample = pickSample([pure, ...near, ...same], talk, 2026, photo)
  assert.deepEqual([sample?.dog.id, sample?.twin.id, sample?.score], ['품종견', '나', 1])   // 실리는 점수는 like끼리의 닮음 그대로
  assert.equal(pickSample([pure, ...same], talk, 2026)?.twin.id, '가')   // 그림 벡터가 없는 빌드는 목록의 첫 짝
  // 견본을 맨 앞에 둔 목록이면 그림 벡터 없이도 같은 견본이 다시 골라진다(배포 폴더에는 벡터가 없다)
  const again = pickSample(sampleFirst([pure, ...near, ...same], sample), talk, 2026)
  assert.deepEqual([again?.dog.id, again?.twin.id, again?.score], ['품종견', '나', 1])
  assert.deepEqual(sampleFirst([pure, ...same], null).map(d => d.id), ['품종견', '가', '나', '다'])
  // 사진이 아무리 가까워도 like의 닮음이 동점 띠(0.999) 아래면 고르지 않는다
  assert.equal(pickSample([pure, ...near, ...same], talk, 2026, (a, b) => b.id === '조금 더' ? 1 : 0.5)?.twin.id, '가')
})

test('견본은 권한 답 BUT_MIN편 이상이 말한 주의점이 하나라도 있는 품종에서만 고른다(화면의 "다만"과 같은 문턱)', () => {
  const dog = (id: string, breed: string, like: Dog['like']) =>
    ({ id, breed, like, born: 2022, puppy: false, photo: 'https://a/' + id }) as Dog
  const caveat = (said: number, lines = 1) => ({ topic: '미용', said, lines: Array(lines).fill({}) })
  const talk = {
    q1: { recAnswers: 14, caveats: [caveat(BUT_MIN - 1)] },             // 많이 권했지만 주의점은 한두 편뿐
    q2: { recAnswers: 12, caveats: [caveat(1), caveat(BUT_MIN)] },
    q3: { recAnswers: 20, caveats: [] },
    q4: { recAnswers: 20, caveats: [caveat(BUT_MIN, 0)] },              // 세었지만 실을 줄이 없는 주의점은 화면에 나오지 않는다
  } as unknown as Record<string, BreedTalk>
  const dogs = [
    dog('주의점이 적은 품종', 'q1', [['q1', 1]]), dog('q1을 꼭 닮은 믹스', 'mix', [['q1', 1]]),
    dog('주의점이 없는 품종', 'q3', [['q3', 1]]), dog('q3을 꼭 닮은 믹스', 'mix', [['q3', 1]]),
    dog('줄이 없는 품종', 'q4', [['q4', 1]]), dog('q4를 꼭 닮은 믹스', 'mix', [['q4', 1]]),
    dog('견본', 'q2', [['q2', 0.9], ['q1', 0.1]]), dog('덜 닮은 믹스', 'mix', [['q2', 0.7], ['q1', 0.3]]),
  ]
  const sample = pickSample(dogs, talk, 2026)
  assert.deepEqual([sample?.dog.id, sample?.twin.id], ['견본', '덜 닮은 믹스'])
  assert.equal(pickSample(dogs.filter(d => d.breed !== 'q2'), talk, 2026), null)   // 그런 품종이 없는 날에는 견본이 없다

  // 권한 답 수만 아는 곳(주의점을 싣지 않은 요약)에서는 이 조건을 볼 수 없다. 견본을 맨 앞에 둔 목록이면 거기서도 같은 견본이 나온다
  const counts = Object.fromEntries(Object.entries(talk).map(([key, t]) => [key, { recAnswers: t.recAnswers }])) as unknown as Record<string, BreedTalk>
  assert.equal(pickSample(dogs, counts, 2026)?.dog.id, '주의점이 적은 품종')
  const same = dog('견본을 꼭 닮은 믹스', 'mix', [['q2', 0.9], ['q1', 0.1]])
  const tied = pickSample([...dogs, same], talk, 2026)
  assert.equal(pickSample(sampleFirst([...dogs, same], tied), counts, 2026)?.twin.id, '견본을 꼭 닮은 믹스')
})
