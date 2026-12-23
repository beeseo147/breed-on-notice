import assert from 'node:assert/strict'
import test from 'node:test'
import {
  fetchDogs, fetchShelters, noPhone, parseAge, parseKg, scrubDog, scrubShelter, ShelterError, tel, toDog, toShelter,
} from '../src/lib/shelter.ts'

const KEY = 'a1'.repeat(32)   // 실행할 때 조립한 가짜 키
const MOBILE = ['010', '1234', '5678'].join('-')
const RAW = {
  desertionNo: '441390202600667', kindNm: '믹스견', age: '2026(60일미만)(년생)', weight: '12..5(Kg)',
  sexCd: 'M', neuterYn: 'Y', colorCd: '흰색', specialMark: `순함 ${MOBILE} 연락`, happenPlace: '역 앞',
  noticeSdt: '20261222', noticeEdt: '20270103', popfile1: 'http://openapi.animal.go.kr/a/b.jpg',
  careRegNo: '341390201300001', careNm: '보호소', careTel: MOBILE, careAddr: `경기도 광명시 1 (${MOBILE.replaceAll('-', '')})`,
  orgNm: '경기도 광명시', careOwnerNm: '홍길동', rfidCd: '410000000000001', adptnTxt: `문의 ${MOBILE}`,
}

/** 쪽마다 정해 둔 응답을 돌려주는 가짜 fetch. 부른 주소를 모은다. */
function fake(pages: unknown[]) {
  const urls: URL[] = []
  const fetch = (async (u: URL) => {
    urls.push(u)
    const body = pages[Math.min(urls.length, pages.length) - 1]
    if (body instanceof Error) throw body
    return new Response(typeof body === 'string' ? body : JSON.stringify(body))
  }) as unknown as typeof globalThis.fetch
  return { o: { key: KEY, fetch, sleep: async () => {} }, urls }
}
const ok = (total: number, item: unknown) => ({ response: { header: { resultCode: '00' }, body: { totalCount: total, items: { item } } } })

test('나이·체중의 깨진 꼴을 읽는다', () => {
  assert.deepEqual(parseAge('2026(60일미만)(년생)'), { born: 2026, puppy: true })
  assert.deepEqual(parseAge('2024(년생)'), { born: 2024, puppy: false })
  assert.deepEqual(parseAge(''), { born: null, puppy: false })
  assert.equal(parseKg('12..5(Kg)'), 12.5)
  assert.equal(parseKg('12..00(Kg)'), 12)
  assert.equal(parseKg('3,6(Kg)'), 3.6)
  assert.equal(parseKg('28 (Kg)'), 28)
  assert.equal(parseKg('900(Kg)'), null)
  assert.equal(parseKg('(Kg)'), null)
})

test('받는 자리에서 대표자·등록번호·입양 안내 글과 휴대전화 번호를 지운다', () => {
  const dog = scrubDog(RAW)
  const text = JSON.stringify(dog)
  assert.ok(!/careOwnerNm|rfidCd|adptnTxt|홍길동/.test(text))
  assert.ok(!/01[016789]-?\d{3,4}-?\d{4}/.test(text))
  assert.equal(dog.careTel, null)
  assert.equal(dog.specialMark, '순함 연락')
  assert.equal(scrubDog({ ...RAW, careTel: '031-123-4567' }).careTel, '031-123-4567')
  assert.equal(noPhone('등록번호(' + '410' + '1'.repeat(12) + '), 목줄'), '등록번호, 목줄')   // 글에 적은 동물등록번호
  assert.equal(noPhone('번지 4410101234567'), '번지 4410101234567')   // 다른 숫자 속의 01x는 건드리지 않는다
  assert.equal(scrubDog({ popfile1: 'http://a/' + '2'.repeat(15) + '.jpg' }).popfile1, 'http://a/' + '2'.repeat(15) + '.jpg')
  assert.equal(scrubShelter({ careRegNo: '1', careTel: MOBILE, lat: 37.5, vetPersonCnt: 2 }).lat, 37.5)
  assert.ok(!('vetPersonCnt' in scrubShelter({ vetPersonCnt: 2 })))
})

