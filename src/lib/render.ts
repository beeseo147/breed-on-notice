// 화면의 줄을 글자(HTML)로 만든다. 빌드(첫 HTML)와 브라우저(결과)가 같은 함수를 쓴다. DOM과 Node API를 쓰지 않는다.
// 자료에서 온 글은 모두 여기서 이스케이프한다.
import type { Breed, BreedTalk, Dog, Fact, Shelter, ShelterTalk, SiteData, TalkLine, Topic } from './types.ts'

export const GENRANK = 'https://www.genrank.com/ko-kr/c/animals-dogs'
export const SHELTER_SOURCE = '국가동물보호정보시스템(농림축산검역본부)'
export const SHELTER_HOME = 'https://www.animal.go.kr/'
export const noticeUrl = (id: string) =>
  `https://www.animal.go.kr/front/awtis/public/publicDtl.do?desertionNo=${encodeURIComponent(id)}&menuNo=1000000055`

/** 사이트 안 주소. base는 `/` 또는 `/저장소 이름/` */
export const href = (base: string, path: string) => base.replace(/\/?$/, '/') + path
/** 화면에 내는 품종 이름: 끝의 괄호 설명을 뺀다(`포인터 (개)` → `포인터`). 이름을 잇거나 고치지는 않는다 */
export const shownName = (ko: string) => ko.replace(/\s*\([^()]*\)\s*$/, '') || ko
/** site.json을 읽는 자리. 품종 이름을 화면에 내는 꼴로 바꿔 둔다(쪽마다 따로 다듬지 않게) */
export function siteOf(data: unknown): SiteData {
  const site = data as SiteData
  return { ...site, breeds: site.breeds.map(b => ({ ...b, ko: shownName(b.ko) })) }
}
/** 첫 화면의 칩과 표에 보이는 품종: AI 답에 10편 이상 나온 품종 */
export const chipBreeds = (site: SiteData): Breed[] => site.breeds.filter(b => (site.talk[b.key]?.recAnswers ?? 0) >= 10)
/** 오늘 개가 기록된 품종(Dog.breed의 모음) */
export const recordedOf = (dogs: Pick<Dog, 'breed'>[]) => new Set(dogs.map(d => d.breed))
/** 품종 쪽을 만드는 품종: AI 답에 1편 이상 나왔거나 오늘 그 품종으로 기록된 개가 1마리 이상인 품종 전부. 칩과 표의 조건(chipBreeds)과 따로 둔다 */
export const pageBreeds = (site: SiteData, recorded: Set<string | null>): Breed[] =>
  site.breeds.filter(b => (site.talk[b.key]?.recAnswers ?? 0) >= 1 || recorded.has(b.key))
/** 답에 나오지 않은 품종의 머리 한 줄 */
export const absentLine = (answers = 0) => `AI 답${answers ? ` ${num(answers)}편` : ''}에 이 품종은 나오지 않았습니다.`
/** GenRank의 가장 새 측정 주가 오늘보다 9일 넘게 앞이면 알리는 글(아니면 빈 글). 주마다 받으므로 7일까지는 늦은 것이 아니다 */
export const lateWeek = (week: string, day: string) => (days(week, day) > 9 ? `이번 주 GenRank 측정을 아직 받지 못했습니다. 마지막 측정 주: ${md(week)}` : '')

/** 화면의 수: 쉼표를 한 가지로(2,976) */
export const num = (x: number) => x.toLocaleString('ko-KR')

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => ESC[c])
/** 바깥으로 나가는 링크. 결과 화면(내 사진)이 사라지지 않게 새 창으로 연다 */
const out = (url: string, cls = '') => `<a${cls ? ` class="${cls}"` : ''} href="${esc(url)}" target="_blank" rel="noopener"`

/** 사실 한 줄: 문장 속의 질문 글을 그 질문의 GenRank 원본으로 잇는다. 문장에 없는 질문은 뒤에 붙인다 */
export function factHtml(fact: Pick<Fact, 'text' | 'links'>): string {
  let html = esc(fact.text)
  const rest: string[] = []
  for (const l of fact.links) {
    const a = `${out(l.url)}>${esc(l.label)}</a>`
    if (html.includes(esc(l.label))) html = html.replace(esc(l.label), () => a)
    else rest.push(a)
  }
  return html + (rest.length ? ` (질문 원본: ${rest.join(', ')})` : '')
}

/** 끝 글자의 받침으로 조사를 고른다. 한글로 끝나지 않으면 둘 다 적는다 */
export function josa(word: string, withFinal: string, without: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  if (!(code >= 0 && code <= 11171)) return `${withFinal}(${without})`
  const final = code % 28
  return final === 0 || (withFinal === '으로' && final === 8) ? without : withFinal
}

