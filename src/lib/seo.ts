// 검색 결과와 공유 미리보기에 나가는 제목, 설명, 주소. 글은 이스케이프하지 않고 돌려준다(틀이 속성에 넣을 때 한다).
import type { SiteData } from './types.ts'
import { absentLine, countLine, josa, num, questionLine, saidCaveats } from './render.ts'

export const NAME = '새로운 가족을 찾습니다'
/** 부제 */
export const SUB = 'AI가 꼽은 그 품종, 오늘 보호소에서는'
/** 누가 언제 여는가 */
export const WHO = '강아지를 처음 키우려는 분이 품종을 정하기 전에 엽니다.'
/** 하는 일 한 줄(얻는 것을 앞에 둔다) */
export const ONE_LINE = '사진 한 장이면 오늘 보호소에 있는 닮은 강아지를 찾아 드립니다. AI가 그 품종을 두고 말한 주의점도 함께 봅니다.'

/** noindex: 검색에 내지 않는 쪽(404). path와 og는 base 아래의 경로 */
export type PageMeta = { title: string; description: string; path: string; og: string; noindex?: boolean }

/** 4주 창의 답 전체 수(품종마다 같은 값이다) */
export const answersOf = (site: SiteData) => Object.values(site.talk)[0]?.answers ?? 0

/** key는 품종 쪽의 Breed.key 또는 질문 쪽의 질문 slug, recorded는 그 품종으로 기록된 개의 수 */
export function pageMeta(kind: 'home' | 'breed' | 'question' | 'about', site: SiteData, key?: string, recorded = 0): PageMeta {
  if (kind === 'breed') {
    const breed = site.breeds.find(b => b.key === key)!
    const talk = site.talk[breed.key]
    const buts = saidCaveats(talk).map(c => `${c.topic} ${num(c.said)}편`).join(', ')
    const said = talk.recAnswers > 0
    return {
      title: said ? `${breed.ko}: AI가 꼽으며 붙인 “다만”과 오늘의 보호소 | ${NAME}` : `${breed.ko}: 오늘 보호소에 기록된 강아지 | ${NAME}`,
      description: `${said ? `${countLine(talk)}.` : absentLine(talk.answers)}${buts ? ` 꼽은 답에 붙은 주의점: ${buts}.` : ''} 오늘 보호소에 ${breed.ko}${josa(breed.ko, '으로', '로')} 기록된 강아지 ${num(recorded)}마리.`,
      path: `breed/${breed.key}/`,
      og: `og/breed/${breed.key}.png`,
    }
  }
  if (kind === 'question') {
    const { text } = site.questions.find(x => x.q === key)!
    return {
      title: `${text} AI가 꼽은 품종과 오늘의 보호소 | ${NAME}`,
      description: `${questionLine(site, key!)}. 품종마다 오늘 보호소에 기록된 강아지의 수와 AI가 붙인 “다만”을 함께 봅니다.`,
      path: `question/${key}/`,
      og: `og/question/${key}.png`,
    }
  }
  if (kind === 'about') {
    return {
      title: `자료와 재는 법 | ${NAME}`,
      description: 'GenRank의 AI 답과 국가동물보호정보시스템의 공고를 언제 받아 어떻게 세는지, 사진의 닮음을 어떻게 재고 어디까지 믿을 수 있는지 적었습니다.',
      path: 'about/',
      og: 'og/about.png',
    }
  }
  const s = site.stats
  return {
    title: `${NAME} — ${SUB}`,
    description: `${ONE_LINE} AI 답 ${num(answersOf(site))}편과 오늘 보호소의 강아지 ${num(s.notice + s.protect)}마리(공고 중 ${num(s.notice)}, 공고가 끝나 보호 중 ${num(s.protect)}).`,
    path: '',
    og: 'og/home.png',
  }
}
