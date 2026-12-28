import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { breedOf, breedWord } from './names.ts'
import { trimResult } from './trim.ts'
import type { Breed, BreedTalk, CareQuestion, ShelterTalk, TalkLine, Topic, WeekQuestion } from './types.ts'

export interface Answer {
  q: string
  qText: string
  qUrl: string
  week: string
  model: string
  text: string
  entities: string[]
  /** entities와 같은 순서의 GenRank 주소 이름 */
  slugs?: string[]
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
        answers.push({ q, qText, qUrl, week, model: service(row.model), text: row.text, entities: row.entities.map(e => e.name), slugs: row.entities.map(e => e.slug) })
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
  미용: /미용(?!비)|빗질|털(?:은|을|이)? (?:꾸준히 )?관리|털관리|엉[키킴킬킨켜킵]|그루밍|브러싱/,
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
export const caution = /다만|그러나|(?<![가-힣])(?:하지만|주의|유의|단,)|필요|필수|어렵|어려|취약|부담|조심|단점|위험|예방(?!접종)|약[한해하합함]|(?<!운동 ?)신경|해야|줘야|주어야|들여야|시켜야|감안|까다[롭로]|중요|쉽게 엉|심[한합하해함]|손이 (?:꽤 |많이 )?[가갑]|[을릴길킬질들될날힐] 수 있|생기기 쉽|지 않도록/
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
  // ‘푸들, 비숑, 슈나우저처럼’은 앞의 품종까지 모두 비교 대상이다.
  const comparison = /^(?:(?:[,·/]|이?나)[가-힣,·/]+)?(?:처럼|보다|에비해|[과와](?:비슷|달리|마찬가지))/
  return (text: string, includeComparisons = false) => {
    const plain = text.normalize('NFC').replace(/\s/g, '').toLowerCase()
    const hits = new Set<string>()
    const rest = plain.replace(pattern, (name, offset) => {
      if (includeComparisons || !comparison.test(plain.slice(offset + name.length))) hits.add(keys.get(name)!)
      return ''
    })
    return { breeds: hits, rest, hasName: rest !== plain }
  }
}

const SHELTER = /보호소|유기견|유기동물|임시 ?보호|보호견|구조 ?단체/
/** 품종을 물은 답 가운데 보호소나 유기견을 말한 답을 질문마다 세고, 그 문장을 새 주부터 모은다. 인용한 글의 제목 줄([1] …)은 답의 말이 아니므로 뺀다 */
export function shelterTalk(answers: Answer[]): ShelterTalk {
  const recent = recentAnswers(answers)
  const byQuestion = new Map<string, ShelterTalk['byQuestion'][number]>()
  const lines: TalkLine[] = []
  for (const a of recent) {
    if (!byQuestion.has(a.q)) byQuestion.set(a.q, { q: a.q, text: a.qText, url: a.qUrl, said: 0, answers: 0 })
    const row = byQuestion.get(a.q)!
    row.answers++
    const found = a.text.split('\n').filter(l => !/^\s*\[\d+\]/.test(l)).flatMap(l => clean(l).split(/(?<=[.!?。])\s+/)).filter(s => SHELTER.test(s))
    if (!found.length) continue
    row.said++
    // 화면에 옮길 것은 마침표로 끝나는 온전한 문장만
    lines.push(...found.filter(s => /[요다]\.$/.test(s)).map(text => ({ breed: '', q: a.q, week: a.week, model: a.model, text, topics: [], caveat: false })))
  }
  const rows = [...byQuestion.values()].sort((a, b) => b.said - a.said)
  return { answers: recent.length, said: rows.reduce((n, r) => n + r.said, 0), byQuestion: rows, lines }
}