/** `2026-12-20` → `12월 20일` */
export const md = (day: string) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`
/** 한국 시각의 오늘 `YYYY-MM-DD` */
export const today = (now = Date.now()) => new Date(now + 9 * 36e5).toISOString().slice(0, 10)
/** 받은 시각(ISO) → `12월 24일 04:12`(한국 시각). 읽지 못하면 받은 글 그대로 */
export function stamp(iso: string): string {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return iso
  const kst = new Date(t + 9 * 36e5).toISOString()
  return `${md(kst.slice(0, 10))} ${kst.slice(11, 16)}`
}
function days(from: string, to: string) { return Math.round((Date.parse(to) - Date.parse(from)) / 864e5) }

/** 공고 종료일은 소유자를 찾는 기간의 끝이다. 끝이나 위험처럼 쓰지 않는다. 보호 중인 개도 입양이 정해졌을 수 있어 "가능"이라고 단정하지 않는다 */
export function statusText(dog: Pick<Dog, 'state' | 'end'>, day: string): string {
  if (dog.state === 'protect') return '공고 끝남 · 입양은 보호소에 문의'
  const left = days(day, dog.end)
  return left > 0 ? `공고 ${left}일 남음` : left === 0 ? '공고 오늘까지' : '공고 종료일이 지났습니다. 보호소에 확인해 주세요'
}

/** 개 한 줄(공고 쪽지)의 맨 위: 상태 도장의 글과 공고 줄. 뜻풀이(statusNote)는 목록 위에 한 번만 적는다 */
export function statusTag(dog: Pick<Dog, 'state' | 'end'>, day: string): [string, string] {
  if (dog.state === 'protect') return ['보호 중', `공고 ${md(dog.end)} 끝남`]
  const left = days(day, dog.end)
  const until = `공고 ${md(dog.end)}까지`
  return left > 0 ? [`공고 ${left}일 남음`, until] : left === 0 ? ['공고 오늘까지', until] : ['공고 종료일 지남', `${until} · 보호소에 확인해 주세요`]
}
/** 꼬리표 "보호 중"의 뜻. 보호 중이어도 입양이 정해졌을 수 있어 "가능"이라고 하지 않는다 */
export const statusNote = '“보호 중”은 공고 기간이 끝나 보호소에서 지내는 강아지입니다. 입양은 보호소에 문의해 주세요.'

export function dogFacts(dog: Pick<Dog, 'born' | 'puppy' | 'kg' | 'sex'>): string {
  return [
    dog.born ? `${dog.born}년생${dog.puppy ? '(60일 미만)' : ''}` : dog.puppy ? '60일 미만' : '',
    dog.kg ? `${dog.kg}kg` : '',
    dog.sex === 'M' ? '수컷' : dog.sex === 'F' ? '암컷' : '',
  ].filter(Boolean).join(' · ')
}

/** 카카오맵의 공개 링크: 좌표가 있으면 길찾기, 없으면 주소로 찾기 */
export function mapUrl(s: Pick<Shelter, 'name' | 'addr' | 'lat' | 'lng'>): string {
  return s.lat !== null && s.lng !== null
    ? `https://map.kakao.com/link/to/${encodeURIComponent(s.name.replaceAll(',', ' '))},${s.lat},${s.lng}`
    : `https://map.kakao.com/link/search/${encodeURIComponent(s.addr)}`
}

export type RowOpts = {
  /** 오늘(한국 날짜) */
  day: string
  /** 보호소 사진을 보일지(SHOW_PHOTOS=0이면 false) */
  photos: boolean
  kept?: boolean
  /** 내 사진의 주소. 있으면 보호소 사진과 나란히 두고, 글은 그 아래에 둔다 */
  mine?: string
  /** 가까운 순으로 늘어놓았는데 이 보호소의 좌표가 없다("거리 모름"이라고 적는다) */
  lost?: boolean
  /** 목록의 맨 앞 한 마리: 사진을 크게 보인다 */
  big?: boolean
  /** 화면 맨 위에 오는 사진: 미루지 않고 먼저 받는다(결과의 큰 한 마리) */
  first?: boolean
}

/** 공유할 글: 어느 지역 보호소의 어떤 개이고 공고가 언제까지인지. 사진은 공유하지 않는다 */
export const shareText = (dog: Pick<Dog, 'org' | 'kind' | 'state' | 'end'>, day: string) => `${dog.org} 보호소의 ${dog.kind}, ${statusTag(dog, day)[1].split(' · ')[0]}`

export const keepText = (kept: boolean) => (kept ? '기억해 둠' : '기억해 두기')
/** 기억해 두기 단추. 읽는 이름에는 어느 개인지가 들어간다(같은 이름의 단추가 줄마다 있다) */
export const keepButton = (dog: Pick<Dog, 'id' | 'kind' | 'org'>, kept: boolean) =>
  `<button class="btn" type="button" data-keep="${esc(dog.id)}" data-kind="${esc(dog.kind)}" data-org="${esc(dog.org)}" aria-pressed="${kept}" aria-label="${keepText(kept)}: ${esc(dog.kind)}, ${esc(dog.org)}">${keepText(kept)}</button>`

/** 개 한 마리에 바로 할 수 있는 일: 보호소 전화(번호가 없으면 공고 원문으로), 물을 말, 기억해 두기. 개 한 줄과 첫 화면의 견본이 같이 쓴다 */
export const dogActs = (dog: Dog, shelter: Shelter | undefined, kept = false) => {
  const which = esc(`${dog.kind}, ${shelter?.name ?? dog.org}, 확인 번호 끝 ${dog.id.slice(-4)}`)   // 같은 품종, 같은 곳의 두 마리를 가른다
  return (shelter?.tel ? `<a class="btn" href="tel:${esc(shelter.tel.replace(/[^\d+]/g, ''))}" aria-label="보호소 전화: ${which}">보호소 전화</a>` : `${out(noticeUrl(dog.id), 'btn')} aria-label="공고에서 전화 확인: ${which} (새 창)">공고에서 전화 확인</a>`)
    + `<button class="btn" type="button" data-copy="${esc(askDog(dog, shelter))}" aria-label="물을 말: ${which}">물을 말</button>` + keepButton(dog, kept)
}

