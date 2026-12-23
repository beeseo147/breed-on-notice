// .cache의 개·보호소·사진 벡터 + data/genrank + data/names.json → public/data/dogs.json, src/data/site.json
// 실행: npm run data. 받은 보호소 자료가 없으면(키가 없는 빌드) tests/fixtures로 만들고 stats.fixture로 밝힌다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pickFact } from '../src/lib/fact.ts'
import { LIKE_MIN, likeFromVector, likeness } from '../src/lib/likeness.ts'
import { breedOf, buildBreeds, type WikiBreed } from '../src/lib/names.ts'
import { BUT_MIN } from '../src/lib/render.ts'
import { scrubDog, scrubShelter, toDog, toShelter, type Raw } from '../src/lib/shelter.ts'
import { AI_NOTE, buildTalk, loadAnswers } from '../src/lib/talk.ts'
import type { Breed, BreedTalk, Dog, DogsFile, ModelFile, SiteData } from '../src/lib/types.ts'

export const readJson = <T>(path: string): T | null =>
  existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) as T : null

/** .cache/profiles.json: 사진의 그림 벡터(유기번호 → base64 float32). 후보 품종이 바뀌어도 사진을 다시 받지 않으려고 점수가 아니라 벡터를 둔다. */
export type Profiles = { model: string; vec: Record<string, string> }
/** 벡터를 만든 방법의 이름. 모델·dtype·사진을 줄이는 방법 가운데 하나라도 바뀌면 쌓아 둔 벡터를 버린다. */
export const profileName = (m: Pick<ModelFile, 'model' | 'dtype'>) => `${m.model} ${m.dtype} lanczos224`
export const encodeVec = (v: ArrayLike<number>) => Buffer.from(Float32Array.from(v).buffer).toString('base64')
export const decodeVec = (s: string) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer, b.byteOffset, b.length / 4) }

export type ShelterCache = { fetchedAt: string; notice: Raw[]; protect: Raw[]; shelters: Raw[]; fixture: boolean }

export function loadShelter(): ShelterCache {
  const dogs = readJson<Pick<ShelterCache, 'fetchedAt' | 'notice' | 'protect'>>('.cache/shelter/dogs.json')
  if (!dogs) {
    const notice = readJson<Raw[]>('tests/fixtures/shelter.json') ?? []
    return { fetchedAt: new Date().toISOString(), notice, protect: [], shelters: [], fixture: true }
  }
  const shelters = readJson<{ shelters: Raw[] }>('.cache/shelter/shelters.json')?.shelters ?? []
  return { ...dogs, shelters, fixture: false }
}

/** GenRank 답과 품종 목록. kinds는 보호소 공고에 실제로 나온 품종 이름이다. */
export function loadGenrank(kinds: string[]) {
  const answers = loadAnswers()
  const names = [...new Set(answers.flatMap(a => a.entities))]
  const breeds = buildBreeds(names, kinds, readJson<WikiBreed[]>('data/names.json') ?? [])
  return { answers, breeds, talk: buildTalk(answers, breeds) }
}

/**
 * 사진을 견줄 후보 품종: 영어 이름이 있고, 공고에 10마리 이상 나왔거나 GenRank가 10편 이상 권한 품종. 믹스견은 후보가 아니다.
 * 마릿수로 거르는 까닭: 공고에 몇 마리뿐인 품종까지 후보로 두면 그 이름이 믹스견을 끌어간다
 * (2026-12-23: 기록된 개가 5마리인 풍산개가 믹스견의 42%에서 첫째였고, 진돗개 71마리 중 44마리의 첫째를 가져갔다).
 * 답의 수로 거르는 까닭도 같다: 몇 편만 권했고 공고에는 없는 품종이 닮은 품종의 첫째를 가져간다
 * (3편이 문턱일 때 4편이 권한 포르투갈 워터 도그가 검은 푸들 사진의 첫째였다. 10편으로 올리자 후보 33 → 17개, 첫째가 맞는 개 71.9% → 75.6%).
 */
export function pickCandidates(breeds: Breed[], noticed: Map<string, number>, talk: Map<string, BreedTalk>): Breed[] {
  return breeds.filter(b => b.en && b.key !== 'mix'
    && ((noticed.get(b.key) ?? 0) >= 10 || (talk.get(b.key)?.recAnswers ?? 0) >= 10))
}

/** 원본 → DogsFile. 지울 것은 여기서 한 번 더 지운다(고정 자료처럼 받는 자리를 거치지 않은 것도 들어온다). */
export function buildDogs(
  src: Pick<ShelterCache, 'fetchedAt' | 'notice' | 'protect' | 'shelters'>,
  breedOfKind: (kind: string) => string | null,
  likeOf: (id: string) => Dog['like'],
): DogsFile {
  const info = new Map(src.shelters.map(s => [s.careRegNo, scrubShelter(s)]))
  const dogs = new Map<string, Dog>(), shelters: DogsFile['shelters'] = {}
  for (const state of ['notice', 'protect'] as const) {
    for (const original of src[state]) {
      const raw = scrubDog(original)
      const dog = toDog(raw, state, null, [])
      if (!dog.id || dogs.has(dog.id)) continue
      dogs.set(dog.id, { ...dog, breed: breedOfKind(dog.kind), like: likeOf(dog.id) })
      shelters[dog.shelter] ??= toShelter(raw, info.get(raw.careRegNo))
    }
  }
  return { fetchedAt: src.fetchedAt, dogs: [...dogs.values()], shelters }
}

/** 닮음이 이 값 이상인 짝끼리는 like로 가릴 수 없다고 본다(2026-12-23: 481쌍이 이 띠에 들었다). */
const TIE = 0.999