/** "다만"의 주제마다 GenRank의 돌봄 질문 하나: 질문의 글에 그 주제의 이름이 그대로 든 첫 질문(낱말 규칙으로 고르면 '운동량'이 산책 신발 질문에 이어진다). 순서는 GenRank의 목록 그대로다 */
export function careFor(questions: CareQuestion[]): Partial<Record<Topic, { text: string; url: string }>> {
  const dogs = questions.filter(q => !/고양이|캣|장례|햄스터|토끼|앵무새|어항/.test(q.text))
  return Object.fromEntries(topics.flatMap(t => {
    const q = dogs.find(q => q.text.includes(t))
    return q ? [[t, { text: q.text, url: 'https://www.genrank.com/ko-kr/q/' + encodeURIComponent(q.slug) }]] : []
  }))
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
  // 품종마다 답에 가장 많이 나온 GenRank 이름의 쪽(푸들에는 '토이 푸들'도 묶이므로 많이 나온 것을 고른다)
  const pages = new Map<string, Map<string, number>>()
  for (const answer of recent) {
    const { q, week, model } = answer
    const recommended = new Set(answer.entities.map(n => entityKeys.get(n)!).filter(Boolean))
    answer.slugs?.forEach((slug, i) => {
      const key = entityKeys.get(answer.entities[i])
      if (!key || !slug) return
      const seen = pages.get(key) ?? pages.set(key, new Map()).get(key)!
      seen.set(slug, (seen.get(slug) ?? 0) + 1)
    })
    const denied = new Set<string>()
    const lines = new Map<string, TalkLine[]>()
    let section: string | undefined
    let afterHeading = false
    const rawLines = answer.text.split('\n')
    for (const [index, raw] of rawLines.entries()) {
      if (/^\s*(?:\[\d+\]|-{3,}\s*$)/.test(raw)) {
        section = undefined
        continue
      }
      const table = raw.includes('|')
      const cells = raw.split('|').map(clean).filter(Boolean)
      const text = cells.join(' ')
      if (!text) {
        // 제목 직후나 목록 사이의 빈 줄은 품종 설명을 끊지 않는다.
        if (!afterHeading && !/^\s*[-+*•]\s/.test(rawLines[index + 1] ?? '')) section = undefined
        continue
      }
      afterHeading = false
      const hit = mentions(text)
      const heading = /^\s*#{1,6}\s/.test(raw)
      const bold = /^\s*(?:[-+*•]\s+)?\*\*[^*]+\*\*:?\s*$/.test(raw)
      if (bold && !hit.breeds.size && text.endsWith(':')) continue
      if (!table && (heading || bold || /^\s*\d+[.)](?!\d)/.test(raw))) {
        const label = (heading ? text.split(/[:：—]/, 1)[0] : text)
          .replace(/^\d+위?[.)]?\s*/, '').replace(/\([^()]*\)/g, '').trim()
        const title = mentions(label)
        section = undefined
        if (!breedWord(title.rest) && title.breeds.size === 1) [section] = title.breeds
        else if (title.breeds.size < 2 && /^[가-힣 ]+$/.test(label)) section = breedOf(label, breeds) ?? undefined
        if (heading || section || (bold && !hit.breeds.size)) {
          afterHeading = heading || bold
          continue
        }
      }
      if (!table && !hit.breeds.size && section) hit.breeds.add(section)
      if (negative.test(text)) {
        const targets = !hit.hasName && !hit.breeds.size && recommended.size === 1 ? recommended : hit.breeds
        for (const key of targets) denied.add(key)
        continue
      }
      if (/\?$|[★☆]|\p{Extended_Pictographic}|[a-zA-Z0-9-]{20,}/u.test(text)) continue
      if (hit.breeds.size !== 1 || !/[가-힣]{3}/.test(hit.rest.replace(/\([^()]*\)/g, ''))) continue
      const [breed] = hit.breeds
      if (!recommended.has(breed)) continue
      let quotes: string[]
      if (table) {
        quotes = cells.filter((cell, i) => {
          if (i === 0 && /^\d+[위.)]?$/.test(cell)) return false
          const { breeds, rest } = mentions(cell)
          return !breeds.size || !!breedWord(rest) || caution.test(rest)
        })
      } else {
        // 품종이 처음 나오는 문장 앞의 일반 설명은 그 품종에 붙이지 않는다.
        quotes = text.split(/(?<=[.!?。])\s+/)
        if (breed !== section) quotes = quotes.slice(quotes.findIndex(s => mentions(s).breeds.has(breed)))
      }
      if (!quotes.length) continue
      const source = { breed, q, week, model, table }
      if (!lines.has(breed)) lines.set(breed, [])
      const rows = lines.get(breed)!
      const before = rows.length
      // 주제는 주의 표현이 있는 구절에서만 찾고 인용은 문장이나 표 한 칸을 온전히 남긴다.
      for (const quote of quotes) {
        const warnings = quote.split(/(?<!단),|[·/!?。→]|\.(?!\d)|(?<=지만|으나|편이고|지 않고|있고|있거나|수 있어|많고) /)
          .map(part => part.trim().replace(/^\(([^()]*)\)?$/, '$1'))
          .filter(part => caution.test(part) && !negatedCaution.test(part))
          .filter(part => !part.includes('계열') || mentions(part).breeds.has(breed))
        if (!warnings.length) continue
        const matched = topics.filter(t => warnings.some(part => rules[t].test(part)))
        rows.push({ ...source, text: quote, topics: matched, caveat: true })
      }
      if (rows.length === before) {
        const quote = quotes.join(table ? ' · ' : ' ')
        rows.push({ ...source, text: quote, topics: topics.filter(t => rules[t].test(quote)), caveat: false })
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
  // 인용을 놓쳤을 수 있으므로 ‘처음’ 판정은 비교 대상까지 포함해 앞선 답 한 편씩 통째로 본다.
  const earlier = recent.filter(a => a.week !== recent[0].week).map(a => {
    const text = clean(a.text)
    return { text, breeds: mentions(text, true).breeds }
  })
  for (const summary of talk.values()) {
    const slug = [...pages.get(summary.breed) ?? []].sort((a, b) => b[1] - a[1])[0]?.[0]
    if (slug) summary.page = 'https://www.genrank.com/ko-kr/e/' + encodeURIComponent(slug)
    // 같은 주의가 한 문장이나 한 칸에 두 번 나와도 화면에 인용할 구절은 하나다.
    summary.caveats = summary.caveats.map(c => ({ ...c, phrases: c.lines.length })).sort((a, b) => a.said - b.said)
    summary.newThisWeek = summary.caveats
      .filter(c => c.lines.every(l => l.week === recent[0].week)
        && !earlier.some(a => a.breeds.has(summary.breed) && rules[c.topic].test(a.text)))
      .map(c => c.topic)
  }
  return talk
}
