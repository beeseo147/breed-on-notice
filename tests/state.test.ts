import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EMPTY, newSince, readSaved, toggleKept, type Last } from '../src/client/state.ts'
import { recheckIcs } from '../src/client/ics.ts'
import { dogScore } from '../src/client/recognize.ts'

const kept = { id: '441417202602204', kind: '믹스견', org: '경기도 양평군' }
const last: Last = { breed: 'q1', like: [['q1', 0.9], ['q2', 0.1]], at: '2026-12-23T19:12:00.000Z', week: '2026-12-20', seen: ['1', '2'] }

test('기기에 남긴 값: 그대로 읽고, 꼴이 다른 것만 버린다', () => {
  assert.deepEqual(readSaved(null), EMPTY)
  assert.deepEqual(readSaved('{"kept":'), EMPTY)
  assert.deepEqual(readSaved(JSON.stringify({ kept: [kept], last, region: '경기도' })), { kept: [kept], last, region: '경기도' })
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

test('기억해 두기: 누르면 담고 다시 누르면 뺀다', () => {
  const one = toggleKept(EMPTY, kept)
  assert.deepEqual(one.kept, [kept])
  assert.deepEqual(toggleKept(one, kept).kept, [])
  assert.deepEqual(EMPTY.kept, [])
})

test('지난번 이후 새로 들어온 개: 그때 본 유기번호에 없는 것만 센다. 같은 자료면 세지 않는다', () => {
  assert.equal(newSince(last, ['1', '2', '3', '4'], '2026-12-24T19:12:00.000Z'), 2)
  assert.equal(newSince(last, ['1'], '2026-12-24T19:12:00.000Z'), 0)
  assert.equal(newSince(last, ['1', '2', '3'], last.at), null)
  assert.equal(newSince(null, ['1'], '2026-12-24T19:12:00.000Z'), null)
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
  assert.equal(dogScore([0.1, 0.9, 0], undefined, 100), 1)
  assert.equal(dogScore([0.1, 0.9, 0], [], 100), 1)
})
