import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { breedOf, breedWord } from './names.ts'
import { trimResult } from './trim.ts'
import type { Breed, BreedTalk, TalkLine, Topic, WeekQuestion } from './types.ts'

export interface Answer {
  q: string
  qText: string
  qUrl: string
  week: string
  model: string
  text: string
  entities: string[]
}

export const AI_NOTE = '네이버 AI 브리핑과 AI 탭은 네이버로, 구글 AI 개요와 AI 모드는 구글 검색으로 묶고, ChatGPT·Claude·Gemini·Microsoft Copilot은 각각 한 곳으로 세며 답은 한 편씩 모두 셉니다.'

function service(model: string) {
  if (model.startsWith('openai/')) return 'ChatGPT'
  if (model.startsWith('anthropic/')) return 'Claude'
  if (model.startsWith('google/gemini')) return 'Gemini'
  if (model.startsWith('serpapi/naver-ai-')) return '네이버'
  if (model.startsWith('serpapi/google-ai-')) return '구글 검색'
  if (model === 'serpapi/bing-copilot') return 'Microsoft Copilot'
  return model
}

export function loadAnswers(dir = 'data/genrank'): Answer[] {
  const answers: Answer[] = []
  for (const file of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const data = JSON.parse(readFileSync(join(dir, file), 'utf8'))
    // 고정 자료는 API의 질문 한 건씩, 저장한 자료는 한 주씩 들어 있다.
    const questions: WeekQuestion[] = data.questions ?? [trimResult(data)]
    const week = data.week ?? data.week_start
    for (const { slug: q, text: qText, answers: rows } of questions) {
      const qUrl = 'https://www.genrank.com/ko-kr/q/' + encodeURIComponent(q)
      for (const row of rows) {
        answers.push({ q, qText, qUrl, week, model: service(row.model), text: row.text, entities: row.entities.map(e => e.name) })
      }
    }
  }
  return answers.sort((a, b) => b.week.localeCompare(a.week))
}

export function recentAnswers(answers: Answer[], window = 4) {
  const latest = answers.reduce((week, a) => a.week > week ? a.week : week, '')
  const start = Date.parse(latest) - (window - 1) * 7 * 86400000
  return answers.filter(a => Date.parse(a.week) >= start).sort((a, b) => b.week.localeCompare(a.week))
}

export const rules: Record<Topic, RegExp> = {
  미용: /미용(?!비)|빗질|털(?:은|을|이)? (?:꾸준히 )?관리|털관리|엉[키킴킬킨켜]|그루밍|브러싱/,
  '털 빠짐': /털 ?빠|털이 (?:잘 |거의 |덜 |많이 |적게 |비교적 |안 )*빠|털 ?날림|털갈이/,
  짖음: /짖/,
  분리불안: /분리 ?불안|혼자 (?:있|남|보내)/,
  운동량: /운동|산책(?! (?:시|중) )|활동량|에너지/,
  훈련: /훈련|교육|지능|영리|똑똑|고집|사회화/,
  건강: /건강|슬개골|호흡|숨쉬|더위|더운|질환|관절|유전|피부|눈물|디스크|심장|비만|질병|치석|잇몸|알레르기/,
  크기: /kg|㎏|킬로|(?<!같은 (?:일부 )?)[소중대]형|체중|크기|몸무게/i,
  비용: /비용|만 ?원|병원비|미용비|관리비|지출/,
}
const topics = Object.keys(rules) as Topic[]
export const caution = /다만|그러나|(?<![가-힣])(?:하지만|주의|유의)|필요|필수|어렵|어려|취약|부담|조심|단점|위험|예방(?!접종)|약[한해하합함]|신경|해야|줘야|주어야|감안|까다[롭로]|중요|쉽게 엉|심[한합하해함]|손이 (?:꽤 |많이 )?[가갑]|[을릴길킬질들될날힐] 수 있|생기기 쉽|지 않도록/
export const negatedCaution = /필요(?:하지 않|[가는도]? ?없)|어렵지 않|빠지지 않|좋은 선택|잘 맞[아습는음]|중요한 힌트|개체마다 다르|따라 달라|(?:^|\s)(?:적(?:[음은어고게습다]|지만|으며)|덜(?:[함한하해합]| |$)|없[음어는고습다]|낮[음은아고습다]|(?<!생기기 |엉키기 )(?:쉬[움운워]|쉽[고다습])|빠[름른르릅]|최소|뛰어[나난])/
export const negative = /부적합|비추천|추천하지 않|권하지 않|적합하지 않|추천하지 못/

