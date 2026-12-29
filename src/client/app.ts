// 화면의 스크립트. 모든 쪽: 기억해 두기와 아래 막대, 달력, 물을 말 복사, 공유, 깨진 사진, 낡은 자료 알림. 첫 화면: 사진·품종 고르기와 결과.
import { rankDogs } from '../lib/likeness.ts'
import type { Dog, DogsFile, ModelFile } from '../lib/types.ts'
import { centers, dogRow, emptyGroup, esc, firstPick, fitsSize, groupDogs, inOrder, josa, keptLine, matchesBreed, mixLine, moreLabel, num, orderDogs, photoAgain, savedLabel, SHELTER_HOME, SHELTER_SOURCE, sidoOf, SIZES, stamp, statusNote, today, type HeadsFile } from '../lib/render.ts'
import { recheckIcs } from './ics.ts'
import { forgetPhoto, newSince, pickAfterPhoto, readSaved, STORE_KEY, toggleKept, type Kept, type Saved } from './state.ts'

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

// ── 자료 받기(고른 뒤에만). 실패는 담아 두지 않아서 다시 누르면 다시 받는다
const fetched = new Map<string, Promise<unknown>>()
function get<T>(path: string): Promise<T> {
  let p = fetched.get(path) as Promise<T> | undefined
  if (!p) {
    p = fetch(base + path).then(r => { if (!r.ok) throw new Error(`${path} ${r.status}`); return r.json() as Promise<T> })
    p.catch(() => fetched.delete(path))
    fetched.set(path, p)
  }
  return p
}
const getData = () => Promise.all([get<DogsFile>('data/dogs.json'), get<HeadsFile>('data/heads.json')])

// ── 자료가 낡음: 받은 지 36시간이 넘었으면 받은 시각과 함께 알린다
const stale = $('stale')
if (stale && Date.now() - Date.parse(at) > 36 * 36e5) {
  stale.textContent = `자료가 낡았습니다. 보호소 자료를 받은 시각은 ${stamp(at)}입니다. 가기 전에 공고 원문과 전화로 확인하세요.`
  stale.hidden = false
}

// ── 불러오지 못한 보호소 사진: 사진 자리에 글(공고 원문 링크 안에 있다)
// 내 사진(결과와, 읽는 동안의 미리보기)은 보호소 사진이 아니므로 건드리지 않는다. 미리보기는 고르기 전에 비어 있다
function noPhoto(img: HTMLImageElement) {
  if (!img.classList.contains('ph') || img.alt === '내 사진') return
  const text = document.createElement('span')
  text.className = 'ph ph-none'
  text.textContent = '사진을 불러오지 못했습니다. 공고 원문 보기'
  img.replaceWith(text)
}
document.addEventListener('error', e => { if (e.target instanceof HTMLImageElement) noPhoto(e.target) }, true)
for (const img of document.querySelectorAll<HTMLImageElement>('img.ph')) if (img.complete && !img.naturalWidth) noPhoto(img)

// ── 기억해 두기, 달력, 복사
const keepButton = (k: Kept, on: boolean) =>
  `<button class="btn" type="button" data-keep="${esc(k.id)}" data-kind="${esc(k.kind)}" data-org="${esc(k.org)}" aria-pressed="${on}">${on ? '기억해 둠' : '기억해 두기'}</button>`
function syncKept(id: string) {
  const on = saved.kept.some(k => k.id === id)
  for (const b of document.querySelectorAll<HTMLElement>(`[data-keep="${CSS.escape(id)}"]`)) {
    b.setAttribute('aria-pressed', String(on))
    b.textContent = on ? '기억해 둠' : '기억해 두기'
  }
}
for (const k of saved.kept) syncKept(k.id)

