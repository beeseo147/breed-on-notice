// 기기 저장소(localStorage)에 남기는 것: 기억해 둔 개, 마지막에 고른 묶음과 그때 본 자료. DOM을 쓰지 않는다(테스트가 Node에서 돈다).
// 저장소의 값은 믿지 않는다: 꼴이 다른 항목은 버린다.
import { today } from '../lib/render.ts'

/** 기억해 둔 개. 목록에서 내려간 뒤에도 무엇이었는지 말할 수 있게 품종과 관할을 함께 둔다 */
export type Kept = { id: string; kind: string; org: string }
/** 마지막에 고른 묶음. like는 내 사진의 점수(품종만 골랐으면 null), at은 그때 자료의 받은 시각, week는 그때의 측정 주, seen은 그때 나온 개의 유기번호 */
export type Last = { breed: string; like: [string, number][] | null; at: string; week: string; seen: string[] }
export type Saved = { kept: Kept[]; last: Last | null; region: string }

export const STORE_KEY = 'gonggo:v1'
export const EMPTY: Saved = { kept: [], last: null, region: '' }

const str = (v: unknown): v is string => typeof v === 'string'
const isId = (v: unknown): v is string => str(v) && /^\d{6,20}$/.test(v)
const isKept = (v: unknown): v is Kept => !!v && typeof v === 'object' && isId((v as Kept).id) && str((v as Kept).kind) && str((v as Kept).org)
const isLike = (v: unknown): v is [string, number][] =>
  Array.isArray(v) && v.every(p => Array.isArray(p) && p.length === 2 && str(p[0]) && typeof p[1] === 'number' && Number.isFinite(p[1]))

function readLast(v: unknown): Last | null {
  if (!v || typeof v !== 'object') return null
  const l = v as Last
  const ok = str(l.breed) && (l.like === null || isLike(l.like)) && str(l.at) && str(l.week) && Array.isArray(l.seen) && l.seen.every(str)
  return ok ? { breed: l.breed, like: l.like, at: l.at, week: l.week, seen: l.seen } : null
}

export function readSaved(raw: string | null): Saved {
  let v: Partial<Saved> | null = null
  try { v = raw ? JSON.parse(raw) : null } catch { /* 깨진 값은 없는 것으로 */ }
  if (!v || typeof v !== 'object') return EMPTY
  return {
    kept: (Array.isArray(v.kept) ? v.kept : []).filter(isKept).map(({ id, kind, org }) => ({ id, kind, org })),
    last: readLast(v.last),
    region: str(v.region) ? v.region : '',
  }
}

export function toggleKept(saved: Saved, dog: Kept): Saved {
  const has = saved.kept.some(k => k.id === dog.id)
  return { ...saved, kept: has ? saved.kept.filter(k => k.id !== dog.id) : [...saved.kept, dog] }
}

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