/** 보호소의 운영 시각과 쉬는 날. `토요일+일요일` → `휴무 토요일, 일요일`. `연중무휴`는 쉬는 날이 아니므로 그대로 적는다. 지금이 그 시간인지는 브라우저가 data-*로 보고 덧붙인다 */
export function hoursLine(s: Shelter | undefined): string {
  const off = s?.closedDays ?? '', open = s?.open && s.close && s.open < s.close
  const text = [open && `평일 운영 ${s.open}~${s.close}`, off && (off.includes('무휴') ? off : `휴무 ${off.replaceAll('+', ', ')}`)].filter(Boolean).join(' · ')
  return text && `<p class="small hours" data-open="${open ? esc(s.open) : ''}" data-close="${open ? esc(s.close) : ''}" data-off="${esc(off)}">${esc(text)}</p>`
}
/**
 * 지금(한국 시각) 전화를 받지 않을 수 있는가. 자료의 운영 시각은 평일의 것이라, 연중무휴가 아니면 주말도 그렇다고 본다.
 * ponytail: 공휴일은 가리지 못한다(달력 자료가 없다). 그래서 글은 "아닐 수 있습니다"로만 적는다
 */
export function maybeClosed(open: string, close: string, off: string, now = Date.now()): boolean {
  const kst = new Date(now + 9 * 36e5), day = kst.getUTCDay(), time = kst.toISOString().slice(11, 16)
  if (off.includes(`${'일월화수목금토'[day]}요일`) || (day % 6 === 0 && !off.includes('무휴'))) return true
  return !!open && !!close && (time < open || time >= close)
}

/** 이 개에 대해 보호소에 물을 말. 유기번호와 보호소 이름을 적어 어느 개인지 바로 알 수 있게 한다 */
export function askDog(dog: Dog, shelter: Shelter | undefined): string {
  return [
    `${shelter ? `${shelter.name}에서 보호 중인 ` : ''}${dog.kind}(유기번호 ${dog.id}, ${dog.org})의 공고를 보고 연락드립니다.`,
    '지금도 보호 중인가요?',
    dog.state === 'notice' ? `공고가 끝나는 ${md(dog.end)} 뒤에 입양을 문의할 수 있나요?` : '입양 절차와 방문할 수 있는 때를 알려 주세요.',
    '건강 상태와 성격은 어떤가요?',
  ].map((line, i) => (i ? `${i}. ${line}` : line)).join('\n') + `\n공고 원문: ${noticeUrl(dog.id)}`
}

/** 개 한 줄. 사진과 이름은 공고 원문으로 간다 */
export function dogRow(dog: Dog, shelter: Shelter | undefined, o: RowOpts): string {
  const notice = noticeUrl(dog.id)
  const photo = !o.photos ? `${out(notice, 'ph ph-none')}>공고 원문에서 사진 보기</a>`
    : dog.photo ? `${out(notice)}><img class="ph" src="${esc(dog.photo)}" alt="보호소 사진: ${esc(dog.kind)}, ${esc(dog.org)}, 확인 번호 끝 ${esc(dog.id.slice(-4))}" width="96" height="96"${o.first ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}></a>`
    : `${out(notice, 'ph ph-none')}>사진이 없습니다. 공고 원문 보기</a>`
  const facts = dogFacts(dog)
  const [tag, when] = statusTag(dog, o.day)
  const more = [
    dog.color, dog.neuter === 'Y' ? '중성화함' : dog.neuter === 'N' ? '중성화 안 함' : '',
    dog.mark && `특징: ${dog.mark}`, dog.found && `발견: ${dog.found}`,
  ].filter(Boolean).join(' · ')
  const place = shelter && [shelter.name, shelter.addr].filter(Boolean).join(' · ')
  const calendar = dog.state === 'notice'
  // 공고 쪽지: 맨 위에 공고 줄과 상태 도장, 본문, 절취선(dog-cut) 아래에 단추
  return `<li class="dog${o.big ? ' dog-big' : ''}${o.mine ? ' dog-pair' : ''}" data-id="${esc(dog.id)}">`
    + `<p class="dog-top small"><span>${when}</span><span class="tag">${tag}</span></p>`
    + `<div class="dog-body"><div class="dog-ph">${o.mine ? `<img class="ph" src="${esc(o.mine)}" alt="내 사진" width="96" height="96">` : ''}${photo}</div>`
    + `<div class="dog-tx"><p class="dog-name">${out(notice)} aria-label="${esc(dog.kind)} 공고 원문: ${esc(dog.org)}, 확인 번호 ${esc(dog.id)} (새 창)">${esc(dog.kind)}</a>${facts ? ` <span class="dog-facts">${esc(facts)}</span>` : ''}</p>`
    + `<p class="small">${esc(dog.org)}${shelter ? ` · ${esc(shelter.name)}` : ''}${o.lost ? ' · 거리 모름' : ''}</p>`
    + `<p class="small soft">확인 번호 ${esc(dog.id)}</p>${hoursLine(shelter)}</div></div>`
    + `<div class="dog-cut"><div class="dog-act btn-row">${dogActs(dog, shelter, o.kept)}</div>`
    + `<details class="dog-more"><summary>${[shelter && '길찾기', calendar && '달력', '공유', '특징'].filter(Boolean).join(' · ')}<span class="vh">: ${esc(dog.kind)}, ${esc(dog.org)}</span></summary>`
    + (more ? `<p class="small">${esc(more)}</p>` : '')
    + (place ? `<p class="small">${esc(place)}</p>` : '')
    + `<div class="btn-row">${shelter ? `${out(mapUrl(shelter), 'btn')} aria-label="길찾기: ${esc(shelter.name)} (새 창)">길찾기</a>` : ''}`
    + (calendar ? `<button class="btn" type="button" data-ics="${esc(dog.id)}" data-end="${esc(dog.end)}" data-kind="${esc(dog.kind)}" data-org="${esc(dog.org)}">공고 끝나는 날 달력에 넣기</button>` : '')
    + `<button class="btn" type="button" data-share="${esc(shareText(dog, o.day))}" data-b="${esc(dog.breed ?? '')}" data-d="${esc(dog.id)}">공유</button>`
    + `</div><p class="small soft">가시기 전에 전화로 먼저 확인해 주세요.</p></details></div></li>`
}

