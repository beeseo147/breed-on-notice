// 보호소 API(공공데이터포털)를 받고 다듬는다. 키와 키가 든 주소는 오류 글에도 넣지 않는다(고정 문구만 쓴다).
import type { Dog, Shelter } from './types.ts'

export type Raw = Record<string, unknown>
export class ShelterError extends Error {}

const str = (v: unknown) => typeof v === 'string' ? v.trim() : ''

// ── 받는 자리에서 지우는 것

/** 휴대전화 번호 모양. 글 칸(주소·특징)에도 들어 있다. */
const MOBILE = /(?<!\d)01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/g
/** 글 칸에서 휴대전화 번호와 동물등록번호(15자리. 특징 글에 적어 둔 것이 실제로 있다)를 지운다. */
export const noPhone = (text: string) => text.replace(MOBILE, '').replace(/\d{15,}/g, '')
  .replace(/\(\s*\)/g, '').replace(/[ \t]{2,}/g, ' ').trim()
/** 보호소 전화. 휴대전화 번호거나 번호가 아니면(보호센터 정보 API는 휴대전화인 곳을 '***********'로 가려서 준다) null. */
export const tel = (v: unknown) => {
  const s = str(v), digits = s.replace(/\D/g, '')
  return digits.length >= 8 && !/^01[016789]/.test(digits) ? s : null
}

// 쓰는 칸만 남긴다. 대표자 이름(careOwnerNm)·동물등록번호(rfidCd)·입양 안내 글(adptnTxt 등)은 여기서 떨어진다.
const DOG_KEYS = ['desertionNo', 'kindNm', 'age', 'weight', 'sexCd', 'neuterYn', 'colorCd', 'specialMark', 'happenPlace',
  'noticeSdt', 'noticeEdt', 'popfile1', 'careRegNo', 'careNm', 'careTel', 'careAddr', 'orgNm']
const SHELTER_KEYS = ['careRegNo', 'careNm', 'careTel', 'careAddr', 'lat', 'lng', 'weekOprStime', 'weekOprEtime', 'closeDay']
/** 사람이 적은 글 칸. 번호·주소·날짜 칸은 숫자를 건드리면 안 된다. */
const TEXT = new Set(['kindNm', 'colorCd', 'specialMark', 'happenPlace', 'careNm', 'careAddr', 'orgNm'])

function scrub(raw: Raw, keys: string[]): Raw {
  const out: Raw = {}
  for (const k of keys) {
    const v = raw[k]
    if (v === undefined) continue
    out[k] = k === 'careTel' ? tel(v) : TEXT.has(k) && typeof v === 'string' ? noPhone(v) : v
  }
  return out
}
export const scrubDog = (raw: Raw) => scrub(raw, DOG_KEYS)
export const scrubShelter = (raw: Raw) => scrub(raw, SHELTER_KEYS)

// ── 받기

type Deps = { key: string; fetch: typeof fetch; sleep: (ms: number) => Promise<void> }

async function page(o: Deps, path: string, params: Record<string, string>): Promise<{ total: number; items: Raw[] }> {
  const u = new URL('https://apis.data.go.kr/1543061/' + path)
  u.search = String(new URLSearchParams({ serviceKey: o.key, _type: 'json', ...params }))
  let why = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await o.sleep(2000)
    try {
      const res = await o.fetch(u)
      if (!res.ok) { why = `HTTP ${res.status}`; continue }
      const body = (await res.json() as { response?: { header?: { resultCode?: unknown }; body?: { totalCount?: unknown; items?: { item?: unknown } } } }).response
      const code = String(body?.header?.resultCode ?? '').slice(0, 4)
      if (code !== '00') { why = `결과 코드 ${/^\d+$/.test(code) ? code : '없음'}`; continue }
      const item = body?.body?.items?.item ?? []
      return { total: Number(body?.body?.totalCount) || 0, items: (Array.isArray(item) ? item : [item]) as Raw[] }
    } catch {
      why = '연결하지 못했거나 JSON이 아닙니다'   // 오류 객체에는 주소(키)가 들어 있을 수 있어 옮기지 않는다
    }
  }
  throw new ShelterError(`${path}: ${why}`)
}

