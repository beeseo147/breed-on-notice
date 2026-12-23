import { buildTalk, recentAnswers, type Answer } from './talk.ts'
import type { Breed, Fact } from './types.ts'

export function pickFact(answers: Answer[], breeds: Breed[]): Fact {
  const recent = recentAnswers(answers)
  if (!recent.length) return { text: '', links: [], week: '' }
  // 여러 이름이 든 답과 부적합하다는 답도 품종 머리와 같은 기준으로 센다.
  const mix = buildTalk(recent, breeds).get('mix')
  const questions = [...Map.groupBy(recent, a => a.q)].map(([q, rows]) => {
    const count = mix?.byQuestion.find(row => row.q === q)?.rec ?? 0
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
