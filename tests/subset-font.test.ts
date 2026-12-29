import assert from 'node:assert/strict'
import { test } from 'node:test'
import { saidText, usedChars } from '../scripts/subset-font.ts'

test('줄인 글꼴에 담을 글자: 쓰인 글자를 겹치지 않게, 기본 라틴 글자는 늘', () => {
  const chars = usedChars(['푸들 푸들', '믹스견'])
  for (const ch of '푸들믹스견 Az09~') assert.ok(chars.includes(ch), ch)
  assert.equal([...chars].filter(ch => ch === '푸').length, 1)
})

test('바탕체 글꼴에 담을 글: <q>와 .said-text의 안만', () => {
  assert.deepEqual(saidText('<p class="said"><q>털이 빠집니다</q> <cite>출처</cite></p><p class="said-text mt-8">짖음</p><p>그 밖의 글</p>'), ['털이 빠집니다', '짖음'])
})