/** 다시 왔을 때 맨 위의 한 줄: 기억해 둔 개의 지금 상태 */
export function keptLine(kept: { id: string; kind: string; org: string }, dog: Dog | undefined, day: string): string {
  const name = `${out(noticeUrl(kept.id), 'tap')}>${esc(kept.kind)}(${esc(kept.org)})</a>`
  return dog ? `${name}: ${statusText(dog, day)}` : `${name}: 오늘 목록에는 보이지 않습니다. 공고 원문에서 확인해 주세요`
}

/** 대표 문장: 글 문장을 먼저(표의 칸은 글 문장이 없을 때만), `알레르기: …`처럼 이름표로 시작하는 줄은 뒤로, 토막(20자가 안 되는 줄, 비율을 적은 줄)은 맨 뒤로, 그 안에서 가장 새 주의 것, 짧은 것 */
export function pickLine(lines: TalkLine[]): TalkLine | null {
  const scrap = (l: TalkLine) => (l.text.length < 20 || /\d\s*%/.test(l.text) ? 2 : /^[^.,:：]{1,15}[:：]/.test(l.text) ? 1 : 0)
  return [...lines].sort((a, b) => Number(fromTable(a)) - Number(fromTable(b)) || scrap(a) - scrap(b) || b.week.localeCompare(a.week) || a.text.length - b.text.length)[0] ?? null
}

/** 질문 하나의 답 수와, 그 답이 꼽은 품종(많이 꼽힌 순, 같으면 가나다순) */
export function askedBreeds(site: SiteData, q: string): { answers: number; rows: { breed: Breed; rec: number }[] } {
  const of = (b: Breed) => site.talk[b.key]?.byQuestion.find(x => x.q === q)
  return {
    answers: site.breeds.map(of).find(Boolean)?.answers ?? 0,
    rows: site.breeds.map(breed => ({ breed, rec: of(breed)?.rec ?? 0 })).filter(r => r.rec > 0).sort((a, b) => b.rec - a.rec || a.breed.ko.localeCompare(b.breed.ko, 'ko')),
  }
}
/** 질문 쪽의 머리 한 줄: 답이 몇 편이고 어떤 품종을 많이 꼽았는가 */
export function questionLine(site: SiteData, q: string): string {
  const { answers, rows } = askedBreeds(site, q)
  return `4주 동안의 AI 답 ${num(answers)}편이 품종 ${num(rows.length)}개를 꼽음` + (rows.length ? `: ${rows.slice(0, 3).map(r => `${r.breed.ko} ${num(r.rec)}편`).join(', ')}` : '')
}

type Questions = SiteData['questions']
/** 표에서 온 줄인가(TalkLine의 표시. 자료에 그 칸이 없으면 아니다) */
const fromTable = (line: TalkLine) => (line as TalkLine & { table?: boolean }).table === true
/** AI의 문장 하나: 문장, 어느 AI, 측정 주, 질문 원본 링크. 표의 칸은 문장이 아니므로 따옴표 없이 "표의 칸"이라고 밝힌다 */
export function quote(line: TalkLine, questions: Questions): string {
  const q = questions.find(x => x.q === line.q)
  return (fromTable(line) ? `<span class="cell">표의 칸: ${esc(line.text)}</span>` : `<q>${esc(line.text)}</q>`) + `<cite class="small soft">${esc(line.model)} · ${md(line.week)} 측정`
    + (q ? ` · ${out(q.url, 'tap')} aria-label="GenRank 질문 원본: ${esc(q.text)} (새 창)">GenRank 질문 원본</a>` : '') + `</cite>`
}

