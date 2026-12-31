import { num } from './render.ts'
import { buildTalk, recentAnswers, type Answer } from './talk.ts'
import type { Breed, Fact } from './types.ts'

/** "AI가 꼽은 품종"으로 세는 문턱. 칩과 품종 표의 문턱(render.ts의 chipBreeds)과 같다 */
export const TOP_MIN = 10

/**
 * 첫 화면의 사실: 믹스견이 오늘 보호소에 얼마나 있고, AI는 어느 질문에서 믹스견을 꼽는가. 믹스견을 가장 많이 꼽은 질문과 나머지 질문을 갈라 센다.
 * dogBreeds는 오늘 보호소의 개마다의 품종(Breed.key, 믹스견은 'mix', 못 이으면 null). 수는 모두 여기서 센다.
 * 수를 나란히 놓을 뿐이다. 한쪽이 다른 쪽의 까닭이라고 말하지 않는다. 주마다 수가 바뀌어도 맞는 문장이어야 하므로 많다, 적다고 적지 않는다.
 */
export function pickFact(answers: Answer[], breeds: Breed[], dogBreeds: (string | null)[]): Fact {
  const recent = recentAnswers(answers)
  if (!recent.length) return { text: '', links: [], week: '', bars: [] }
  const week = recent[0].week
  if (!dogBreeds.length) return { text: '', links: [], week, bars: [] }

  // 여러 이름이 든 답과 부적합하다는 답도 품종 머리와 같은 기준으로 센다.
  const talk = buildTalk(recent, breeds)
  const top = new Set([...talk.values()].filter(t => t.breed !== 'mix' && t.recAnswers >= TOP_MIN).map(t => t.breed))
  const count = (test: (key: string | null) => boolean) => dogBreeds.filter(test).length
  const share = (n: number) => `${num(n)}마리(${Math.round(n / dogBreeds.length * 100)}%)`
  const mixDogs = count(key => key === 'mix')

  // 믹스견을 가장 많이 꼽은 질문(같으면 먼저 나온 질문)과 나머지 질문의 합
  const questions = talk.get('mix')?.byQuestion ?? []
  const most = questions.reduce<(typeof questions)[number] | undefined>((a, b) => b.rec > (a?.rec ?? 0) ? b : a, undefined)
  const rest = questions.filter(q => q !== most)
  const restRec = rest.reduce((n, q) => n + q.rec, 0), restAnswers = rest.reduce((n, q) => n + q.answers, 0)

  return {
    text: `오늘 보호소의 강아지 ${num(dogBreeds.length)}마리 가운데 믹스견은 ${share(mixDogs)}입니다.`
      + (most ? ` AI는 ‘${most.text}’의 답 ${most.answers}편 중 ${most.rec}편에서 믹스견을 꼽았고,`
        + (rest.length ? ` 나머지 질문 ${rest.length}개의 답 ${restAnswers}편 중에서는 ${restRec}편에서 꼽았습니다.` : ' 다른 질문은 없습니다.')
        : ` AI 답 ${recent.length}편 중 0편이 믹스견을 꼽았습니다.`)
      + ` AI가 ${TOP_MIN}편 이상 꼽은 다른 품종 ${top.size}개로 기록된 강아지는 모두 합해 ${share(count(key => key !== null && top.has(key)))}입니다.`,
    links: most ? [{ label: most.text, url: most.url }] : [],
    week,
    bars: [
      { label: '오늘 보호소의 강아지 가운데 믹스견', n: mixDogs, of: dogBreeds.length, unit: '마리' },
      ...(most ? [{ label: `‘${most.text}’의 답 가운데 믹스견을 꼽은 답`, n: most.rec, of: most.answers, unit: '편' }] : []),
      ...(most && rest.length ? [{ label: `나머지 질문 ${rest.length}개의 답 가운데 믹스견을 꼽은 답`, n: restRec, of: restAnswers, unit: '편' }] : []),
    ],
  }
}
