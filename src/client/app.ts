// 화면의 스크립트. 모든 쪽: 기억해 두기와 아래 막대, 달력, 물을 말 복사, 공유, 깨진 사진, 낡은 자료 알림. 첫 화면: 사진·품종 고르기와 결과.
import { rankDogs } from '../lib/likeness.ts'
import type { Dog, DogsFile, ModelFile } from '../lib/types.ts'
import { centers, dogRow, emptyGroup, esc, firstPick, fitsSize, groupDogs, inOrder, josa, keepButton, keepText, keptLine, matchesBreed, maybeClosed, mixLine, moreLabel, noticeUrl, num, orderDogs, photoAgain, savedLabel, SHELTER_HOME, SHELTER_SOURCE, sidoOf, SIZES, SORTS, sortDogs, stamp, statusNote, today, type HeadsFile } from '../lib/render.ts'
import { recheckIcs } from './ics.ts'
import { forgetPhoto, newSince, readSaved, STORE_KEY, toggleKept, type Saved } from './state.ts'

const { base = '/', photos: photoFlag, at = '' } = document.body.dataset
const photos = photoFlag !== '0'
const day = today()
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null

// ── 기기 저장소
let saved: Saved = readSaved((() => { try { return localStorage.getItem(STORE_KEY) } catch { return null } })())
function save(next: Saved) {
  saved = next
  try { localStorage.setItem(STORE_KEY, JSON.stringify(next)) } catch { /* 저장이 막힌 브라우저에서는 이번 화면에서만 기억한다 */ }
}

// ── 자료 받기(고른 뒤에만). 실패는 담아 두지 않아서 다시 누르면 다시 받는다. 45초 안에 다 받지 못하면 실패로 친다(멈춘 연결에서 "받는 중"으로 남지 않게)
const fetched = new Map<string, Promise<unknown>>()
function get<T>(path: string): Promise<T> {
  let p = fetched.get(path) as Promise<T> | undefined
  if (!p) {
    p = fetch(base + path, { signal: AbortSignal.timeout(45_000) }).then(r => { if (!r.ok) throw new Error(`${path} ${r.status}`); return r.json() as Promise<T> })
    p.catch(() => fetched.delete(path))
    fetched.set(path, p)
  }
  return p
}
// 꼴이 다른 자료(와이파이 로그인 쪽이 대신 온 것 따위)는 받지 못한 것으로 친다
const getData = () => Promise.all([get<DogsFile>('data/dogs.json'), get<HeadsFile>('data/heads.json')]).then(d => {
  if (!Array.isArray(d[0]?.dogs) || !d[0].shelters || !d[1]?.heads) { fetched.clear(); throw new Error('자료의 꼴이 다릅니다') }
  return d
})

// ── 자료가 낡음: 받은 지 36시간이 넘었으면 받은 시각과 함께 알린다
const stale = $('stale')
if (stale && Date.now() - Date.parse(at) > 36 * 36e5) {
  stale.textContent = `자료가 낡았습니다. 보호소 자료를 받은 시각은 ${stamp(at)}입니다. 가시기 전에 공고 원문과 전화로 먼저 확인해 주세요.`
  stale.hidden = false
}

// ── 불러오지 못한 보호소 사진: 사진 자리에 글(공고 원문 링크 안에 있다)
// 내 사진(결과와, 읽는 동안의 미리보기)은 보호소 사진이 아니므로 건드리지 않는다. 미리보기는 고르기 전에 비어 있다
function noPhoto(img: HTMLImageElement) {
  if (!img.classList.contains('ph') || img.alt === '내 사진' || img.dataset.src) return   // data-src: 아직 받지 않기로 한 사진
  const text = document.createElement('span')
  text.className = 'ph ph-none'
  text.textContent = '사진을 불러오지 못했습니다. 공고 원문 보기'
  img.replaceWith(text)
}
document.addEventListener('error', e => { if (e.target instanceof HTMLImageElement) noPhoto(e.target) }, true)
for (const img of document.querySelectorAll<HTMLImageElement>('img.ph')) if (img.complete && !img.naturalWidth) noPhoto(img)

/** 지금이 보호소의 운영 시간이 아닐 수 있으면 운영 시각 앞에 그렇게 적는다 */
function markHours(root: ParentNode) {
  for (const p of root.querySelectorAll<HTMLElement>('.hours')) {
    const { open = '', close = '', off = '' } = p.dataset
    if (maybeClosed(open, close, off) && !p.querySelector('b')) p.insertAdjacentHTML('afterbegin', '<b>지금은 운영 시간이 아닐 수 있습니다</b>')
  }
}
markHours(document)

// ── 알림: 단추의 글을 잠깐 바꾸고, 같은 말을 화면 읽기 프로그램에도 알린다
const announcer = $('announce')
const names = new WeakMap<HTMLElement, string>()
/** 화면 읽기 프로그램에만 알린다. 같은 말도 다시 읽게 비웠다가 쓴다 */
const tell = (text: string) => { if (announcer) { announcer.textContent = ''; setTimeout(() => { announcer.textContent = text }, 50) } }
function flash(el: HTMLElement, text: string, spoken = text) {
  if (!names.has(el)) names.set(el, el.textContent ?? '')
  el.textContent = text
  tell(spoken)
  setTimeout(() => { el.textContent = names.get(el)! }, 4000)
}
/** 화면 아래의 안내 띠. 어디를 보고 있든 보인다. text와 action은 이스케이프한 글이고, 빈 글이면 치운다. 할 일(action)이 있는 띠는 닫을 수 있다 */
const strip = $('strip')
const note = (text: string, action = '') => {
  if (strip) strip.innerHTML = text && `<span>${text}</span>${action && `${action}<button class="btn" type="button" data-hush>닫기</button>`}`
}
// 막대의 실제 높이만큼 스크롤의 아래 끝을 띄운다(글자 크기와 안내에 따라 높이가 바뀐다)
const dock = strip?.parentElement
if (dock) new ResizeObserver(() => document.documentElement.style.setProperty('--dock', `${dock.offsetHeight}px`)).observe(dock, { box: 'border-box' })