/** 그 품종을 꼽은 답의 수. 질문 가운데 권하는 질문이 아닌 것(많이 키우는 품종의 순위)이 있어 "권함"이 아니라 "꼽음"으로 적는다. "AI N곳이", "답 N편 중 M편"으로 적는다 */
export const countLine = (t: BreedTalk) => `AI ${t.models}곳이 4주 동안 답 ${num(t.answers)}편 중 ${num(t.recAnswers)}편에서 꼽음`
/** 그 품종이 가장 많이 나온 질문(꼽은 답이 없으면 없다). 품종 표의 답 수를 그 질문의 GenRank 원본에 잇는다 */
export const topQuestion = (t: BreedTalk): BreedTalk['byQuestion'][number] | undefined => [...t.byQuestion].sort((a, b) => b.rec - a.rec).find(q => q.rec > 0)
/** 믹스견의 머리에만: 꼽은 답이 어느 질문에 몰려 있는지 한 줄(질문 글은 원본 링크) */
export function mixNote(t: BreedTalk): string {
  const top = topQuestion(t)
  return t.breed === 'mix' && top ? `${num(t.recAnswers)}편 가운데 ${num(top.rec)}편은 ‘${out(top.url, 'tap')}>${esc(top.text)}</a>’에 대한 답입니다.` : ''
}
/** 주의점을 찾은 수. 답과 구절은 단위가 다르다. phrases는 자료가 구절 수를 주었는가(없으면 줄 수로 적는다). 다 실었으면 적지 않는다 */
export function foundLine(said: number, count: number, shown: number, phrases: boolean): string {
  if (count <= shown) return ''
  return phrases ? `답 ${num(said)}편에서 구절 ${num(count)}개를 찾았습니다. 그중 ${shown}개입니다.` : `답 ${num(said)}편에서 ${num(count)}줄을 찾았습니다. 그중 ${shown}줄입니다.`
}
/** 더 보기 단추의 글: 한 번에 step마리씩 더 보인다 */
export function moreLabel(total: number, shown: number, step: number): string {
  const left = total - shown
  return left <= 0 ? '' : left <= step ? `${num(left)}마리 더 보기` : `${step}마리 더 보기 · ${num(left)}마리 남음`
}
/** 출처 한 줄. 품종의 수 옆에서는 GenRank의 그 품종 쪽으로, 없으면 강아지 분야로 간다 */
export const sourceLine = (week: string, breed?: { ko: string; page?: string }) => `출처: ${breed?.page ? `${out(breed.page, 'tap')}>GenRank.com의 ${esc(breed.ko)} 쪽</a>` : `${out(GENRANK, 'tap')}>GenRank.com</a>`} · ${md(week)} 측정 주`
/** "다만"의 주제에 이어지는 GenRank의 돌봄 질문. 없으면 빈 글 */
export const careLine = (care: SiteData['care'], topic: Topic): string => {
  const q = care?.[topic]
  return q ? `<p class="small mt-24">이 걱정에 이어 볼 GenRank 질문: ${out(q.url, 'tap')}>${esc(q.text)}</a></p>` : ''
}
/** 보호소를 말한 문장: 새 주부터 서로 다른 AI의 것을 n개. q를 주면 그 질문의 것만. 너무 길거나 앞말이 없어 뜻이 안 서는 짧은 문장은 뺀다 */
export function shelterLines(t: ShelterTalk, n: number, q?: string): TalkLine[] {
  const seen = new Set<string>()
  return t.lines.filter(l => (!q || l.q === q) && l.text.length >= 30 && l.text.length <= 110).sort((a, b) => b.week.localeCompare(a.week) || a.text.length - b.text.length)
    .filter(l => !seen.has(l.model) && seen.add(l.model)).slice(0, n)
}
/** 화면에 낼 "다만": 꼽은 답 가운데 그 주의점을 말한 답이 있는 주제만, 많이 말해진 것부터 */
export const saidCaveats = (t: BreedTalk) => t.caveats.filter(c => c.said > 0 && c.lines.length > 0).sort((a, b) => b.said - a.said)
/** 결과의 머리에 내는 "다만"의 문턱: 꼽은 답 가운데 이만큼은 말한 주제만 낸다(한두 편짜리 곁가지를 맨 위에 두지 않는다). 품종 쪽에는 전부 싣는다 */
export const BUT_MIN = 3
/** 머리의 "다만": 문턱을 넘은 주제 가운데 많이 말해진 것부터 둘. 넘은 주제가 없으면 가장 많이 말해진 것 하나 */
export function headCaveats(t: BreedTalk): BreedTalk['caveats'] {
  const said = saidCaveats(t)
  const enough = said.filter(c => c.said >= BUT_MIN)
  return enough.length ? enough.slice(0, 2) : said.slice(0, 1)
}

// 주제마다 물을 말 한 줄(주제는 낱말 규칙이 가른 아홉 가지뿐이다. 품종마다 적는 글은 없다)
const ASK: Record<Topic, string> = {
  '미용': '미용은 얼마나 자주 해야 하나요?',
  '털 빠짐': '털은 얼마나 빠지나요?',
  '짖음': '짖음은 어느 정도인가요?',
  '분리불안': '혼자 있을 때는 어떻게 지내나요?',
  '운동량': '산책은 하루에 얼마나 필요한가요?',
  '훈련': '기본 훈련은 어디까지 되어 있나요?',
  '건강': '지금 건강 상태는 어떤가요? 앓은 병이 있나요?',
  '크기': '지금 체중은 얼마이고, 다 자라면 얼마나 커지나요?',
  '비용': '달마다 드는 비용은 어느 정도인가요?',
}
export function askText(ko: string, topics: Topic[]): string {
  return [`${ko}에 대해 여쭙니다.`, ...topics.map(t => ASK[t]), '지금도 보호 중인가요? 방문은 언제 가능한가요?']
    .map((line, i) => (i ? `${i}. ${line}` : line)).join('\n')
}