/**
 * 견본이 될 수 있는 품종: GenRank가 10편 이상 권했고, 권한 답 BUT_MIN편 이상이 말한 주의점이 하나라도 있는 품종.
 * 견본의 머리에 그 품종의 "다만"이 실리는데, 한두 편만 말한 주의점뿐인 품종은 그 자리가 빈약하다(문턱은 화면과 같은 값을 쓴다).
 * 권한 답 수만 아는 곳(주의점을 싣지 않은 요약으로 다시 골라 보는 배포 폴더의 검사)에서는 뒤의 조건을 볼 수 없어 앞의 조건만 본다.
 */
const fits = (t?: BreedTalk) => !!t && t.recAnswers >= 10
  && (!t.caveats || t.caveats.some(c => c.said >= BUT_MIN && c.lines.length > 0))

/**
 * 견본: 위의 품종으로 기록된 다 자란 개와, 그 개를 가장 닮은 믹스견.
 * 닮음(like끼리의 코사인, 반올림 전)이 가장 높은 짝을 고르되, TIE 이상인 짝이 여럿이면 그 가운데 사진의 그림 벡터가 가장 가까운 짝이다
 * (like는 품종 점수의 모양만 견줘서, 모양이 같아도 털빛이 다른 두 마리가 닮음 1로 나온다). 싣는 점수는 like끼리의 닮음이다.
 * 견본의 머리가 그 품종의 말이므로, 사진의 첫째 품종이 기록된 품종과 같은 개만 본다.
 */
export function pickSample(
  dogs: Dog[], talk: Record<string, BreedTalk>, year: number, photoCos: (dog: Dog, twin: Dog) => number = () => 0,
): SiteData['sample'] {
  const shown = (d: Dog) => d.photo !== null && d.like.length > 0
  const mixes = dogs.filter(d => d.breed === 'mix' && shown(d))
  let best: { dog: Dog; twin: Dog; score: number; photo: number } | null = null
  for (const dog of dogs) {
    if (!shown(dog) || !dog.breed || dog.breed === 'mix' || !fits(talk[dog.breed])) continue
    if (dog.born === null || dog.born > year - 1 || dog.puppy || dog.like[0][0] !== dog.breed) continue
    for (const twin of mixes) {
      const score = likeness(dog.like, twin.like)
      const photo = score >= TIE ? photoCos(dog, twin) : 0
      if (!best || (score >= TIE && best.score >= TIE ? photo > best.photo : score > best.score)) best = { dog, twin, score, photo }
    }
  }
  return best && { dog: best.dog, twin: best.twin, score: Math.round(best.score * 1000) / 1000 }
}

/**
 * 견본의 두 마리를 목록 맨 앞에 둔다. 그러면 그림 벡터가 없는 곳에서도 dogs.json만으로 pickSample이 같은 견본을 다시 고른다
 * (동점 띠에서는 먼저 나온 짝이 남는다). 배포 폴더의 검사가 그렇게 첫 화면과 맞춰 본다.
 */
export function sampleFirst(dogs: Dog[], sample: SiteData['sample']): Dog[] {
  return sample ? [sample.dog, sample.twin, ...dogs.filter(d => d !== sample.dog && d !== sample.twin)] : dogs
}

const cosine = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let dot = 0, na = 0, nb = 0
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i] }
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

if (import.meta.main) {
  const shelter = loadShelter()
  const kinds = [...new Set([...shelter.notice, ...shelter.protect].map(d => String(d.kindNm ?? '').trim()))]
  const { answers, breeds, talk } = loadGenrank(kinds)
  const keyOf = new Map(kinds.map(kind => [kind, breedOf(kind, breeds)]))

  const model = readJson<ModelFile>('public/data/model.json')
  const profiles = readJson<Profiles>('.cache/profiles.json')
  const vec = model && profiles?.model === profileName(model) ? profiles.vec : {}
  const file = buildDogs(shelter, kind => keyOf.get(kind) ?? null,
    id => vec[id] ? likeFromVector(decodeVec(vec[id]), model!) : [])

  const talkOf = Object.fromEntries(talk)
  const sample = pickSample(file.dogs, talkOf, new Date(Date.now() + 9 * 3600e3).getUTCFullYear(),   // 올해(KST)
    (a, b) => vec[a.id] && vec[b.id] ? cosine(decodeVec(vec[a.id]), decodeVec(vec[b.id])) : 0)
  file.dogs = sampleFirst(file.dogs, sample)
  const questions = new Map(answers.map(a => [a.q, { q: a.q, text: a.qText, url: a.qUrl }]))
  const count = (test: (d: Dog) => boolean) => file.dogs.filter(test).length
  const site: SiteData = {
    breeds, talk: talkOf, questions: [...questions.values()], fact: pickFact(answers, breeds, file.dogs.map(d => d.breed)),
    sample,
    stats: {
      notice: count(d => d.state === 'notice'), protect: count(d => d.state === 'protect'), mix: count(d => d.breed === 'mix'),
      fetchedAt: file.fetchedAt, fixture: shelter.fixture, likeMin: LIKE_MIN,
    },
    aiNote: AI_NOTE,
  }
  mkdirSync('public/data', { recursive: true })
  mkdirSync('src/data', { recursive: true })
  writeFileSync('public/data/dogs.json', JSON.stringify(file))
  writeFileSync('src/data/site.json', JSON.stringify(site))
  console.log(`${shelter.fixture ? '견본 자료: ' : ''}개 ${file.dogs.length}마리(사진 점수 ${count(d => d.like.length > 0)}), 보호소 ${Object.keys(file.shelters).length}곳, 품종 ${breeds.length}개`
    + `, 견본 ${site.sample ? `${site.sample.dog.kind} ${site.sample.score}` : '없음'}`)
}