function clean(line: string) {
  return line.replace(/^\s*(?:[-+*•]|\d+[.)])\s+/u, '')
    .replace(/\[(?:[\d, ]+|강조 표시 (?:시작|끝))\]|[*#>_\x60]|~~|\\(?=[()[\]+~!])/g, '')
    .replace(/(?<=[가-힣])\s+\d{1,2}\s+\.(?=\s|$)/g, '.').replace(/\s+/g, ' ').trim()
}

function mentionFinder(breeds: Breed[], entityKeys: Map<string, string>, answers: Answer[]) {
  // 이름을 잇지 못한 품종도 함께 나열되었는지 확인한다.
  const keys = new Map([...entityKeys].map(([name, key]) => [breedWord(name), key]))
  keys.delete('')
  for (const b of breeds) {
    for (const name of [b.ko, ...b.names]) {
      const word = breedWord(name)
      if (word) keys.set(word, b.key)
    }
  }
  // 목록과 본문의 표기가 다를 때는 답에서 강조한 이름만 같은 규칙으로 확인한다.
  const labels = new Set(answers.flatMap(a => Array.from(a.text.matchAll(/\*\*([가-힣 ]{2,24})\*\*/g), m => m[1])))
  for (const label of labels) {
    const word = breedWord(label)
    if (!word || keys.has(word)) continue
    const key = breedOf(label, breeds)
    if (key) keys.set(word, key)
  }
  // ‘보더 콜리’ 안의 ‘콜리’를 다른 품종으로 한 번 더 세지 않는다.
  const pattern = new RegExp([...keys.keys()].sort((a, b) => b.length - a.length).join('|'), 'gu')
  return (text: string) => {
    const plain = text.normalize('NFC').replace(/\s/g, '').toLowerCase()
    const hits = plain.match(pattern) ?? []
    return { breeds: new Set(hits.map(n => keys.get(n)!)), rest: plain.replace(pattern, '') }
  }
}

export function buildTalk(answers: Answer[], breeds: Breed[], window = 4): Map<string, BreedTalk> {
  const recent = recentAnswers(answers, window)
  const questions = [...Map.groupBy(recent, a => a.q)].map(([q, rows]) => ({
    q, text: rows[0].qText, url: rows[0].qUrl, rec: 0, answers: rows.length,
  }))
  const talk = new Map<string, BreedTalk>()
  const models = new Map<string, Set<string>>()
  for (const { key } of breeds) {
    models.set(key, new Set())
    talk.set(key, {
      breed: key, recAnswers: 0, answers: recent.length, models: 0,
      byQuestion: questions.map(q => ({ ...q })), praise: [], caveats: [], newThisWeek: [],
    })
  }
  if (!breeds.length) return talk

  const names = new Set(recent.flatMap(a => a.entities))
  const entityKeys = new Map([...names].map(name => [name, breedOf(name, breeds) ?? '']))
  const mentions = mentionFinder(breeds, entityKeys, recent)
  for (const answer of recent) {
    const { q, week, model } = answer
    const recommended = new Set(answer.entities.map(n => entityKeys.get(n)!).filter(Boolean))
    const denied = new Set<string>()
    const lines = new Map<string, TalkLine[]>()
    for (const raw of answer.text.split('\n')) {
      if (/^\s*(?:\[\d+\]|#{1,6}\s)/.test(raw)) continue
      const cells = raw.split('|').map(clean).filter(Boolean)
      let text = cells.join(' ')
      const hit = mentions(text)
      if (negative.test(text)) {
        const targets = !hit.breeds.size && recommended.size === 1 ? recommended : hit.breeds
        for (const key of targets) denied.add(key)
        continue
      }
      if (/\?$|[★☆]|\p{Extended_Pictographic}|[a-zA-Z0-9-]{20,}/u.test(text)) continue
      if (hit.breeds.size !== 1 || !/[가-힣]{3}/.test(hit.rest.replace(/\([^()]*\)/g, ''))) continue
      const [breed] = hit.breeds
      if (!recommended.has(breed)) continue
      if (raw.includes('|')) {
        text = cells.filter((cell, i) => {
          if (i === 0 && /^\d+[위.)]?$/.test(cell)) return false
          const { breeds, rest } = mentions(cell)
          return !breeds.size || !!breedWord(rest) || caution.test(rest)
        }).join(' · ')
      } else {
        // 품종이 처음 나오는 문장 앞의 일반 설명은 그 품종에 붙이지 않는다.
        const sentences = text.split(/(?<=[.!?。])\s+/)
        text = sentences.slice(sentences.findIndex(s => mentions(s).breeds.has(breed))).join(' ')
      }
      if (!text) continue
      // 한 칸의 ‘헛짖음 적음, 정기 미용 필수’에서 주의점은 미용뿐이다.
      const warnings = text.split(/[,·/!?。→]|\.(?!\d)|(?<=지만|으나|편이고|지 않고|있고|있거나|수 있어|많고) /)
        .map(part => part.trim().replace(/^\(([^()]*)\)?$/, '$1'))
        .filter(part => caution.test(part) && !negatedCaution.test(part))
        .filter(part => !part.includes('계열') || mentions(part).breeds.has(breed))
      if (!lines.has(breed)) lines.set(breed, [])
      for (const quote of warnings.length ? warnings : [text]) {
        const matched = topics.filter(t => rules[t].test(quote))
        lines.get(breed)!.push({ breed, q, week, model, text: quote, topics: matched, caveat: warnings.length > 0 })
      }
    }

    for (const key of recommended) {
      if (denied.has(key) && !lines.has(key)) continue
      const summary = talk.get(key)!
      summary.recAnswers++
      summary.models = models.get(key)!.add(model).size
      summary.byQuestion.find(row => row.q === q)!.rec++
      const said = new Set<Topic>()
      for (const line of lines.get(key) ?? []) {
        if (!line.caveat) {
          summary.praise.push(line)
          continue
        }
        for (const topic of line.topics) {
          let group = summary.caveats.find(c => c.topic === topic)
          if (!group) {
            group = { topic, said: 0, lines: [] }
            summary.caveats.push(group)
          }
          group.lines.push(line)
          if (!said.has(topic)) group.said++
          said.add(topic)
        }
      }
    }
  }
  for (const summary of talk.values()) {
    summary.caveats.sort((a, b) => a.said - b.said)
    summary.newThisWeek = summary.caveats.filter(c => c.lines.every(l => l.week === recent[0].week)).map(c => c.topic)
  }
  return talk
}