test('원본 한 건을 Dog으로 다듬는다', () => {
  const dog = toDog(scrubDog(RAW), 'protect', 'mix', [['q1', 0.9]])
  assert.deepEqual(dog, {
    id: '441390202600667', kind: '믹스견', breed: 'mix', born: 2026, puppy: true, kg: 12.5,
    sex: 'M', neuter: 'Y', color: '흰색', mark: '순함 연락', found: '역 앞',
    start: '2026-12-22', end: '2027-01-03', state: 'protect', shelter: '341390201300001', org: '경기도 광명시',
    photo: 'https://openapi.animal.go.kr/a/b.jpg', like: [['q1', 0.9]],
  })
  const odd = toDog(scrubDog({ ...RAW, sexCd: 'X', neuterYn: undefined, popfile1: '' }), 'notice', null, [])
  assert.deepEqual([odd.sex, odd.neuter, odd.photo, odd.state], ['Q', 'U', null, 'notice'])
})

test('보호소: 휴대전화는 싣지 않고, 보호센터 정보에 일반전화가 있으면 그것을 쓴다', () => {
  const dog = scrubDog(RAW)
  assert.deepEqual(toShelter(dog), {
    id: '341390201300001', name: '보호소', addr: '경기도 광명시 1', tel: null,
    lat: null, lng: null, open: null, close: null, closedDays: null,
  })
  const info = scrubShelter({ careTel: '02-123-4567', lat: 37.4, lng: 126.8, weekOprStime: '09:00', weekOprEtime: '18:00', closeDay: '토요일+일요일' })
  assert.deepEqual(toShelter(dog, info), {
    id: '341390201300001', name: '보호소', addr: '경기도 광명시 1', tel: '02-123-4567',
    lat: 37.4, lng: 126.8, open: '09:00', close: '18:00', closedDays: '토요일+일요일',
  })
  assert.equal(toShelter(dog, scrubShelter({ careTel: MOBILE, closeDay: '0' })).tel, null)
  assert.equal(toShelter(dog, scrubShelter({ closeDay: '1+15+10' })).closedDays, null)
})

test('개 목록은 1,000건씩 끝까지 받고, 받은 것에서 지울 것을 지운다', async () => {
  const { o, urls } = fake([ok(3, [RAW, RAW]), ok(3, RAW)])   // 한 건뿐인 쪽은 배열이 아니다
  const dogs = await fetchDogs(o, 'protect')
  assert.equal(dogs.length, 3)
  assert.ok(dogs.every(d => !('careOwnerNm' in d) && d.careTel === null))
  assert.deepEqual(urls.map(u => [u.searchParams.get('state'), u.searchParams.get('upkind'), u.searchParams.get('numOfRows'), u.searchParams.get('pageNo')]),
    [['protect', '417000', '1000', '1'], ['protect', '417000', '1000', '2']])
})

test('실패·0건·도중에 끊김은 던지고, 오류 글에 키가 없다', async () => {
  const cases: unknown[][] = [
    [ok(0, [])],                                                      // 0건
    [ok(5, [RAW, RAW]), ok(5, [])],                                   // 도중에 끊김
    [{ response: { header: { resultCode: '30', resultMsg: KEY } } }], // 키 오류
    ['<OpenAPI_ServiceResponse>' + KEY],                              // JSON이 아님
    [new Error('fetch failed ' + KEY)],                               // 연결 실패
  ]
  for (const pages of cases) {
    await assert.rejects(fetchDogs(fake(pages).o, 'notice'), (e: unknown) => {
      assert.ok(e instanceof ShelterError)
      assert.ok(!e.message.includes(KEY) && !/serviceKey|apis\.data/.test(e.message), e.message)
      return true
    })
  }
})