// ── 기억해 둔 개로 가는 막대(한 마리라도 있으면 화면 아래에)와 그 목록
const savedBar = $('saved-bar'), savedCount = $('saved-count'), savedDialog = $<HTMLDialogElement>('saved-dialog'), savedList = $('saved-list')
function syncBar() {
  if (!savedBar || !savedCount) return
  const n = saved.kept.length
  savedBar.hidden = !n
  document.body.classList.toggle('has-bar', n > 0)
  if (n) savedCount.textContent = savedLabel(n)
}
syncBar()
/** 목록과 지금 상태. 자료를 받지 못하면 이름만 낸다 */
async function openSaved() {
  if (!savedDialog || !savedList) return
  const byId = await getData().then(([file]) => new Map(file.dogs.map(d => [d.id, d])), () => null)
  savedList.innerHTML = saved.kept.map(k => `<li><span>${byId ? keptLine(k, byId.get(k.id), day) : `${esc(k.kind)}(${esc(k.org)}): 지금 상태를 불러오지 못했습니다`}</span>${keepButton(k, true)}</li>`).join('')
  savedDialog.showModal()
}

function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** 물을 말: 글을 그 자리에 보여 주고 클립보드에도 넣는다(복사가 막힌 브라우저에서는 보이는 글을 직접 고른다) */
function copy(el: HTMLElement) {
  const text = el.dataset.copy ?? ''
  if (!el.nextElementSibling?.classList.contains('copybox')) {
    const box = document.createElement('textarea')
    box.className = 'copybox'
    box.readOnly = true
    box.value = text
    box.setAttribute('aria-label', '물을 말')
    el.after(box)
    box.style.height = `${box.scrollHeight + 2}px`   // 글이 다 보이게(안에서 굴리지 않는다)
  }
  // 클립보드가 막힌 브라우저(웹뷰)에서는 글을 골라 두고 그렇게 알린다
  const byHand = () => { (el.nextElementSibling as HTMLTextAreaElement).select(); el.textContent = '아래 글을 길게 눌러 복사하세요' }
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => { el.textContent = '복사했습니다 · 아래 글' }, byHand)
  else byHand()
}

document.addEventListener('click', e => {
  const el = (e.target as Element).closest<HTMLElement>('[data-keep],[data-ics],[data-copy],[data-share],[data-saved],[data-close],[data-forget]')
  if (!el) return
  const d = el.dataset
  if (d.keep) {
    save(toggleKept(saved, { id: d.keep, kind: d.kind ?? '', org: d.org ?? '' }))
    syncKept(d.keep)
    syncBar()
  } else if ('saved' in d) void openSaved()
  else if ('close' in d) el.closest('dialog')?.close()
  else if ('forget' in d) { save(forgetPhoto(saved)); el.textContent = '지웠습니다' }
  else if (d.share && !d.copy) {
    // 공유하는 것은 이 사이트의 그 품종 결과 주소와 글 한 줄이다(사진 파일은 보내지 않는다). 기기 공유 창이 없으면 글과 주소를 복사한다
    const url = new URL(base + (d.b ? `?b=${encodeURIComponent(d.b)}` : ''), location.href).href
    if (navigator.share) navigator.share({ title: document.title, text: d.share, url }).catch(() => { /* 공유 창을 닫은 것 */ })
    else { d.copy = `${d.share}\n${url}`; copy(el) }
  } else if (d.ics) {
    download(`gonggo-${d.ics}.ics`, recheckIcs({ id: d.ics, kind: d.kind ?? '', org: d.org ?? '', end: d.end ?? day }, day))
    el.textContent = '달력 파일을 내려받았습니다'
  } else copy(el)
})

