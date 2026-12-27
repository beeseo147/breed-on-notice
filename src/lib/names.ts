import type { Breed } from './types.ts'

export interface WikiBreed {
  id: string
  ko: string
  en: string | null
  alts: string[]
  /** 이 품종의 글이 있는 위키백과 언어판 등의 수. 널리 알려진 품종인지 가른다 */
  links?: number
}

export function breedWord(name: string) {
  return name.normalize('NFC').replace(/\s*\([^()]*\)\s*$/, '').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()
}

// 받침과 초성의 같은 자음을 똑같이 읽는다. ‘독’과 ‘도그’의 차이는 ㅡ 하나다.
function jamo(name: string) {
  return name.normalize('NFD')
    .replace(/[\u1100-\u1112]/g, c => 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[c.charCodeAt(0) - 0x1100])
    .replace(/[\u11a8-\u11c2]/g, c => 'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'[c.charCodeAt(0) - 0x11a8])
}

function oneApart(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(a.length < b.length ? i : i + 1) === b.slice(b.length < a.length ? i : i + 1)
}

function stem(s: string) {
  return s.length > 2 ? s.replace(/[개견]$/, '') : s
}

export function breedOf(name: string, breeds: Breed[]): string | null {
  if (/믹스\s*견/.test(name)) return breeds.find(b => b.key === 'mix')?.key ?? null
  const word = breedWord(name)
  if (!word || word === '기타') return null
  const base = stem(word)
  const letters = jamo(base)
  const sized = word.replace(/^(?:토이|미니어[처쳐]|미니|미디[엄움]|스탠[다더]드|자이언트|[소중대]형)/, '')
  const branch = breedWord(name.replace(/\s+\p{L}+$/u, ''))
  const exact = new Set<Breed>(), near = new Set<Breed>(), variant = new Set<Breed>()
  for (const breed of breeds) {
    for (const label of [breed.ko, ...breed.names]) {
      const known = breedWord(label)
      if (word === known) exact.add(breed)
      else if (base.length >= 2 && stem(known).length >= 2 && oneApart(letters, jamo(stem(known)))) near.add(breed)
      else if (known.length >= 2 && (known === sized || known === branch)) variant.add(breed)
    }
  }
  const best = exact.size ? exact : near.size ? near : variant
  return best.size === 1 ? [...best][0].key : null
}

export function buildBreeds(genrankNames: string[], shelterKinds: string[], wikidata: WikiBreed[]): Breed[] {
  const catalog = wikidata.map(({ id, ko, en, alts }) => ({
    key: id.toLowerCase(), ko, en, names: alts,
  }))
  const mix = catalog.find(b => [b.ko, ...b.names].some(n => breedWord(n) === '믹스견'))
  if (mix) {
    mix.names = [mix.ko, ...mix.names]
    mix.key = 'mix'
    mix.ko = '믹스견'
    mix.en = null
  } else catalog.push({ key: 'mix', ko: '믹스견', en: null, names: [] })

  for (const name of new Set(shelterKinds)) {
    const key = breedWord(name)
    if (key && key !== '기타' && !breedOf(name, catalog)) catalog.push({ key, ko: name, en: null, names: [] })
  }
  const result = new Map<string, Breed>()
  for (const name of new Set([...genrankNames, ...shelterKinds])) {
    const key = breedOf(name, catalog)
    const breed = catalog.find(b => b.key === key)
    if (!breed) continue
    if (!result.has(breed.key)) {
      const ko = breed.key === breedWord(breed.ko) ? name : breed.ko
      result.set(breed.key, { key: breed.key, ko, en: breed.en, names: [] })
    }
    result.get(breed.key)!.names.push(name)
  }
  return [...result.values()]
}
