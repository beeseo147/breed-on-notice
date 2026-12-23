import { num } from './render.ts'
import { buildTalk, recentAnswers, type Answer } from './talk.ts'
import type { Breed, Fact } from './types.ts'

/** "AI가 권한 품종"으로 세는 문턱. 품종 쪽을 만드는 문턱(render.ts의 pageBreeds)과 같다 */
export const TOP_MIN = 10

/**
 * 첫 화면의 사실 한 줄: AI가 많이 권한 품종으로 기록된 개와 믹스견이 오늘 보호소에 각각 몇 마리인가, 답 가운데 몇 편이 믹스견을 꼽았는가.
 * dogBreeds는 오늘 보호소의 개마다의 품종(Breed.key, 믹스견은 'mix', 못 이으면 null). 수는 모두 여기서 센다.
 * 두 수를 나란히 놓을 뿐이다. 한쪽이 다른 쪽의 까닭이라고 말하지 않는다.
 */
export function pickFact(answers: Answer[], breeds: Breed[], dogBreeds: (string | null)[]): Fact {
  const recent = recentAnswers(answers)
  if (!recent.length) return { text: '', links: [], week: '' }
  const week = recent[0].week
  if (!dogBreeds.length) return { text: '', links: [], week }

  // 여러 이름이 든 답과 부적합하다는 답도 품종 머리와 같은 기준으로 센다.
  const talk = buildTalk(recent, breeds)
  const mix = talk.get('mix')
  const top = new Set([...talk.values()].filter(t => t.breed !== 'mix' && t.recAnswers >= TOP_MIN).map(t => t.breed))
  const share = (test: (key: string | null) => boolean) => {
    const n = dogBreeds.filter(test).length
    return `${num(n)}마리(${Math.round(n / dogBreeds.length * 100)}%)`
  }
  const count = (of: (a: Answer) => string) => new Set(recent.map(of)).size

  // 원본 둘: 믹스견을 가장 많이 꼽은 질문과, 그 밖에서 답이 가장 많은 질문(같으면 먼저 나온 질문)
  const most = <T>(rows: T[], of: (row: T) => number) => rows.reduce<T | undefined>((a, b) => a && of(a) >= of(b) ? a : b, undefined)
  const questions = mix?.byQuestion ?? []
  const mixTop = most(questions.filter(q => q.rec > 0), q => q.rec)
  const main = most(questions.filter(q => q !== mixTop), q => q.answers)

  return {
    text: `AI ${count(a => a.model)}곳이 ${count(a => a.week)}주 동안 ${TOP_MIN}편 이상 권한 품종 ${top.size}개로 기록된 개는`
      + ` 오늘 보호소의 개 ${num(dogBreeds.length)}마리 가운데 ${share(key => key !== null && top.has(key))}입니다.`
      + ` 믹스견은 ${share(key => key === 'mix')}이고, 답 ${recent.length}편 중 ${mix?.recAnswers ?? 0}편이 믹스견을 꼽았습니다.`,
    links: [main, mixTop].filter(q => q !== undefined).map(q => ({ label: q.text, url: q.url })),
    week,
  }
}
