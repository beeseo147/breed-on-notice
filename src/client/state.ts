// 기기 저장소(localStorage)에 남기는 것: 기억해 둔 개, 마지막에 고른 묶음과 그때 본 자료, 마지막으로 읽은 사진의 닮은 품종 점수(사진 파일이 아니다). DOM을 쓰지 않는다(테스트가 Node에서 돈다).
// 저장소의 값은 믿지 않는다: 꼴이 다른 항목은 버린다.
import { today } from '../lib/render.ts'

/** 기억해 둔 개. 목록에서 내려간 뒤에도 무엇이었는지 말할 수 있게 품종과 관할을 함께 둔다 */
export type Kept = { id: string; kind: string; org: string }
/** 마지막에 고른 묶음. like는 내 사진의 점수(품종만 골랐으면 null), at은 그때 자료의 받은 시각, week는 그때의 측정 주, seen은 그때 나온 개의 유기번호 */
export type Last = { breed: string; like: [string, number][] | null; at: string; week: string; seen: string[] }
/** photo: 마지막으로 사진으로 찾은 묶음(like가 늘 있다). 그 뒤에 품종만 골라도 남아서, 다음에 열 때 사진을 다시 고르지 않고 닮은 개를 다시 본다 */
export type Saved = { kept: Kept[]; last: Last | null; photo: Last | null; region: string }

export const STORE_KEY = 'gonggo:v1'
export const EMPTY: Saved = { kept: [], last: null, photo: null, region: '' }

const str = (v: unknown): v is string => typeof v === 'string'
const isId = (v: unknown): v is string => str(v) && /^\d{6,20}$/.test(v)
const isKept = (v: unknown): v is Kept => !!v && typeof v === 'object' && isId((v as Kept).id) && str((v as Kept).kind) && str((v as Kept).org)
const isLike = (v: unknown): v is [string, number][] =>
  Array.isArray(v) && v.every(p => Array.isArray(p) && p.length === 2 && str(p[0]) && typeof p[1] === 'number' && Number.isFinite(p[1]))

function readLast(v: unknown): Last | null {
  if (!v || typeof v !== 'object') return null
  const l = v as Last
  const ok = str(l.breed) && (l.like === null || isLike(l.like)) && str(l.at) && str(l.week) && Array.isArray(l.seen) && l.seen.every(str)
  return ok ? { breed: l.breed, like: l.like && l.like.slice(0, 8), at: l.at, week: l.week, seen: l.seen } : null
}

export function readSaved(raw: string | null): Saved {
  let v: Partial<Saved> | null = null
  try { v = raw ? JSON.parse(raw) : null } catch { /* 깨진 값은 없는 것으로 */ }
  if (!v || typeof v !== 'object') return EMPTY
  const last = readLast(v.last)
  return {
    kept: (Array.isArray(v.kept) ? v.kept : []).filter(isKept).map(({ id, kind, org }) => ({ id, kind, org })),
    last,
    // photo 칸이 생기기 전에 사진으로 찾았던 기기: 마지막 묶음이 사진의 것이면 그것을 쓴다
    photo: [readLast(v.photo), last].find(l => l?.like?.length) ?? null,
    region: str(v.region) ? v.region : '',
  }
}

export function toggleKept(saved: Saved, dog: Kept): Saved {
  const has = saved.kept.some(k => k.id === dog.id)
  return { ...saved, kept: has ? saved.kept.filter(k => k.id !== dog.id) : [...saved.kept, dog] }
}

/** 사진에서 얻은 점수를 지운다(안내 쪽의 [지우기]). 사진으로 찾았던 마지막 묶음도 점수를 담고 있으므로 함께 지운다 */
export const forgetPhoto = (saved: Saved): Saved => ({ ...saved, photo: null, last: saved.last?.like ? null : saved.last })

/** 사진 판정이 끝났을 때 펼칠 품종: 기다리는 사이 사용자가 직접 골랐으면(고른 횟수가 달라졌으면) 그 선택을 둔다. auto는 사진으로 고른 것 */
export const pickAfterPhoto = (picksAtStart: number, picksNow: number, current: string, auto: string) =>
  (picksNow !== picksAtStart && current ? current : auto)

/**
 * 지난번 이후 새로 올라온 개의 수: 공고 시작일이 지난번 자료의 날짜(한국 날짜) 이후이고 그때 본 목록에 없던 개.
 * 시작일을 보는 까닭: 후보 품종이 바뀌거나 사진 점수가 늦게 붙어 이번에 처음 걸린 옛 개를 "새로"라고 하지 않으려고.
 * 지난번이 없거나 자료가 그때와 같으면 null
 */
export function newSince(last: Last | null, dogs: { id: string; start: string }[], at: string): number | null {
  const then = last ? Date.parse(last.at) : NaN
  if (!last || last.at === at || Number.isNaN(then)) return null
  const seen = new Set(last.seen), since = today(then)
  return dogs.filter(d => d.start >= since && !seen.has(d.id)).length
}
