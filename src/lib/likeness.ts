// 닮음: 브라우저와 빌드가 함께 쓴다. 의존성 없음.
import type { Dog, ModelFile } from './types.ts'

type Like = [string, number][]

/** 이 값 이상만 "닮은 개"라고 부른다. 정한 근거는 README의 잰 값. */
export const LIKE_MIN = 0.8

/** 두 `like` 묶음(없는 품종은 0)의 코사인. 한쪽이 비었으면 0. */
export function likeness(a: Like, b: Like): number {
  const mine = new Map(a)
  let dot = 0, na = 0, nb = 0
  for (const [, v] of a) na += v * v
  for (const [k, v] of b) { nb += v * v; dot += v * (mine.get(k) ?? 0) }
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

/** 닮은 순. 같은 점수면 공고 종료일이 이른 순. 거르지 않는다(부르는 쪽이 LIKE_MIN으로 거른다). */
export function rankDogs(mine: Like, dogs: Dog[]): { dog: Dog; score: number }[] {
  return dogs.map(dog => ({ dog, score: likeness(mine, dog.like) }))
    .sort((x, y) => y.score - x.score || x.dog.end.localeCompare(y.dog.end))
}

/** 그림 벡터 → 품종 이름들과의 코사인 → softmax(scale) → 상위 5. 보호소 사진과 내 사진이 같은 셈을 쓴다. */
export function likeFromVector(vec: ArrayLike<number>, model: Pick<ModelFile, 'scale' | 'breeds' | 'vectors'>): Like {
  let norm = 0
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i]
  norm = Math.sqrt(norm)
  if (!norm) return []
  const cos = model.breeds.map((_, b) => {
    const t = model.vectors[b]
    let s = 0
    for (let i = 0; i < t.length; i++) s += t[i] * vec[i]
    return s / norm
  })
  const max = Math.max(...cos)
  const e = cos.map(c => Math.exp((c - max) * model.scale))
  const sum = e.reduce((x, y) => x + y, 0)
  return model.breeds.map((key, i): [string, number] => [key, Math.round(e[i] / sum * 1e4) / 1e4])
    .sort((x, y) => y[1] - x[1]).slice(0, 5).filter(([, p]) => p > 0)
}