/** "꼽은 답 143편 중 47편": 주의점을 말한 답의 수. 강조는 형광 면 하나로 한다 */
export const saidMark = (t: BreedTalk, said: number) => `<mark class="hl small">꼽은 답 ${num(t.recAnswers)}편 중 ${num(said)}편</mark>`
/** 머리에 인용할 문장이 없는 품종: 그 품종이 나온 질문의 GenRank 원본을 잇는다 */
export function askedLine(t: BreedTalk): string {
  const asked = t.byQuestion.filter(q => q.rec > 0)
  return asked.length ? `나온 질문: ${asked.map(q => `${out(q.url, 'tap')}>${esc(q.text)}</a>`).join(', ')}` : ''
}

/** 칩과 표의 품종을 답에 많이 나온 순으로(같으면 가나다순) */
export const topBreeds = (site: SiteData): Breed[] =>
  chipBreeds(site).sort((a, b) => site.talk[b.key].recAnswers - site.talk[a.key].recAnswers || a.ko.localeCompare(b.ko, 'ko'))
/** 첫 화면의 품종 칩: 이름과 AI가 꼽은 답의 수. 스크립트가 없으면 품종 쪽으로 가는 링크다. 고른 칩에는 형광 면과 "고름"을 보인다 */
export const breedChips = (site: SiteData, base: string): string => topBreeds(site).map(b =>
  `<a class="chip" href="${esc(href(base, `breed/${b.key}/`))}" data-pick="${esc(b.key)}"><span class="chip-box"><b>${esc(b.ko)}</b> <span class="small">${num(site.talk[b.key].recAnswers)}편</span><span class="chip-on small">고름</span></span></a>`).join('')
/** 한글의 첫소리만(이탈리안 → ㅇㅌㄹㅇ). 한글이 아닌 글자는 그대로 */
export const initials = (s: string) => [...s].map(c => { const i = c.charCodeAt(0) - 0xac00; return i >= 0 && i <= 11171 ? 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[Math.floor(i / 588)] : c }).join('')
const plain = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s/g, '')
/** 품종 찾기: 이름의 일부, 낱말 첫머리부터의 첫소리(ㅇㅌㄹㅇ), 영어 이름, 다른 이름. 띄어쓰기는 보지 않는다. name은 이름들을 `|`로 이은 글 */
export function matchesBreed(name: string, query: string): boolean {
  const q = plain(query)
  if (!q) return true
  const first = (n: string) => { const words = initials(n.normalize('NFC')).split(/\s+/); return words.some((_, i) => words.slice(i).join('').startsWith(q)) }
  return name.split('|').some(n => plain(n).includes(q) || (/^[ㄱ-ㅎ]+$/.test(q) && first(n)))
}
/** [다른 품종]의 목록(가나다순). 칩에 있는 품종은 data-top을 붙여 처음에는 숨기고, 찾을 때만 나온다. 품종 쪽이 있으면 그 쪽으로 가는 링크다(스크립트가 있으면 그 자리에서 결과를 연다) */
export function otherBreeds(site: SiteData, base: string, recorded: Set<string | null>): string {
  const top = new Set(chipBreeds(site)), pages = new Set(pageBreeds(site, recorded))
  return [...site.breeds].sort((a, b) => a.ko.localeCompare(b.ko, 'ko')).map(b => {
    const rec = site.talk[b.key]?.recAnswers ?? 0
    const inner = `${esc(b.ko)}${rec ? ` <span class="small soft">${num(rec)}편</span>` : ''}`
    return `<li data-name="${esc([...new Set([b.ko, b.en ?? '', ...b.names])].filter(Boolean).join('|'))}"${top.has(b) ? ' data-top hidden' : ''}>` + (pages.has(b)
      ? `<a class="btn pick-row" href="${esc(href(base, `breed/${b.key}/`))}" data-pick="${esc(b.key)}">${inner}</a>`
      : `<button class="btn pick-row" type="button" data-pick="${esc(b.key)}">${inner}</button>`) + `</li>`
  }).join('')
}
/** 빈 결과: 왜 비었는지(why는 이스케이프한 글)와 바로 갈 곳. sized: 체중으로 걸러서 비었다 */
export const emptyGroup = (why: string, mix: boolean, sized = false) => `<p class="mt-8">${why}</p><div class="btn-row mt-8">`
  + (sized ? `<button class="btn" type="button" data-all-sizes>체중 모두 보기</button>` : '')
  + (mix ? `<button class="btn" type="button" data-pick="mix">믹스견 보기</button>` : '') + `<button class="btn" type="button" data-other>다른 품종 고르기</button></div>`
/** 화면 아래 막대의 글 */
export const savedLabel = (n: number) => `기억해 둔 강아지 ${num(n)}마리`

export type HeadOpts = {
  questions: Questions
  /** 가장 새 측정 주 */
  week: string
  /** 품종 쪽의 주소. 있으면 끝에 링크를 둔다 */
  more?: string
  care?: SiteData['care']
}

