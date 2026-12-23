import { breedOf } from './names.ts'
import { recentAnswers, type Answer } from './talk.ts'
import type { Breed, Fact } from './types.ts'

export function pickFact(answers: Answer[], breeds: Breed[]): Fact {
  const recent = recentAnswers(answers)
  if (!recent.length) return { text: '', links: [], week: '' }
  // 다른 품종을 설명하며 쓴 ‘믹스견’과, 답의 품종 목록에 든 ‘믹스견’을 구분한다.
  const questions = [...Map.groupBy(recent, a => a.q)].map(([, rows]) => {
    const count = rows.filter(a => a.entities.some(n => /믹스\s*견/.test(n) || breedOf(n, breeds) === 'mix')).length
    return { label: rows[0].qText, url: rows[0].qUrl, total: rows.length, count, rate: count / rows.length }
  })
  const high = questions.reduce((a, b) => a.rate >= b.rate ? a : b)
  const low = questions.filter(q => q !== high).sort((a, b) => a.rate - b.rate)[0]
  const pair = low ? [high, low] : [high]
  return {
    text: `‘${high.label}’에 대한 답 ${high.total}편 중 ${high.count}편이 믹스견을 품종으로 꼽았습니다.`
      + (low ? ` ‘${low.label}’에 대한 답 ${low.total}편 중 ${low.count}편이었습니다.` : ''),
    links: pair.map(({ label, url }) => ({ label, url })),
    week: recent[0].week,
  }
}