// ── 기억해 두기, 달력, 복사
function syncKept(id: string) {
  const on = saved.kept.some(k => k.id === id)
  for (const b of document.querySelectorAll<HTMLElement>(`[data-keep="${CSS.escape(id)}"]`)) {
    b.setAttribute('aria-pressed', String(on))
    b.textContent = keepText(on)
    b.setAttribute('aria-label', `${keepText(on)}: ${b.dataset.kind}, ${b.dataset.org}`)
  }
}
for (const k of saved.kept) syncKept(k.id)

// ── 기억해 둔 개로 가는 막대(한 마리라도 있으면 화면 아래에)와 그 목록
const savedBar = $('saved-bar'), savedCount = $('saved-count'), savedDialog = $<HTMLDialogElement>('saved-dialog'), savedList = $('saved-list')
function syncBar() {
  if (!savedBar || !savedCount) return
  const n = saved.kept.length
  savedBar.hidden = !n
  if (n) savedCount.textContent = savedLabel(n)
}
syncBar()
/** 목록을 이름으로 바로 열고, 지금 상태는 자료를 받는 대로 채운다. 자료를 받지 못하면 이름만 낸다 */
async function openSaved() {
  if (!savedDialog || !savedList) return
  const kept = saved.kept, plain = (state: string) => kept.map(k => `${esc(k.kind)}(${esc(k.org)}): ${state}`)
  savedList.innerHTML = plain('지금 상태를 확인하는 중').map((text, i) => `<li><span>${text}</span>${keepButton(kept[i], true)}</li>`).join('')
  savedDialog.showModal()
  const lines = await getData().then(([file]) => { const byId = new Map(file.dogs.map(d => [d.id, d])); return kept.map(k => keptLine(k, byId.get(k.id), day)) }, () => plain('지금 상태를 불러오지 못했습니다'))
  savedList.querySelectorAll('li > span').forEach((el, i) => { el.innerHTML = lines[i] ?? '' })
}

function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** 물을 말: 글을 그 자리에 보여 주고 클립보드에도 넣는다(복사가 막힌 브라우저에서는 보이는 글을 직접 고른다) */
function copy(el: HTMLElement, text: string, label: string) {
  const host = el.closest('.btn-row') ?? el   // 단추 줄의 아래에 놓는다
  let box = host.nextElementSibling as HTMLTextAreaElement | null
  if (!box?.classList.contains('copybox')) {
    box = document.createElement('textarea')
    box.className = 'copybox'
    box.readOnly = true
    host.after(box)
  }
  const shown = box
  shown.value = text
  shown.setAttribute('aria-label', label)
  shown.style.height = 'auto'
  shown.style.height = `${shown.scrollHeight + 2}px`   // 글이 다 보이게(안에서 굴리지 않는다)
  // 클립보드가 막힌 브라우저(웹뷰)에서는 글을 골라 두고 그렇게 알린다
  const byHand = () => { shown.select(); flash(el, '아래 글 복사', '아래 글을 길게 눌러 복사해 주세요') }
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => flash(el, '복사함', '복사했습니다'), byHand)
  else byHand()
}

document.addEventListener('click', e => {
  const el = (e.target as Element).closest<HTMLElement>('[data-keep],[data-ics],[data-copy],[data-share],[data-saved],[data-close],[data-forget],[data-hush]')
  if (!el) return
  const d = el.dataset
  if (d.keep) {
    save(toggleKept(saved, { id: d.keep, kind: d.kind ?? '', org: d.org ?? '' }))
    syncKept(d.keep)
    syncBar()
  } else if ('saved' in d) void openSaved()
  else if ('close' in d) el.closest('dialog')?.close()
  else if ('hush' in d) note('')
  else if ('forget' in d) { save(forgetPhoto(saved)); el.textContent = '지웠습니다'; tell('지웠습니다') }
  else if (d.share) {
    // 공유하는 것은 그 개가 맨 위에 나오는 이 사이트의 주소와 글 한 줄이다(사진 파일은 보내지 않는다). 품종을 모르는 개는 공고 원문의 주소. 기기 공유 창이 없으면 글과 주소를 복사한다
    const url = d.b ? new URL(`${base}?b=${encodeURIComponent(d.b)}&d=${d.d}`, location.href).href : noticeUrl(d.d ?? '')
    const byCopy = () => copy(el, `${d.share}\n${url}`, '공유할 글')
    // 공유 창을 닫은 것(AbortError)이 아니면 공유가 막힌 것이므로 복사로 돌린다
    if (navigator.share) navigator.share({ title: document.title, text: d.share, url }).catch((e: Error) => { if (e.name !== 'AbortError') byCopy() })
    else byCopy()
  } else if (d.ics) {
    download(`gonggo-${d.ics}.ics`, recheckIcs({ id: d.ics, kind: d.kind ?? '', org: d.org ?? '', end: d.end ?? day }, day))
    flash(el, '달력 파일을 내려받았습니다')
  } else copy(el, d.copy ?? '', '물을 말')
})