/** 개(upkind=417000)의 공고 중 또는 보호 중 전부. 0건이거나 도중에 끊기면 던진다. */
export async function fetchDogs(o: Deps, state: 'notice' | 'protect'): Promise<Raw[]> {
  const all: Raw[] = []
  for (let p = 1; p <= 20; p++) {
    if (p > 1) await o.sleep(500)
    const r = await page(o, 'abandonmentPublicService_v2/abandonmentPublic_v2',
      { upkind: '417000', state, numOfRows: '1000', pageNo: String(p) })
    all.push(...r.items.map(scrubDog))
    // 전체 건수가 빠진 응답을 0으로 읽으면 첫 쪽만 받고 성공으로 끝나 앞서 받은 온전한 자료를 덮는다
    if (r.items.length && !r.total) throw new ShelterError(`${state}: 전체 건수가 없습니다`)
    if (!r.items.length || all.length >= r.total) {
      if (!all.length || all.length < r.total) throw new ShelterError(`${state}: ${r.total}건 중 ${all.length}건만 받았습니다`)
      return all
    }
  }
  throw new ShelterError(`${state}: 20쪽을 넘습니다`)
}

/** 보호센터 정보. totalCount는 믿을 수 없어(884라 하고 343곳만 준다) 빈 쪽이 나올 때까지 100건씩 받는다. */
export async function fetchShelters(o: Deps): Promise<Raw[]> {
  const all: Raw[] = []
  for (let p = 1; p <= 20; p++) {
    if (p > 1) await o.sleep(500)
    const r = await page(o, 'animalShelterSrvc_v2/shelterInfo_v2', { numOfRows: '100', pageNo: String(p) })
    all.push(...r.items.map(scrubShelter))
    if (r.items.length < 100) break
  }
  if (!all.length) throw new ShelterError('보호센터 정보: 0건')
  return all
}

// ── 다듬기

export function parseAge(age: string): { born: number | null; puppy: boolean } {
  const year = /^\s*(\d{4})/.exec(age)
  return { born: year ? Number(year[1]) : null, puppy: /미만/.test(age) }
}

/** `12..5(Kg)`, `3,6(Kg)`, `28 (Kg)` 꼴도 읽는다. 0 이하와 100 넘는 값(`900(Kg)`이 실제로 있다)은 모르는 것으로 둔다. */
export function parseKg(weight: string): number | null {
  const n = parseFloat(weight.replace(',', '.').replace(/\.{2,}/, '.').replace(/\s/g, ''))
  return n > 0 && n <= 100 ? n : null
}

const day = (v: unknown) => str(v).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], other: T): T =>
  allowed.includes(v as T) ? v as T : other

/** 원본 한 건(scrubDog을 거친 것) → Dog. breed와 like는 부르는 쪽이 준다. */
export function toDog(raw: Raw, state: Dog['state'], breed: string | null, like: Dog['like']): Dog {
  const photo = str(raw.popfile1).replace(/^http:\/\//, 'https://')
  const age = parseAge(str(raw.age)), kg = parseKg(str(raw.weight))
  return {
    id: str(raw.desertionNo), kind: str(raw.kindNm), breed,
    ...age, kg: age.puppy && kg !== null && kg > 15 ? null : kg,   // 60일 미만인데 15kg을 넘으면 나이와 체중 가운데 하나가 잘못 적힌 것이다
    sex: oneOf(raw.sexCd, ['M', 'F', 'Q'], 'Q'), neuter: oneOf(raw.neuterYn, ['Y', 'N', 'U'], 'U'),
    color: str(raw.colorCd), mark: str(raw.specialMark), found: str(raw.happenPlace),
    start: day(raw.noticeSdt), end: day(raw.noticeEdt), state,
    shelter: str(raw.careRegNo), org: str(raw.orgNm),
    photo: photo.startsWith('https://') ? photo : null, like,
  }
}

/**
 * 공고에 적힌 보호소(이름·주소·전화는 공고 쪽이 새 값이다) + 보호센터 정보(좌표·운영 시각). info는 없을 수 있다.
 * 공고의 전화가 휴대전화라 비웠으면 보호센터 정보의 전화를 쓴다. 그쪽도 대부분 가려져 온다
 * (2026-12-23: 전화가 비워진 866마리 중 53마리만 이렇게 번호를 얻는다).
 * 좌표는 0이거나 한국 밖(위도 33~39, 경도 124~132)이면 없는 것으로 둔다. (0, 0)으로 오는 보호소가 실제로 있다.
 */
export function toShelter(dog: Raw, info?: Raw): Shelter {
  const lat = Number(info?.lat), lng = Number(info?.lng)
  const inKorea = lat >= 33 && lat <= 39 && lng >= 124 && lng <= 132
  const closed = str(info?.closeDay)
  return {
    id: str(dog.careRegNo), name: str(dog.careNm), addr: str(dog.careAddr),
    tel: tel(dog.careTel) ?? tel(info?.careTel),
    lat: inKorea ? lat : null, lng: inKorea ? lng : null,
    open: str(info?.weekOprStime) || null, close: str(info?.weekOprEtime) || null,
    closedDays: /[가-힣]/.test(closed) ? closed : null,   // '0', '1+15+10' 같은 값은 뜻을 알 수 없어 버린다
  }
}
