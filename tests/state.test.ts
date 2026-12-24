import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EMPTY, forgetPhoto, newSince, pickAfterPhoto, readSaved, toggleKept, type Last } from '../src/client/state.ts'
import { recheckIcs } from '../src/client/ics.ts'
import { dogScore } from '../src/client/recognize.ts'

const kept = { id: '441417202602204', kind: '믹스견', org: '경기도 양평군' }
const last: Last = { breed: 'q1', like: [['q1', 0.9], ['q2', 0.1]], at: '2026-12-23T19:12:00.000Z', week: '2026-12-20', seen: ['1', '2'] }

test('기기에 남긴 값: 그대로 읽고, 꼴이 다른 것만 버린다', () => {
  assert.deepEqual(readSaved(null), EMPTY)
  assert.deepEqual(readSaved('{"kept":'), EMPTY)
  assert.deepEqual(readSaved(JSON.stringify({ kept: [kept], last, photo: last, region: '경기도' })), { kept: [kept], last, photo: last, region: '경기도' })
  const dirty = readSaved(JSON.stringify({
    kept: [kept, { id: '<b>', kind: 'x', org: 'y' }, 'x', { id: '123456' }],
    last: { ...last, like: [['q1', 'x']], seen: ['1', 2] },
    region: 3,
  }))
  assert.deepEqual(dirty.kept, [kept])
  assert.equal(dirty.last, null)
  assert.equal(dirty.region, '')
  assert.deepEqual(readSaved(JSON.stringify({ kept: [], last: { ...last, like: null } })).last?.like, null)
})

test('지난번 사진의 점수: 그 뒤에 품종만 골라도 남고, 여덟 개까지만 읽고, [지우기]로 지운다', () => {
  const byBreed: Last = { ...last, breed: 'q7', like: null }
  // 사진으로 찾은 뒤 품종만 골랐다: 마지막 묶음은 품종의 것이고 사진의 점수는 따로 남는다
  const both = readSaved(JSON.stringify({ kept: [], last: byBreed, photo: last }))
  assert.deepEqual([both.last?.breed, both.photo?.like], ['q7', last.like])
  // 점수가 없는 것은 사진의 묶음이 아니다
  assert.equal(readSaved(JSON.stringify({ kept: [], last: byBreed, photo: byBreed })).photo, null)
  // photo 칸이 없던 때에 사진으로 찾았던 기기: 마지막 묶음의 점수를 쓴다
  assert.deepEqual(readSaved(JSON.stringify({ kept: [], last })).photo, last)
  const many = Array.from({ length: 20 }, (_, i): [string, number] => [`q${i}`, 0.5])
  assert.equal(readSaved(JSON.stringify({ kept: [], last: null, photo: { ...last, like: many } })).photo?.like?.length, 8)
  // 지우면 점수가 든 것은 모두 사라지고(사진으로 찾았던 마지막 묶음도), 기억해 둔 개와 품종만 고른 묶음은 남는다
  assert.deepEqual(forgetPhoto({ kept: [kept], last, photo: last, region: '경기도' }), { kept: [kept], last: null, photo: null, region: '경기도' })
  assert.deepEqual(forgetPhoto({ ...EMPTY, last: byBreed, photo: last }).last, byBreed)
})

test('기억해 두기: 누르면 담고 다시 누르면 뺀다', () => {
  const one = toggleKept(EMPTY, kept)
  assert.deepEqual(one.kept, [kept])
  assert.deepEqual(toggleKept(one, kept).kept, [])
  assert.deepEqual(EMPTY.kept, [])
})

test('새로 올라온 개: 공고 시작일이 지난번 자료의 날짜 이후이고 그때 본 목록에 없던 개만 센다. 같은 자료면 세지 않는다', () => {
  // 지난번 자료는 한국 날짜로 12월 24일 04:12에 받은 것이고 그때 1번과 2번을 봤다
  const at = '2026-12-25T19:12:00.000Z'
  const d = (id: string, start: string) => ({ id, start })
  assert.equal(newSince(last, [d('1', '2026-12-20'), d('2', '2026-12-24'), d('3', '2026-12-24'), d('4', '2026-12-25')], at), 2)
  // 후보 품종이 바뀌거나 사진 점수가 늦게 붙어 이번에 처음 걸린 옛 개는 "새로"가 아니다
  assert.equal(newSince(last, [d('9', '2026-12-01'), d('8', '2026-12-23')], at), 0)
  assert.equal(newSince(last, [d('3', '2026-12-25')], last.at), null)
  assert.equal(newSince(null, [d('3', '2026-12-25')], at), null)
  assert.equal(newSince({ ...last, at: '언젠가' }, [d('3', '2026-12-25')], at), null)
})

test('달력 파일: 공고가 끝나는 날의 종일 일정, 끝이 아니라 다시 확인하는 날로 적는다', () => {
  const ics = recheckIcs({ id: kept.id, kind: '믹스견', org: '경기도 양평군', end: '2026-12-31' }, '2026-12-24')
  assert.match(ics, /DTSTART;VALUE=DATE:20261231\r\n/)
  assert.match(ics, /DTEND;VALUE=DATE:20270101\r\n/)
  assert.match(ics, /SUMMARY:믹스견\(경기도 양평군\) 공고가 끝나는 날: 다시 확인\r\n/)
  assert.match(ics, /DESCRIPTION:공고가 끝나면 입양을 문의할 수 있습니다\. .*desertionNo=441417202602204/)
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
})

test('개인지 가르기: "개 사진" 물음에 가까우면 1에 가깝고, 다른 물음에 가까우면 0에 가깝다. 물음이 없으면 가르지 않는다', () => {
  const gate = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  assert.ok(dogScore([0.9, 0.1, 0], gate, 100) > 0.99)
  assert.ok(dogScore([0.1, 0.9, 0], gate, 100) < 0.01)
  assert.equal(dogScore([0.1, 0.9, 0], [], 100), 1)
})

test('느린 사진 판정이 끝났을 때: 그사이 사용자가 품종을 골랐으면 그 선택을 덮지 않는다', () => {
  assert.equal(pickAfterPhoto(2, 2, '', 'q1'), 'q1')
  assert.equal(pickAfterPhoto(2, 2, 'q9', 'q1'), 'q1')   // 판정 전에 보던 품종은 사진의 것으로 바꾼다
  assert.equal(pickAfterPhoto(2, 3, 'q9', 'q1'), 'q9')   // 기다리는 사이 고른 것은 둔다
})