// ── 첫 화면
function home(pickPhoto: HTMLButtonElement, fileInput: HTMLInputElement, chips: HTMLElement, dialog: HTMLDialogElement, status: HTMLElement, bar: HTMLProgressElement, result: HTMLElement, again: HTMLElement) {
  const PAGE = 6
  /** 사진의 점수와 주소(지난번 사진의 점수로 다시 볼 때는 사진이 없다) */
  type Photo = { like: [string, number][]; url: string | null }
  /** mine: 지금 결과가 사진으로 찾은 것이면 그 사진. photo: 마지막 사진과 그때 고른 품종(품종 쪽지로 옮겨 가도 남아서 돌아올 수 있다) */
  let mine: Photo | null = null, photo: Photo | null = null, photoBreed = ''
  /** 다 읽었지만 아직 펼치지 않은 사진: 기다리는 사이 다른 곳을 보고 있었으면 화면을 옮기지 않고 단추만 낸다 */
  let ready: (Photo & { breed: string }) | null = null
  let reading = false
  let picked = ''
  /** 공유받은 개의 유기번호(주소의 d) */
  let shared = ''
  /** 지금 그린 결과의 주소와 방식. 달라질 때만 방문 기록을 남긴다 */
  let shown = ''
  /** 사용자가 직접 품종을 고른 횟수(사진 판정이 늦게 끝나도 그사이의 선택을 덮지 않으려고 센다) */
  let picks = 0
  let region = saved.region, size = '', sort = ''
  let lists: Dog[][] = [[], []]
  let shelters: DogsFile['shelters'] = {}

  /** 상태 글. 같은 글은 다시 쓰지 않는다(화면 읽기 프로그램이 되풀이해 읽지 않게). percent를 주면 진행 막대를 함께 보인다 */
  const say = (text: string, percent?: number) => {
    if (status.textContent !== text) status.textContent = text
    status.hidden = !text
    bar.hidden = percent === undefined
    if (percent !== undefined) bar.value = percent
  }
  const seen = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight }
  /** 사진을 읽지 못한 까닭: 사진 단추 아래에. 그 자리가 화면 밖이면 아래 띠에도 */
  const fail = (text: string) => { say(text); if (!seen(status)) note(text, ' ') }
  const RESULT_BUTTON = '<button class="btn" type="button" data-photo-result>사진 결과 보기</button>'
  const headOf = (heads: HeadsFile, key: string) => (Object.hasOwn(heads.heads, key) ? heads.heads[key] : undefined)
  /** 결과를 치우고 첫 화면으로(뒤로 가기, 주소의 품종을 열지 못했을 때) */
  function closeResult() {
    result.hidden = true
    result.innerHTML = result.style.minHeight = ''
    for (const el of document.querySelectorAll<HTMLElement>('[data-sample], #fact')) el.hidden = false
    // 주소로 결과를 바로 열 때 받지 않고 둔 오늘의 짝 사진을 이제 받는다
    for (const img of document.querySelectorAll<HTMLImageElement>('img[data-src]')) { img.src = img.dataset.src!; delete img.dataset.src }
    picked = shared = shown = ''
    mine = null
    markPicked()
  }
  const located = (d: Dog) => { const s = shelters[d.shelter]; return !!s && s.lat !== null && s.lng !== null }
  /** big: 맨 앞의 한 마리를 크게 보인다. 내 사진은 그 한 마리와만 나란히 둔다(줄마다 되풀이하지 않는다) */
  const rows = (dogs: Dog[], big = false) => dogs.map((d, i) => dogRow(d, shelters[d.shelter], { day, photos, kept: saved.kept.some(k => k.id === d.id), mine: big && i === 0 ? mine?.url ?? undefined : undefined, lost: !!region && !located(d), big: big && i === 0, first: big && i === 0 })).join('')
  /** 고른 품종의 칩에 형광 면과 "고름"을 보인다. 칩에 없는 품종이면 [다른 품종]에 보인다(이름은 결과의 제목에 있다) */
  function markPicked() {
    let onChip = false
    for (const c of chips.querySelectorAll<HTMLElement>('[data-pick]')) {
      const on = c.dataset.pick === picked
      onChip ||= on
      if (on) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current')
    }
    const other = chips.querySelector<HTMLElement>('[data-other]'), name = $('other-on')
    if (other && name) {
      if (onChip || !picked) other.removeAttribute('aria-current'); else other.setAttribute('aria-current', 'true')
      name.textContent = onChip || !picked ? '' : '고름'
    }
  }
  const moreButton = (i: number, shown: number) => (lists[i].length > shown
    ? `<button class="btn mt-8" type="button" data-more="${i}" data-shown="${shown}">${moreLabel(lists[i].length, shown, 2 * PAGE)}</button>` : '')
  /** 고른 품종과 사진으로 개 묶음 둘을 낸다. 품종만 골랐으면 그 품종 하나에 점수 1을 준 묶음으로 견준다 */
  const groups = (breed: string, like: [string, number][] | null, file: DogsFile, likeMin: number) =>
    groupDogs(file.dogs, breed, like ? rankDogs(like, file.dogs) : breed === 'mix' ? null : rankDogs([[breed, 1]], file.dogs), likeMin)

  /** move: 결과의 머리(breed면 품종의 머리)를 화면 위로 옮기고 초점을 그 제목에 준다(고른 뒤 화면이 그대로면 된 줄 모른다) */
  async function show(move: boolean | 'breed' = true) {
    markPicked()   // 자료를 받기 전에 고른 쪽지부터 표시한다
    note('보호소 자료를 받는 중입니다.')
    let file: DogsFile, heads: HeadsFile
    try { [file, heads] = await getData() } catch {
      if (!shown) result.hidden = true   // 주소로 바로 열던 자리를 비워 두지 않는다
      return note('보호소 자료를 받지 못했습니다. 연결을 확인하고 다시 시도해 주세요.', '<button class="btn" type="button" data-retry>다시 시도</button>')
    }
    const head = headOf(heads, picked)
    if (!head) { closeResult(); return note('이 품종의 자료가 없습니다. 다른 품종을 골라 주세요.', ' ') }
    const ko = esc(head.ko)
    shelters = file.shelters
    const sidos = [...new Set(file.dogs.map(d => sidoOf(d.org)))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ko'))
    if (!sidos.includes(region)) region = ''
    const g = groups(picked, mine?.like ?? null, file, heads.likeMin)
    const center = region ? centers(file.dogs, file.shelters)[region] : undefined
    // 기준을 넘는 개가 없으면 그래도 가까운 몇 마리를 그렇게 밝히고 낸다
    const closest = !g.alike.length && g.close.length > 0
    const alikeDogs = (closest ? g.close : g.alike).filter(d => fitsSize(d, size))
    lists = [orderDogs(g.recorded.filter(d => fitsSize(d, size)), shelters, region || null, center), region ? orderDogs(alikeDogs, shelters, region, center) : alikeDogs].map(l => sortDogs(l, sort, day))
    const only = size ? ` · 지금 체중 ${SIZES[size][0]}만` : ''

    const near = region && `${esc(region)}에서 가까운 순`
    const inSort = (base: string) => (sort ? `${SORTS[sort]} · 같으면 ${base}` : base)
    // 하나를 크게, 나머지는 목록: 사진으로 찾았으면 오늘 공고 전체에서 가장 닮은 개를 결과의 맨 위에(고른 품종, 거르기, 지역에 따라 바뀌지 않는다), 품종만 골랐으면 목록의 첫 개를 맨 위로 올리고 목록에서는 되풀이하지 않는다
    const top = mine && rankDogs(mine.like, file.dogs)[0], best = top ? top.dog : undefined
    const lead = mine ? -1 : lists[0].length ? 0 : lists[1].length ? 1 : -1
    const featured = mine && !best ? 0 : -1
    // 맨 위의 한 마리는 바로 전화할 수 있는 개. 그런 개가 없으면 목록의 첫 개
    const callable = lead < 0 ? undefined : lists[lead].find(d => shelters[d.shelter]?.tel)
    // 공유받은 개가 오늘 목록에 있으면 그 개가 맨 위다
    const gift = shared ? file.dogs.find(d => d.id === shared && d.breed === picked) : undefined
    const star = mine ? undefined : gift ?? callable ?? lists[lead]?.[0]
    const starAt = star ? lists.findIndex(l => l.includes(star)) : -1
    if (star && starAt >= 0) lists[starAt] = [star, ...lists[starAt].filter(d => d !== star)]
    // 맨 위로 올린 한 마리를 빼고도 여섯 마리를 보인다(두 줄로 놓는 화면에서 빈칸이 남지 않게)
    const first = (i: number) => PAGE + Number(i === starAt)
    // 개가 없는 묶음에는 순서를 말하는 줄 대신 왜 비었는지와 바로 갈 곳을 낸다
    const group = (i: number, title: string, note: string, empty: string) => `<section class="grp" id="grp-${i}" tabindex="-1"><h3 class="grp-h">${title}</h3>`
      + (lists[i].length ? `<p class="small soft">${note}${only}</p>${i === 1 && picked !== 'mix' ? mixLine(lists[1]) : ''}${i === starAt ? `<p class="small mt-8">${lists[i].length === 1 ? '그 한 마리는' : `${esc(star!.kind)}(${esc(star!.org)}) 한 마리는`} <a class="tap" href="#lead">맨 위에 크게</a> 보였습니다.</p>` : ''}<ul class="dogs" data-list="${i}">${rows(lists[i].slice(i === starAt ? 1 : 0, first(i)), i === featured)}</ul>${moreButton(i, first(i))}` : emptyGroup(size ? `지금 체중이 ${SIZES[size][0]}인 강아지가 없습니다.` : empty, picked !== 'mix', !!size)) + `</section>`
    const pickButton = (key: string, label: string) => `<button class="btn" type="button" data-pick="${esc(key)}" aria-pressed="${key === picked}">${esc(label)}${key === picked ? ' · 고름' : ''}</button>`
    // 닮은 품종 셋: 첫째의 점수를 가득 찬 막대로 놓고 나머지를 견준다. 맞을 확률이 아니므로 수로 적지 않는다
    const guessRow = (key: string, p: number, first: number) => `<li><button class="guess-row" type="button" data-pick="${esc(key)}" aria-pressed="${key === picked}"><span class="guess-name">${esc(heads.heads[key].ko)}${key === picked ? ' · 고름' : ''}</span>`
      + `<span class="guess-track" aria-hidden="true"><span style="width:${Math.max(3, Math.round(p / first * 100))}%"></span></span></button></li>`

    const recordedGroup = picked === 'mix' && mine ? '' : group(0, `${ko}${josa(head.ko, '으로', '로')} 기록된 강아지 ${num(lists[0].length)}마리`,
      sort ? SORTS[sort] + (near ? ` · 같으면 ${near}` : '') : near ? `${near} · 위치를 모르는 보호소는 맨 뒤` : '공고 종료일이 이른 순', `오늘 받은 공고 ${num(file.dogs.length)}마리 가운데 품종이 ${ko}${josa(head.ko, '으로', '로')} 적힌 강아지가 없습니다.`)
    const alikeGroup = picked === 'mix' && !mine ? `<p class="small soft mt-16">사진을 고르면 그 사진을 닮은 강아지를 따로 보여 줍니다.</p>`
      // 사진 점수의 후보가 아닌 품종은 견줄 점수가 없다. "닮은 개가 없다"고 하지 않는다
      : !mine && !head.cand ? `<p class="small soft mt-16">이 품종은 사진으로 견주는 후보가 아닙니다(위키데이터에서 영어 이름을 자동으로 찾지 못한 품종입니다).</p>`
      : closest ? group(1, `그래도 가장 가까운 강아지 ${num(lists[1].length)}마리`, `많이 닮은 강아지가 오늘은 없습니다. 아래의 강아지는 꽤 다를 수 있습니다 · ${inSort(near || '가까운 순')}`, '')
      : group(1, `${mine ? (mine.url ? '내 사진을' : '지난번 사진을') : `${ko}${josa(head.ko, '을', '를')}`} 닮은 강아지 ${num(lists[1].length)}마리`,
        `사진이 닮았다는 자동 판정이며 혈통을 뜻하지는 않습니다 · ${inSort(near || '닮은 순')} · 많이 닮은 강아지만`, '오늘 받은 공고 가운데 많이 닮은 강아지가 없습니다.')

    const three = (mine?.like ?? []).slice(0, 3).filter(([key]) => headOf(heads, key))
    const jump = (i: number, label: string) => (lists[i].length ? `<a class="btn" href="#grp-${i}" data-jump>${label} ${num(lists[i].length)}마리</a>` : '')
    const jumps = inOrder(!!mine, jump(0, '기록된 강아지'), jump(1, closest ? '가까운 강아지' : '닮은 강아지'))
    const title = gift ? '공유받은 강아지' : `${ko}${starAt === 1 ? `${josa(head.ko, '을', '를')} 닮은 강아지` : `${josa(head.ko, '으로', '로')} 기록된 강아지`}`
    const why = gift ? `${ko}${josa(head.ko, '으로', '로')} 기록된 강아지입니다` : starAt === 1 ? '사진이 닮았다는 자동 판정이며 혈통을 뜻하지는 않습니다' : `${callable ? '전화할 수 있는 강아지 가운데 ' : ''}${sort ? `고른 순서(${SORTS[sort]})의 첫` : near ? '가장 가까운' : '공고 종료일이 가장 이른'} 강아지`
    result.style.minHeight = ''
    result.innerHTML = (!mine && photo ? `<button class="btn mt-16" type="button" data-back-photo>${photo.url ? '내' : '지난번'} 사진 결과로 돌아가기</button>` : '')
      + (shared && !gift ? `<p class="note">공유받은 강아지는 오늘 목록에 없습니다. <a class="tap" href="${esc(noticeUrl(shared))}" target="_blank" rel="noopener">공고 원문에서 확인</a></p>` : '')
      + (mine ? `<div class="guess" id="lead">${best ? `<h2 class="grp-h">${top!.score >= heads.likeMin ? '오늘 전국에서 가장 닮은 강아지' : '그래도 전국에서 가장 가까운 강아지'}</h2><p class="small soft">사진이 닮았다는 자동 판정이며 혈통을 뜻하지는 않습니다</p><ul class="dogs">${rows([best], true)}</ul>` : ''}`
      + `<h2 class="grp-h">사진과 닮은 품종</h2><ul>${three.map(([key, p]) => guessRow(key, p, three[0][1])).join('')}</ul>`
      + `<p class="small soft mt-8">막대는 셋끼리 견준 점수이며 맞을 확률이 아닙니다. 아니면 바꿔 주세요.</p>`
      + `<div class="btn-row">${pickButton('mix', '믹스견이에요')}<button class="btn" type="button" data-other>다른 품종 고르기</button></div></div>`
      : !star ? '' : `<div class="guess" id="lead"><h2 class="grp-h">${title}</h2><p class="small soft">${why}</p><ul class="dogs">${rows([star], true)}</ul></div>`)
      + `<div class="field mt-16"><p><label class="small" for="region">내 지역</label><select id="region"><option value="">고르지 않음</option>`
      + sidos.map(s => `<option${s === region ? ' selected' : ''}>${esc(s)}</option>`).join('') + `</select></p>`
      + `<p><label class="small" for="size">지금 체중</label><select id="size"><option value="">모두</option>${Object.entries(SIZES).map(([k, [name]]) => `<option value="${k}"${k === size ? ' selected' : ''}>${name}</option>`).join('')}</select></p>`
      + `<p><label class="small" for="sort">순서</label><select id="sort"><option value="">고르지 않음</option>${Object.entries(SORTS).map(([k, name]) => `<option value="${k}"${k === sort ? ' selected' : ''}>${name}</option>`).join('')}</select></p></div>`
      + `<p class="small soft mt-8">${mine ? '아래 목록이 바뀝니다. ' : ''}지역을 고르면 가까운 순 · 순서를 고르면 그 순서가 먼저 · 위치 권한은 묻지 않습니다</p>`
      + (jumps ? `<nav class="btn-row jumps mt-16" aria-label="보호소의 강아지로 바로 가기">${jumps}</nav>` : '')
      + head.html
      + `<p class="small soft mt-16">${statusNote}</p>`
      + inOrder(!!mine, recordedGroup, alikeGroup)
      + `<p class="small soft mt-16">사진·공고: <a class="tap" href="${SHELTER_HOME}" target="_blank" rel="noopener">${SHELTER_SOURCE}</a> · 받은 시각 ${stamp(file.fetchedAt)} · 가시기 전에 전화로 먼저 확인해 주세요.</p>`
    result.hidden = false
    for (const el of document.querySelectorAll<HTMLElement>('[data-sample]')) el.hidden = true
    // 믹스견의 사실은 고르기 전과 믹스견을 골랐을 때만. 다른 품종의 결과에서는 닮은 개 묶음의 한 줄(mixLine)이 대신한다
    const fact = $('fact')
    if (fact) fact.hidden = picked !== 'mix'
    markPicked()
    markHours(result)
    if (!reading && !ready) { say(''); preview() }
    note(ready ? '사진을 다 읽었습니다.' : '', ready ? RESULT_BUTTON : '')
    if (mine) photoBreed = picked
    if (move) {
      // 움직임은 이것 하나다. 움직임 줄이기 설정이면 바로 옮긴다
      const slip = move === 'breed' ? result.querySelector<HTMLElement>('.slip') : null
      ;(slip ?? result).scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      const to = (slip ?? result).querySelector<HTMLElement>(slip ? '.slip-name' : '.guess .grp-h, .slip-name')
      if (to) { to.tabIndex = -1; to.focus({ preventScroll: true }) }
    }
    // 사용자가 고른 것마다 방문 기록 하나(뒤로 가면 앞서 본 품종). 거르기와 주소로 연 것은 그 자리를 고쳐 쓴다
    const url = `?b=${encodeURIComponent(picked)}${shared && `&d=${shared}`}`, view = url + (mine ? ' photo' : '')
    history[move && view !== shown ? 'pushState' : 'replaceState']({ photo: !!mine }, '', url)
    shown = view
    const last = { breed: picked, like: mine?.like ?? null, at: file.fetchedAt, week: heads.week, seen: [...g.recorded, ...g.alike].map(d => d.id) }
    // 사진의 점수(사진 파일이 아니다)는 그 뒤에 품종만 골라도 남긴다
    save({ ...saved, region, last, photo: mine ? last : saved.photo })
  }

  /** 다시 왔을 때 맨 위: 기억해 둔 개의 지금 상태, 지난번 사진과 닮은 개, 지난번 품종으로 새로 올라온 개, 이번 주에 처음 나온 "다만" */
  async function showAgain() {
    const last = saved.last, photo = saved.photo
    if (!saved.kept.length && !last && !photo) return
    let file: DogsFile, heads: HeadsFile
    try { [file, heads] = await getData() } catch { return }
    const byId = new Map(file.dogs.map(d => [d.id, d]))
    let html = saved.kept.length ? `<p class="grp-h">기억해 둔 강아지 ${saved.kept.length}마리</p><ul>`
      + saved.kept.map(k => `<li><span>${keptLine(k, byId.get(k.id), day)}</span>${keepButton(k, true)}</li>`).join('') + `</ul>` : ''
    // 지난번 사진: 그 점수로 지금 닮은 개를 다시 세고, 누르면 사진을 다시 고르지 않아도 그 목록이 나온다
    if (photo?.like && headOf(heads, photo.breed)) {
      const alike = groups(photo.breed, photo.like, file, heads.likeMin).alike
      html += `<p class="mt-8">${photoAgain(alike.length, newSince(photo, alike, file.fetchedAt))} <span class="small soft">지난번 자료 ${stamp(photo.at)}</span></p>`
        + `<button class="btn" type="button" data-again="photo">지난번 사진과 닮은 강아지 보기</button>`
    }
    const head = last && headOf(heads, last.breed)
    if (last && head) {
      // 지난번 자료의 시각은 위의 사진 줄과 같으면 다시 적지 않는다
      const when = photo?.at === last.at ? '' : ` <span class="small soft">지난번 자료 ${stamp(last.at)}</span>`
      // 믹스견을 사진으로 찾았을 때는 기록된 개를 내지 않았으므로 세지 않는다
      const fresh = last.breed === 'mix' && last.like ? null : newSince(last, file.dogs.filter(d => d.breed === last.breed), file.fetchedAt)
      if (fresh !== null) html += `<p class="mt-8">새로 올라온 ${esc(head.ko)} ${num(fresh)}마리${when}</p>`
      if (heads.week > last.week && head.fresh.length) html += `<p class="mt-8">${esc(head.ko)}에 4주 안에서 이번 주에 처음 나온 “다만”: ${esc(head.fresh.join(', '))} · <a class="tap" href="${esc(base)}breed/${encodeURIComponent(last.breed)}/">${esc(head.ko)} 쪽에서 보기</a></p>`
      // 사진으로 찾았던 묶음이면 위의 단추가 같은 결과를 연다
      // 주소로 바로 연 결과가 그 품종이면 단추는 되풀이다
      if (!last.like && last.breed !== asked.b) html += `<button class="btn" type="button" data-again>지난번에 본 ${esc(head.ko)} 결과 다시 보기</button>`
    }
    if (!html) return
    again.innerHTML = `<div class="again">${html}</div>`
    again.hidden = false
  }

  /** 고른 사진을 읽는 동안 상태 글 옆에 그 사진을 보인다(사진을 잘 골랐는지 기다리지 않고 알 수 있게). 주소 없이 부르면 치운다 */
  function preview(url?: string) {
    const img = $<HTMLImageElement>('preview')
    if (!img) return
    if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src)
    if (url) img.src = url; else img.removeAttribute('src')
    img.hidden = !url
  }

  /** 다 읽은 사진의 결과를 펼친다 */
  function openPhoto(p: Photo, breed: string) {
    if (photo?.url && photo.url !== p.url) URL.revokeObjectURL(photo.url)
    mine = photo = p
    picked = breed
    shared = ''
    ready = null
    void show()
  }

  let job = 0
  async function onPhoto(file: File) {
    const me = ++job   // 읽는 사이 다른 사진을 고르면 앞의 사진의 결과는 버린다
    reading = false
    preview()
    ready = null
    const before = picks   // 사진을 읽기 시작할 때까지 사용자가 고른 횟수
    if (file.size >= 12 * 1024 * 1024) return say('사진이 12MB를 넘습니다. 더 작은 사진으로 다시 고르거나 아래에서 품종을 골라 주세요.')
    let image: ImageBitmap
    // 모델이 보는 크기(224px)로 줄여 읽는다. 읽지 못하는 형식이면 여기서 던진다
    try { image = await createImageBitmap(file, { resizeWidth: 224, resizeHeight: 224, resizeQuality: 'high' }) } catch {
      return say('이 사진을 읽지 못했습니다(HEIC 같은 형식일 수 있습니다). JPG나 PNG 사진으로 다시 고르거나 아래에서 품종을 골라 주세요.')
    }
    preview(URL.createObjectURL(file))
    reading = true
    say('사진 읽는 모델을 준비하는 중입니다. 그동안 아래에서 품종을 골라 볼 수 있습니다.')
    try {
      const [{ recognize }, model] = await Promise.all([import('./recognize.ts'), get<ModelFile>('data/model.json')])
      const like = await recognize(image, model, say)
      if (me !== job) return
      if (!like) return fail('강아지를 알아보지 못했습니다. 강아지가 잘 보이는 사진으로 다시 고르거나 아래에서 품종을 골라 주세요.')
      const auto = await getData().then(([file, heads]) => firstPick(like, heads.heads, new Set(file.dogs.map(d => d.breed))), () => like[0][0])
      if (me !== job) return
      const done = { like, url: URL.createObjectURL(file) }
      reading = false
      // 기다리는 사이 품종을 골랐거나 다른 곳을 보고 있으면 화면을 옮기지 않는다
      if (picks === before && seen(status)) return openPhoto(done, auto)
      ready = { ...done, breed: auto }
      say('사진을 다 읽었습니다.')
      status.insertAdjacentHTML('beforeend', ` ${RESULT_BUTTON}`)
      note('사진을 다 읽었습니다.', RESULT_BUTTON)
    } catch (e) {
      if (me !== job) return
      if ((e as Error).name === 'RetryOtherWay') {
        fail('사진 읽기에 실패했습니다. [다시 시도]를 누르면 화면을 새로 열어 다른 방식으로 읽습니다(사진은 다시 골라야 합니다). 아래에서 품종을 골라도 됩니다.')
        status.insertAdjacentHTML('beforeend', ' <button class="btn" type="button" data-reload>다시 시도</button>')
        return
      }
      fail('사진 읽기에 실패했습니다(사진 읽는 모델을 받지 못했거나 이 기기에서 쓸 수 없습니다). 아래에서 품종을 골라 주세요.')
      if (seen(status)) chips.querySelector<HTMLElement>('[data-pick]')?.focus()
    } finally { image.close(); if (me === job) reading = false }
  }

  pickPhoto.addEventListener('click', () => fileInput.click())
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0]
    fileInput.value = ''   // 같은 사진을 다시 골라도 change가 나게
    if (file) void onPhoto(file)
  })
  // [다른 품종]의 목록: 이름으로 거른다
  // 대화 상자의 바깥(어두운 자리)을 눌러도 닫힌다
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) d.close() } })
  let fromResult = false
  const search = $<HTMLInputElement>('breed-search'), none = $('breed-none')
  search?.addEventListener('input', () => {
    let found = 0
    const asked = search.value.trim()
    for (const li of dialog.querySelectorAll<HTMLElement>('#breed-list li')) { li.hidden = asked ? !matchesBreed(li.dataset.name ?? '', search.value) : 'top' in li.dataset; found += Number(!li.hidden) }
    // 찾은 수와 없음을 대화 상자 안의 알림 자리에 적는다(열린 대화 상자의 바깥은 읽히지 않는다)
    if (none) none.textContent = !asked ? '' : found ? `찾은 품종 ${found}개` : '그 이름의 품종이 없습니다. 보호소가 품종을 모르면 적는 이름은 믹스견입니다.'
  })
  result.addEventListener('change', e => {
    const el = e.target as HTMLSelectElement
    if (el.id === 'region') region = el.value
    else if (el.id === 'size') size = el.value
    else if (el.id === 'sort') sort = el.value
    else return
    // 위에서 바뀐 개의 높이만큼 화면이 밀리지 않게, 고른 자리를 그대로 둔다
    const at = el.getBoundingClientRect().top
    void show(false).then(() => { const now = $(el.id); now?.focus({ preventScroll: true }); if (now) scrollBy(0, now.getBoundingClientRect().top - at); tell((el.id === 'sort' && sort ? `${SORTS[sort]}으로 놓았습니다. ` : '') + [...result.querySelectorAll('.grp > .grp-h')].map(h => h.textContent).join(', ')) })
  })
  document.addEventListener('click', e => {
    const el = (e.target as Element).closest<HTMLElement>('[data-pick],[data-more],[data-other],[data-again],[data-reload],[data-retry],[data-photo-result],[data-back-photo],[data-all-sizes]')
    if (!el) return
    const d = el.dataset
    if ('reload' in d) location.reload()   // 쪽을 다시 열면 다른 방식(WASM)으로 올린다
    else if ('retry' in d) void show()
    else if ('photoResult' in d) { if (ready) openPhoto({ like: ready.like, url: ready.url }, ready.breed) }
    else if ('backPhoto' in d) { if (photo) openPhoto(photo, photoBreed) }
    else if ('allSizes' in d) { size = ''; void show(false).then(() => $('size')?.focus()) }
    else if (d.pick) {
      e.preventDefault()   // 칩은 스크립트가 없을 때 품종 쪽으로 가는 링크다
      // 결과 안에서 고르면 사진의 짐작을 바로잡는 것이고, 쪽지에서 고르면 그 품종만 본다
      const inside = dialog.contains(el) ? fromResult : result.contains(el)
      if (dialog.open) dialog.close()
      if (!inside) mine = null
      picks++; picked = d.pick; shared = ''; void show(mine ? 'breed' : true)
    }
    else if (d.more) {
      const i = Number(d.more), shown = Number(d.shown), list = result.querySelector(`[data-list="${i}"]`)!
      list.insertAdjacentHTML('beforeend', rows(lists[i].slice(shown, shown + 2 * PAGE)))
      list.children[shown]?.querySelector('a')?.focus()   // 단추가 사라지므로 새로 나온 첫 줄로 초점을 옮긴다
      el.outerHTML = moreButton(i, shown + 2 * PAGE)
    } else if ('other' in d) {
      fromResult = result.contains(el)
      dialog.showModal()
      search?.focus()
    } else {
      const from = d.again === 'photo' ? saved.photo : saved.last
      if (!from) return
      picks++
      shared = ''
      picked = from.breed
      // 이번에 고른 사진이 그대로 있으면(저장된 점수가 그 사진의 것이다) 그 사진을 쓴다
      mine = d.again === 'photo' && from.like ? (photo?.url ? photo : { like: from.like, url: null }) : null
      if (mine) photo = mine
      void show()
    }
  })

  pickPhoto.disabled = false
  for (const b of chips.querySelectorAll<HTMLButtonElement>('button')) b.disabled = false
  // 주소에 품종이 있으면(?b=) 그 품종의 결과를 바로 연다. 다시 온 사람의 맨 위 줄을 먼저 만든다(show가 지난번 기록을 바꾼다).
  // 이때는 결과를 전단의 위에 두고, 자료를 받는 동안 그 자리를 비워 둔다(뒤늦게 끼어들어 화면이 밀리지 않게)
  const query = () => { const q = new URLSearchParams(location.search), d = q.get('d') ?? ''; return { b: q.get('b') ?? '', d: /^\d{6,20}$/.test(d) ? d : '' } }
  const asked = query()
  if (asked.b) {
    again.after(result)
    result.innerHTML = '<p class="grp-h mt-16">보호소의 강아지를 찾는 중입니다</p>'
    result.style.minHeight = '100vh'
    result.hidden = false
    for (const el of document.querySelectorAll<HTMLElement>('[data-sample]')) el.hidden = true
    // 전단의 제목이 결과 아래로 내려가므로 머리에 사이트 이름을 적는다
    const name = document.querySelector('.top-name .small')
    if (name) name.textContent = document.querySelector('h1')?.getAttribute('aria-label') ?? ''
  }
  if (saved.photo) $('size-note')?.remove()   // 이 기기에서 사진을 읽은 적이 있으면 모델이 이미 있다
  // 맨 위 묶음의 높이를 적어 둔다. 다음에 열 때 그만큼 자리를 먼저 비운다(Base.astro의 early가 읽는다)
  const root = document.documentElement
  new ResizeObserver(() => {
    if (location.search || root.classList.contains('again-wait')) return
    try { if (again.hidden) localStorage.removeItem('gonggo:again-h'); else localStorage.setItem('gonggo:again-h', `${innerWidth}:${again.offsetHeight}`) } catch { /* 저장이 막혀 있으면 다음에도 자리를 비우지 못할 뿐이다 */ }
  }).observe(again)
  void showAgain().finally(() => root.classList.remove('again-wait')).then(() => { if (asked.b && !picked) { picked = asked.b; shared = asked.d; void show(false) } })
  addEventListener('popstate', e => {
    const { b, d } = query(), back = (e.state as { photo?: boolean } | null)?.photo
    if (b === picked && d === shared && (back === undefined || back === !!mine)) return   // 결과 안의 자리(#)로 옮긴 것
    note('')
    if (!b) return closeResult()
    picked = b; shared = d; mine = back ? photo : null
    void show(false)
  })
}

const pickPhoto = $<HTMLButtonElement>('pick-photo'), fileInput = $<HTMLInputElement>('photo-file'), chips = $('chips'), dialog = $<HTMLDialogElement>('breed-dialog')
const status = $('status'), bar = $<HTMLProgressElement>('load-bar'), result = $('result'), again = $('again')
if (pickPhoto && fileInput && chips && dialog && status && bar && result && again) home(pickPhoto, fileInput, chips, dialog, status, bar, result, again)