/** 품종의 머리(쪽지): 꼽은 답 수, AI의 말 한 줄, "다만" 한두 줄(headCaveats), 물을 말 복사 */
export function breedHead(ko: string, talk: BreedTalk | undefined, o: HeadOpts): string {
  const name = `<h3 class="slip-name">${esc(ko)}</h3>`
  if (!talk || !talk.recAnswers) {
    return `<div class="slip">${name}<p class="mt-8">${absentLine(talk?.answers)} 아래는 보호소의 기록입니다.</p>`
      + `<p class="small soft">${sourceLine(o.week)}</p></div>`
  }
  const praise = pickLine(talk.praise)
  const buts = headCaveats(talk)
  // 한 줄이 두 주제에 걸리면 둘째 "다만"에는 다른 줄을 고른다
  const used = new Set<string>()
  const lineOf = (lines: TalkLine[]) => {
    const line = pickLine(lines.filter(l => !used.has(l.text))) ?? pickLine(lines)!
    used.add(line.text)
    return line
  }
  const note = mixNote(talk)
  return `<div class="slip">${name}<p class="slip-count">${countLine(talk)}</p>${note ? `<p class="small">${note}</p>` : ''}<p class="small soft${note ? ' mt-24' : ''}">${sourceLine(o.week, { ko, page: talk.page })}</p>`
    + (praise ? `<p class="said">${quote(praise, o.questions)}</p>` : '')
    + (!praise && !buts.length && askedLine(talk) ? `<p class="small">${askedLine(talk)}</p>` : '')
    + (buts.length ? `<p class="but-h"><span class="tag">다만</span> <span class="small soft">돌볼 때 주의할 점</span></p>` : '')
    + buts.map(c => `<div class="but"><p><span class="but-topic">${esc(c.topic)}</span> ${saidMark(talk, c.said)}`
      + `${talk.newThisWeek.includes(c.topic) ? '<span class="small soft"> · 4주 안에서 이번 주에 처음 나옴</span>' : ''}</p><p class="said-text">${quote(lineOf(c.lines), o.questions)}</p>${careLine(o.care, c.topic)}</div>`).join('')
    + `<button class="btn" type="button" data-copy="${esc(askText(ko, buts.map(c => c.topic)))}">분양처·보호소에 물을 말로 복사</button>`
    + (o.more ? `<p class="small mt-8"><a class="tap" href="${esc(o.more)}">${esc(ko)}의 주의점 주제 전부와 질문별 수 보기</a></p>` : '')
    + `</div>`
}

/** data/heads.json: 브라우저가 품종을 고른 뒤 받는 것. 머리는 빌드가 미리 그려 둔다(브라우저는 GenRank 자료 전체를 받지 않는다) */
export type HeadsFile = { week: string; likeMin: number; heads: Record<string, { ko: string; rec: number; cand: boolean; html: string; fresh: Topic[] }> }
/** candidates는 사진 점수의 후보 품종(model.json의 breeds). 모르는 빌드에서는 모두 후보로 둔다. recorded는 오늘 개가 기록된 품종(품종 쪽이 있는지 가른다) */
export function buildHeads(site: SiteData, base: string, candidates?: Set<string>, recorded: Set<string | null> = new Set()): HeadsFile {
  const pages = new Set(pageBreeds(site, recorded).map(b => b.key))
  const breeds = site.breeds.some(b => b.key === 'mix') ? site.breeds : [...site.breeds, { key: 'mix', ko: '믹스견' }]
  return {
    week: site.fact.week, likeMin: site.stats.likeMin,
    heads: Object.fromEntries(breeds.map(b => [b.key, {
      ko: b.ko, rec: site.talk[b.key]?.recAnswers ?? 0, cand: candidates ? candidates.has(b.key) : true, fresh: site.talk[b.key]?.newThisWeek ?? [],
      html: breedHead(b.ko, site.talk[b.key], { questions: site.questions, week: site.fact.week, care: site.care, more: pages.has(b.key) ? href(base, `breed/${b.key}/`) : undefined }),
    }])),
  }
}

/**
 * 닮은 품종 셋 가운데 처음 펼칠 것. 첫째의 점수가 뚜렷하면(둘째가 그 절반이 안 되면) 첫째다.
 * 점수가 비슷한 품종끼리는 AI가 꼽은 답도 있고 오늘 그 품종으로 기록된 개도 있는 것, 없으면 꼽은 답이 있는 것, 그것도 없으면 첫째.
 * 셋의 순서는 바꾸지 않는다. recorded는 오늘 기록된 개가 있는 품종
 */
export function firstPick(like: [string, number][], heads: HeadsFile['heads'], recorded: Set<string | null>): string {
  const three = like.slice(0, 3).filter(([key, p]) => heads[key] && p >= like[0][1] / 2).map(([key]) => key)
  const said = three.filter(key => heads[key].rec > 0)
  return said.find(key => recorded.has(key)) ?? said[0] ?? three[0] ?? like[0][0]
}

/** 닮은 개 묶음에 붙는 한 줄: 그 가운데 믹스견의 수. 품종 이름으로만 찾았으면 놓쳤을 개다. 없으면 빈 글 */
export function mixLine(dogs: Pick<Dog, 'breed'>[]): string {
  const n = dogs.filter(d => d.breed === 'mix').length
  return n ? `<p class="mt-8"><strong>${n === dogs.length ? '모두' : `이 가운데 ${num(n)}마리는`} 믹스견입니다.</strong> 품종 이름으로만 찾으면 나오지 않습니다.</p>` : ''
}

/** 기준 아래여도 "그래도 가까운 개"로 낼 수 있는 가장 낮은 닮음 */
const CLOSE_MIN = 0.3

/** 몸무게로 거르기(보호소가 적은 지금 체중). 체중을 모르는 개는 고른 칸에 넣지 않는다 */
export const SIZES: Record<string, [string, number, number]> = { s: ['10kg 미만', 0, 10], m: ['10~25kg', 10, 25], l: ['25kg 이상', 25, Infinity] }
export const fitsSize = (dog: Pick<Dog, 'kg'>, size: string) => !SIZES[size] || (!!dog.kg && dog.kg >= SIZES[size][1] && dog.kg < SIZES[size][2])