// ── 첫 화면
function home(pickPhoto: HTMLButtonElement, fileInput: HTMLInputElement, chips: HTMLElement, dialog: HTMLDialogElement, status: HTMLElement, bar: HTMLProgressElement, result: HTMLElement, again: HTMLElement) {
  const PAGE = 6
  /** 내 사진의 점수와 주소(지난번 사진의 점수로 다시 볼 때는 사진이 없다) */
  let mine: { like: [string, number][]; url: string | null } | null = null
  let picked = ''
  /** 사용자가 직접 품종을 고른 횟수(사진 판정이 늦게 끝나도 그사이의 선택을 덮지 않으려고 센다) */
  let picks = 0
  let region = saved.region, size = ''
  let lists: Dog[][] = [[], []]
  let shelters: DogsFile['shelters'] = {}

  /** 상태 글. 같은 글은 다시 쓰지 않는다(화면 읽기 프로그램이 되풀이해 읽지 않게). percent를 주면 진행 막대를 함께 보인다 */
  const say = (text: string, percent?: number) => {
    if (status.textContent !== text) status.textContent = text
    status.hidden = !text
    bar.hidden = percent === undefined
    if (percent !== undefined) bar.value = percent
  }
  const located = (d: Dog) => { const s = shelters[d.shelter]; return !!s && s.lat !== null && s.lng !== null }
  /** big: 맨 앞의 한 마리를 크게 보인다. 내 사진은 그 한 마리와만 나란히 둔다(줄마다 되풀이하지 않는다) */
  const rows = (dogs: Dog[], big = false) => dogs.map((d, i) => dogRow(d, shelters[d.shelter], { day, photos, kept: saved.kept.some(k => k.id === d.id), mine: big && i === 0 ? mine?.url ?? undefined : undefined, lost: !!region && !located(d), big: big && i === 0 })).join('')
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
      if (onChip) other.removeAttribute('aria-current'); else other.setAttribute('aria-current', 'true')
      name.textContent = onChip ? '' : '고름'
    }
  }
  const moreButton = (i: number, shown: number) => (lists[i].length > shown
    ? `<button class="btn mt-8" type="button" data-more="${i}" data-shown="${shown}">${moreLabel(lists[i].length, shown, 2 * PAGE)}</button>` : '')
  /** 고른 품종과 사진으로 개 묶음 둘을 낸다. 품종만 골랐으면 그 품종 하나에 점수 1을 준 묶음으로 견준다 */
  const groups = (breed: string, like: [string, number][] | null, file: DogsFile, likeMin: number) =>
    groupDogs(file.dogs, breed, like ? rankDogs(like, file.dogs) : breed === 'mix' ? null : rankDogs([[breed, 1]], file.dogs), likeMin)

  /** move: 결과의 머리를 화면 위로 옮기고 초점을 결과의 제목에 준다(고른 뒤 화면이 그대로면 된 줄 모른다) */
  async function show(move = true) {
    say('보호소 자료를 받는 중입니다.')
    let file: DogsFile, heads: HeadsFile
    try { [file, heads] = await getData() } catch { return say('자료를 불러오지 못했습니다. 연결을 확인하고 품종을 다시 골라 주세요.') }
    const head = heads.heads[picked]
    if (!head) return say('이 품종의 자료가 없습니다. 다른 품종을 골라 주세요.')
    const ko = esc(head.ko)
    shelters = file.shelters
    const sidos = [...new Set(file.dogs.map(d => sidoOf(d.org)))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ko'))
    if (!sidos.includes(region)) region = ''
    const g = groups(picked, mine?.like ?? null, file, heads.likeMin)
    const center = region ? centers(file.dogs, file.shelters)[region] : undefined
    // 기준을 넘는 개가 없으면 그래도 가까운 몇 마리를 그렇게 밝히고 낸다
    const closest = !g.alike.length && g.close.length > 0
    const alikeDogs = (closest ? g.close : g.alike).filter(d => fitsSize(d, size))
    lists = [orderDogs(g.recorded.filter(d => fitsSize(d, size)), shelters, region || null, center), region ? orderDogs(alikeDogs, shelters, region, center) : alikeDogs]
    const only = size ? ` · 지금 체중 ${SIZES[size][0]}만` : ''

    const near = region && `${esc(region)} 보호소들의 가운데에서 가까운 순`
    // 하나를 크게, 나머지는 목록: 사진으로 찾았으면 오늘 공고 전체에서 가장 닮은 개를 결과의 맨 위에(고른 품종, 거르기, 지역에 따라 바뀌지 않는다), 품종만 골랐으면 목록의 첫 개를 맨 위로 올리고 목록에서는 되풀이하지 않는다
    const top = mine && rankDogs(mine.like, file.dogs)[0], best = top ? top.dog : undefined
    const lead = mine ? -1 : lists[0].length ? 0 : lists[1].length ? 1 : -1
    const featured = mine && !best ? 0 : -1
    // 맨 위의 한 마리는 바로 전화할 수 있는 개. 그런 개가 없으면 목록의 첫 개
    const callable = lead < 0 ? undefined : lists[lead].find(d => shelters[d.shelter]?.tel)
    if (callable) lists[lead] = [callable, ...lists[lead].filter(d => d !== callable)]
    // 개가 없는 묶음에는 순서를 말하는 줄 대신 왜 비었는지와 바로 갈 곳을 낸다
    const group = (i: number, title: string, note: string, empty: string) => `<section class="grp" id="grp-${i}" tabindex="-1"><h3 class="grp-h">${title}</h3>`
      + (lists[i].length ? `<p class="small soft">${note}${only}</p>${i === 1 && picked !== 'mix' ? mixLine(lists[1]) : ''}${i === lead && lists[i].length === 1 ? '<p class="mt-8">맨 위에 보인 한 마리입니다.</p>' : ''}<ul class="dogs" data-list="${i}">${rows(lists[i].slice(i === lead ? 1 : 0, PAGE), i === featured)}</ul>${moreButton(i, PAGE)}` : emptyGroup(size ? `지금 체중이 ${SIZES[size][0]}인 개가 없습니다. 위에서 크기를 바꿔 보세요.` : empty, picked !== 'mix')) + `</section>`
    const pickButton = (key: string, label: string) => `<button class="btn" type="button" data-pick="${esc(key)}" aria-pressed="${key === picked}">${esc(label)}${key === picked ? ' · 고름' : ''}</button>`
    // 닮은 품종 셋: 첫째의 점수를 가득 찬 막대로 놓고 나머지를 견준다. 맞을 확률이 아니므로 수로 적지 않는다
    const guessRow = (key: string, p: number, first: number) => `<li><button class="guess-row" type="button" data-pick="${esc(key)}" aria-pressed="${key === picked}"><span class="guess-name">${esc(heads.heads[key].ko)}${key === picked ? ' · 고름' : ''}</span>`
      + `<span class="guess-track" aria-hidden="true"><span style="width:${Math.max(3, Math.round(p / first * 100))}%"></span></span></button></li>`

    const recordedGroup = picked === 'mix' && mine ? '' : group(0, `${ko}${josa(head.ko, '으로', '로')} 기록된 개 ${num(lists[0].length)}마리`,
      near ? `${near} · 좌표가 없는 보호소는 “거리 모름”으로 맨 뒤` : '바로 문의할 수 있는 개부터(공고 종료일이 이른 순)', `오늘 받은 공고 ${num(file.dogs.length)}마리 가운데 품종이 ${ko}${josa(head.ko, '으로', '로')} 적힌 개가 없습니다.`)
    const alikeGroup = picked === 'mix' && !mine ? `<p class="small soft mt-16">사진을 고르면 그 사진을 닮은 개를 따로 보여 줍니다.</p>`
      // 사진 점수의 후보가 아닌 품종은 견줄 점수가 없다. "닮은 개가 없다"고 하지 않는다
      : !mine && !head.cand ? `<p class="small soft mt-16">이 품종은 사진으로 견주는 후보가 아닙니다(위키데이터에서 영어 이름을 자동으로 찾지 못한 품종입니다).</p>`
      : closest ? group(1, `그래도 가장 가까운 개 ${num(lists[1].length)}마리`, `닮음 점수 ${heads.likeMin}을 넘는 개가 오늘은 없습니다. 많이 다를 수 있습니다 · ${near || '가까운 순'}`, '')
      : group(1, `${mine ? (mine.url ? '내 사진을' : '지난번 사진을') : `${ko}${josa(head.ko, '을', '를')}`} 닮은 개 ${num(lists[1].length)}마리`,
        `사진이 닮았다는 자동 판정이며 혈통이 아닙니다 · ${near || '닮은 순'} · 닮음 점수 ${heads.likeMin} 이상만`, `오늘 받은 공고 가운데 닮음 점수가 ${heads.likeMin} 이상인 개가 없습니다.`)

    const three = (mine?.like ?? []).slice(0, 3).filter(([key]) => heads.heads[key])
    const jump = (i: number, label: string) => (lists[i].length ? `<a class="btn" href="#grp-${i}" data-jump>${label} ${num(lists[i].length)}마리</a>` : '')
    const jumps = inOrder(!!mine, jump(0, '기록된 개'), jump(1, closest ? '가까운 개' : '닮은 개'))
    result.innerHTML = (mine ? `<div class="guess">${best ? `<h2 class="grp-h">${top!.score >= heads.likeMin ? '오늘 가장 닮은 개' : '그래도 가장 가까운 개'}</h2><p class="small soft">사진이 닮았다는 자동 판정이며 혈통이 아닙니다</p><ul class="dogs">${rows([best], true)}</ul>` : ''}`
      + `<h2 class="grp-h">폰이 보기에 가까운 품종</h2><ul>${three.map(([key, p]) => guessRow(key, p, three[0][1])).join('')}</ul>`
      + `<p class="small soft mt-8">막대는 셋끼리 견준 점수이며 맞을 확률이 아닙니다. 아니면 바꿔 주세요.</p>`
      + `<div class="btn-row">${pickButton('mix', '믹스견이에요')}<button class="btn" type="button" data-other>다른 품종 고르기</button></div></div>`
      : lead < 0 ? '' : `<div class="guess"><h2 class="grp-h">${ko}${lead ? `${josa(head.ko, '을', '를')} 닮은 개` : `${josa(head.ko, '으로', '로')} 기록된 개`}</h2>`
        + `<p class="small soft">${lead ? '사진이 닮았다는 자동 판정이며 혈통이 아닙니다' : `${callable ? '전화할 수 있는 개 가운데 ' : ''}${near ? '가장 가까운' : '공고 종료일이 가장 이른'} 개`}</p><ul class="dogs">${rows([lists[lead][0]], true)}</ul></div>`)
      + (jumps ? `<nav class="btn-row jumps mt-16" aria-label="보호소의 개로 바로 가기">${jumps}</nav>` : '')
      + head.html
      + `<div class="field mt-16"><p><label class="small" for="region">내 지역</label><select id="region"><option value="">고르지 않음</option>`
      + sidos.map(s => `<option${s === region ? ' selected' : ''}>${esc(s)}</option>`).join('') + `</select></p>`
      + `<p><label class="small" for="size">지금 체중</label><select id="size"><option value="">모두</option>${Object.entries(SIZES).map(([k, [name]]) => `<option value="${k}"${k === size ? ' selected' : ''}>${name}</option>`).join('')}</select></p></div>`
      + `<p class="small soft mt-8">지역을 고르면 가까운 순 · 위치 권한은 묻지 않습니다</p>`
      + `<p class="small soft">${statusNote}</p>`
      + inOrder(!!mine, recordedGroup, alikeGroup)
      + `<p class="small soft mt-16">사진·공고: <a class="tap" href="${SHELTER_HOME}" target="_blank" rel="noopener">${SHELTER_SOURCE}</a> · 받은 시각 ${stamp(file.fetchedAt)} · 가기 전에 전화로 확인하세요.</p>`
    result.hidden = false
    for (const el of document.querySelectorAll<HTMLElement>('[data-sample]')) el.hidden = true
    // 믹스견의 사실은 고르기 전과 믹스견을 골랐을 때만. 다른 품종의 결과에서는 닮은 개 묶음의 한 줄(mixLine)이 대신한다
    const fact = $('fact')
    if (fact) fact.hidden = picked !== 'mix'
    markPicked()
    say('')
    preview()
    if (move) {
      // 움직임은 이것 하나다. 움직임 줄이기 설정이면 바로 옮긴다
      result.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      const title = result.querySelector<HTMLElement>('.guess .grp-h, .slip-name')
      if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }) }
    }
    history.replaceState(null, '', `?b=${encodeURIComponent(picked)}`)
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
    let html = saved.kept.length ? `<p class="grp-h">기억해 둔 개 ${saved.kept.length}마리</p><ul>`
      + saved.kept.map(k => `<li><span>${keptLine(k, byId.get(k.id), day)}</span>${keepButton(k, true)}</li>`).join('') + `</ul>` : ''
    // 지난번 사진: 그 점수로 지금 닮은 개를 다시 세고, 누르면 사진을 다시 고르지 않아도 그 목록이 나온다
    if (photo?.like && heads.heads[photo.breed]) {
      const alike = groups(photo.breed, photo.like, file, heads.likeMin).alike
      html += `<p class="mt-8">${photoAgain(alike.length, newSince(photo, alike, file.fetchedAt))} <span class="small soft">지난번 자료 ${stamp(photo.at)}</span></p>`
        + `<button class="btn" type="button" data-again="photo">지난번 사진과 닮은 개 보기</button>`
    }
    const head = last && heads.heads[last.breed]
    if (last && head) {
      // 지난번 자료의 시각은 위의 사진 줄과 같으면 다시 적지 않는다
      const when = photo?.at === last.at ? '' : ` <span class="small soft">지난번 자료 ${stamp(last.at)}</span>`
      // 믹스견을 사진으로 찾았을 때는 기록된 개를 내지 않았으므로 세지 않는다
      const fresh = last.breed === 'mix' && last.like ? null : newSince(last, file.dogs.filter(d => d.breed === last.breed), file.fetchedAt)
      if (fresh !== null) html += `<p class="mt-8">새로 올라온 ${esc(head.ko)} ${num(fresh)}마리${when}</p>`
      if (heads.week > last.week && head.fresh.length) html += `<p class="mt-8">${esc(head.ko)}에 4주 안에서 이번 주에 처음 나온 “다만”: ${esc(head.fresh.join(', '))} · <a class="tap" href="${esc(base)}breed/${encodeURIComponent(last.breed)}/">${esc(head.ko)} 쪽에서 보기</a></p>`
      // 사진으로 찾았던 묶음이면 위의 단추가 같은 결과를 연다
      if (!last.like) html += `<button class="btn" type="button" data-again>지난번에 본 ${esc(head.ko)} 결과 다시 보기</button>`
    }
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

  async function onPhoto(file: File) {
    preview()
    const before = picks   // 사진을 읽기 시작할 때까지 사용자가 고른 횟수
    if (file.size >= 12 * 1024 * 1024) return say('사진이 12MB를 넘습니다. 더 작은 사진으로 다시 고르거나 아래에서 품종을 골라 주세요.')
    let image: ImageBitmap
    // 모델이 보는 크기(224px)로 줄여 읽는다. 읽지 못하는 형식이면 여기서 던진다
    try { image = await createImageBitmap(file, { resizeWidth: 224, resizeHeight: 224, resizeQuality: 'high' }) } catch {
      return say('이 사진을 읽지 못했습니다(HEIC 같은 형식일 수 있습니다). JPG나 PNG 사진으로 다시 고르거나 아래에서 품종을 골라 주세요.')
    }
    preview(URL.createObjectURL(file))
    say('사진 읽는 도구를 준비하는 중입니다. 그동안 아래에서 품종을 골라 볼 수 있습니다.')
    try {
      const [{ recognize }, model] = await Promise.all([import('./recognize.ts'), get<ModelFile>('data/model.json')])
      const like = await recognize(image, model, say)
      if (!like) return say('강아지를 알아보지 못했습니다. 강아지가 잘 보이는 사진으로 다시 고르거나 아래에서 품종을 골라 주세요.')
      if (mine?.url) URL.revokeObjectURL(mine.url)
      mine = { like, url: URL.createObjectURL(file) }
      const auto = await getData().then(([file, heads]) => firstPick(like, heads.heads, new Set(file.dogs.map(d => d.breed))), () => like[0][0])
      picked = pickAfterPhoto(before, picks, picked, auto)
      await show()
    } catch (e) {
      if ((e as Error).name === 'RetryOtherWay') {
        say('사진 읽기에 실패했습니다. [다시 시도]를 누르면 다른 방식으로 읽습니다. 아래에서 품종을 골라도 됩니다.')
        status.insertAdjacentHTML('beforeend', ' <button class="btn" type="button" data-reload>다시 시도</button>')
        return
      }
      say('사진 읽기에 실패했습니다(모델을 받지 못했거나 이 기기에서 돌리지 못했습니다). 아래에서 품종을 골라 주세요.')
      chips.querySelector<HTMLElement>('[data-pick]')?.focus()
    } finally { image.close() }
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
  const search = $<HTMLInputElement>('breed-search'), none = $('breed-none')
  search?.addEventListener('input', () => {
    let found = 0
    for (const li of dialog.querySelectorAll<HTMLElement>('#breed-list li')) { li.hidden = !matchesBreed(li.dataset.name ?? '', search.value); found += Number(!li.hidden) }
    if (none) none.hidden = found > 0
  })
  result.addEventListener('change', e => {
    const el = e.target as HTMLSelectElement
    if (el.id === 'region') region = el.value
    else if (el.id === 'size') size = el.value
    else return
    void show(false).then(() => $(el.id)?.focus())
  })
  document.addEventListener('click', e => {
    const el = (e.target as Element).closest<HTMLElement>('[data-pick],[data-more],[data-other],[data-again],[data-reload]')
    if (!el) return
    const d = el.dataset
    if ('reload' in d) location.reload()   // 쪽을 다시 열면 다른 방식(WASM)으로 올린다
    else if (d.pick) {
      e.preventDefault()   // 칩은 스크립트가 없을 때 품종 쪽으로 가는 링크다
      if (dialog.open) dialog.close()
      picks++; picked = d.pick; void show()
    }
    else if (d.more) {
      const i = Number(d.more), shown = Number(d.shown), list = result.querySelector(`[data-list="${i}"]`)!
      list.insertAdjacentHTML('beforeend', rows(lists[i].slice(shown, shown + 2 * PAGE)))
      list.children[shown]?.querySelector('a')?.focus()   // 단추가 사라지므로 새로 나온 첫 줄로 초점을 옮긴다
      el.outerHTML = moreButton(i, shown + 2 * PAGE)
    } else if ('other' in d) {
      dialog.showModal()
      search?.focus()
    } else {
      const from = d.again === 'photo' ? saved.photo : saved.last
      if (!from) return
      picks++
      picked = from.breed
      // 이번에 고른 사진이 그대로 있으면(저장된 점수가 그 사진의 것이다) 그 사진을 쓴다
      mine = d.again === 'photo' && from.like ? (mine?.url ? mine : { like: from.like, url: null }) : null
      void show()
    }
  })

  pickPhoto.disabled = false
  for (const b of chips.querySelectorAll<HTMLButtonElement>('button')) b.disabled = false
  // 주소에 품종이 있으면(?b=) 그 품종의 결과를 바로 연다. 다시 온 사람의 맨 위 줄을 먼저 만든다(show가 지난번 기록을 바꾼다).
  void showAgain().then(() => {
    const asked = new URLSearchParams(location.search).get('b')
    if (asked && !picked) { picked = asked; void show(false) }   // 주소로 바로 연 결과는 옮기지 않는다(다시 왔을 때의 맨 위 줄이 먼저 보이게)
  })
}

const pickPhoto = $<HTMLButtonElement>('pick-photo'), fileInput = $<HTMLInputElement>('photo-file'), chips = $('chips'), dialog = $<HTMLDialogElement>('breed-dialog')
const status = $('status'), bar = $<HTMLProgressElement>('load-bar'), result = $('result'), again = $('again')
if (pickPhoto && fileInput && chips && dialog && status && bar && result && again) home(pickPhoto, fileInput, chips, dialog, status, bar, result, again)