test('한 번 실패한 쪽은 한 번 더 부른다', async () => {
  const { o, urls } = fake([new Error('reset'), ok(1, RAW)])
  assert.equal((await fetchDogs(o, 'notice')).length, 1)
  assert.equal(urls.length, 2)
})

test('보호센터 정보는 100건씩, 덜 찬 쪽이 나올 때까지 받는다(totalCount를 믿지 않는다)', async () => {
  const full = Array.from({ length: 100 }, (_, i) => ({ careRegNo: String(i), careTel: '02-1-2' }))
  const { o, urls } = fake([ok(884, full), ok(884, full.slice(0, 43)), ok(884, [])])
  assert.equal((await fetchShelters(o)).length, 143)
  assert.deepEqual(urls.map(u => [u.searchParams.get('numOfRows'), u.searchParams.get('pageNo')]), [['100', '1'], ['100', '2']])
  await assert.rejects(fetchShelters(fake([ok(884, [])]).o), ShelterError)
})

test('가려져 온 전화(별표)는 전화가 아니다', () => {
  const masked = '*'.repeat(11)   // 보호센터 정보 API가 휴대전화인 곳에 주는 값
  assert.equal(tel(masked), null)
  assert.equal(tel('-'), null)
  assert.equal(tel('1588-1234'), '1588-1234')
  assert.equal(tel('02-123-4567'), '02-123-4567')
  assert.equal(scrubShelter({ careTel: masked }).careTel, null)
  const dog = scrubDog(RAW)   // 공고의 전화가 휴대전화라 비워진 개
  assert.equal(toShelter(dog, { careTel: masked }).tel, null)
  assert.equal(toShelter({ ...dog, careTel: masked }).tel, null)
})

test('좌표가 0이거나 한국 밖이면 없는 것으로 둔다', () => {
  const at = (lat: unknown, lng: unknown) => { const s = toShelter(scrubDog(RAW), { lat, lng }); return [s.lat, s.lng] }
  assert.deepEqual(at(0, 0), [null, null])              // 거창군 동물보호소가 실제로 이렇게 온다
  assert.deepEqual(at(37.5, 0), [null, null])           // 한쪽만 틀려도 둘 다 버린다
  assert.deepEqual(at(35.68, 139.76), [null, null])     // 한국 밖
  assert.deepEqual(at(127.0, 37.5), [null, null])       // 위도와 경도가 바뀜
  assert.deepEqual(at(33.11, 126.27), [33.11, 126.27])  // 마라도
  assert.deepEqual(at(37.24, 131.87), [37.24, 131.87])  // 독도
})

test('항목은 왔는데 전체 건수가 0이거나 없으면 실패로 본다(첫 쪽만 받고 끝내지 않는다)', async () => {
  const noTotal = { response: { header: { resultCode: '00' }, body: { items: { item: [RAW, RAW] } } } }
  for (const pages of [[ok(0, [RAW, RAW])], [noTotal]]) {
    await assert.rejects(fetchDogs(fake(pages).o, 'notice'), ShelterError)
  }
})

test('60일 미만인데 15kg을 넘는 체중은 모르는 것으로 둔다', () => {
  const kg = (age: string, weight: string) => toDog(scrubDog({ ...RAW, age, weight }), 'notice', null, []).kg
  assert.equal(kg('2026(60일미만)(년생)', '23(Kg)'), null)   // 실제로 이렇게 적힌 공고가 있다
  assert.equal(kg('2026(60일미만)(년생)', '15(Kg)'), 15)
  assert.equal(kg('2026(60일미만)(년생)', '1.8(Kg)'), 1.8)
  assert.equal(kg('2026(년생)', '23(Kg)'), 23)
  assert.equal(kg('2020(년생)', '23(Kg)'), 23)
})