/** 다시 왔을 때: 지난번 사진의 점수로 지금 닮은 개의 수와, 그 뒤 새로 들어온 수(fresh는 newSince가 센 것. 셀 수 없으면 null이고 적지 않는다) */
export const photoAgain = (alike: number, fresh: number | null) =>
  `지난번 사진과 닮은 강아지 ${num(alike)}마리` + (fresh === null ? '' : ` · 그 뒤 새로 들어온 ${num(fresh)}마리`)

/**
 * 개 묶음 둘: 그 품종으로 기록된 개, 닮은 개(기준 이상만. 기록된 개는 뺀다).
 * close는 기준을 넘는 개가 한 마리도 없을 때만 내는, 그래도 가장 가까운 여섯 마리(닮은 개라고 부르지 않는다).
 * ranked는 rankDogs의 결과(닮은 순). 믹스견이라고 했으면 사진이 있을 때는 닮은 개만, 없을 때는 믹스견으로 기록된 개만 낸다.
 */
export function groupDogs(dogs: Dog[], picked: string, ranked: { dog: Dog; score: number }[] | null, likeMin: number): { recorded: Dog[]; alike: Dog[]; close: Dog[] } {
  const near = (ranked ?? []).filter(r => r.score >= likeMin).map(r => r.dog)
  const mix = picked === 'mix', other = (d: Dog) => mix || d.breed !== picked
  const alike = near.filter(other)
  return {
    recorded: mix && ranked ? [] : dogs.filter(d => d.breed === picked), alike,
    close: alike.length ? [] : (ranked ?? []).filter(r => r.score >= CLOSE_MIN && other(r.dog)).slice(0, 6).map(r => r.dog),
  }
}

/** 결과의 두 묶음을 놓는 순서: 사진으로 찾았으면 닮은 개 묶음이 머리 바로 아래, 품종만 골랐으면 기록된 개 묶음이 먼저 */
export const inOrder = (byPhoto: boolean, recorded: string, alike: string) => (byPhoto ? alike + recorded : recorded + alike)

/** 관할의 시도(`경기도 양평군` → `경기도`) */
export const sidoOf = (org: string) => org.split(' ')[0]

type Point = { lat: number; lng: number }
/** 시도마다 그 시도 보호소 좌표의 평균. 위치 권한을 묻지 않고 "내 지역"에서 가까운 순을 내는 데 쓴다 */
export function centers(dogs: Dog[], shelters: Record<string, Shelter>): Record<string, Point> {
  const sum: Record<string, { lat: number; lng: number; n: number; seen: Set<string> }> = {}
  for (const d of dogs) {
    const s = shelters[d.shelter]
    if (!s || s.lat === null || s.lng === null) continue
    const c = sum[sidoOf(d.org)] ??= { lat: 0, lng: 0, n: 0, seen: new Set() }
    if (c.seen.has(s.id)) continue
    c.seen.add(s.id); c.lat += s.lat; c.lng += s.lng; c.n++
  }
  return Object.fromEntries(Object.entries(sum).map(([sido, c]) => [sido, { lat: c.lat / c.n, lng: c.lng / c.n }]))
}

const rad = (deg: number) => deg * Math.PI / 180
function km(a: Point, b: Point): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

/**
 * region이 없으면 공고 종료일이 이른 순, 있으면 그 시도 보호소들의 가운데에서 가까운 순(좌표가 없는 보호소는 거리를 모르므로 맨 뒤).
 * center는 전체 개로 낸 그 시도의 가운데(묶음이 작으면 묶음만으로는 못 낸다)
 */
/** 고를 수 있는 순서의 이름. 고르지 않으면 놓인 순서 그대로다 */
export const SORTS: Record<string, string> = { end: '공고가 곧 끝나는 순', old: '나이 많은 순', wait: '공고가 먼저 난 순' }
/** 고른 순서로 다시 놓는다. 값이 같은 개 사이에는 앞서 놓인 순서(닮은 순, 가까운 순)가 남는다. day는 오늘(YYYY-MM-DD) */
export function sortDogs(dogs: Dog[], how: string, day: string): Dog[] {
  const key = ({
    end: d => (d.end >= day ? d.end : `~${d.end}`),   // 공고 중인 개를 남은 날이 적은 순으로, 공고가 끝난 개는 그 뒤에
    old: d => d.born ?? Infinity,                      // 태어난 해를 모르는 개는 맨 뒤
    wait: d => d.start,
  } as Record<string, (d: Dog) => string | number>)[how]
  return key ? [...dogs].sort((a, b) => { const x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : 0 }) : dogs
}
export function orderDogs(dogs: Dog[], shelters: Record<string, Shelter>, region: string | null, center = region ? centers(dogs, shelters)[region] : undefined): Dog[] {
  const byEnd = (a: Dog, b: Dog) => a.end.localeCompare(b.end)
  if (!region) return [...dogs].sort(byEnd)
  const far = (d: Dog) => {
    const s = shelters[d.shelter]
    return center && s && s.lat !== null && s.lng !== null ? km(center, { lat: s.lat, lng: s.lng }) : Infinity
  }
  const dist = new Map(dogs.map(d => [d, far(d)]))
  return [...dogs].sort((a, b) => (dist.get(a)! - dist.get(b)! || 0) || byEnd(a, b))
}
