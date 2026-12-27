// 닮음: 브라우저와 빌드가 함께 쓴다. 의존성 없음.
import type { Dog, ModelFile } from './types.ts'

type Like = [string, number][]

/**
 * 이 값 이상만 "닮은 개"라고 부른다. 0.8 이상이면 한 개가 두 품종에 동시에 닮았다고 나올 수 없다.
 * 2026-12-28 후보 143개, 후보 품종으로 기록된 개 381마리: 닮았다고 한 쌍이 같은 품종인 비율 0.8에서 58%, 0.85에서 61%, 0.9에서 65%(같은 자료에서 후보가 17개였을 때는 0.85에서 59%).
 * 같은 사진을 다른 길(줄이는 방법, JPEG 다시 누르기)로 읽었을 때 자기 자신이 넘는 것은 0.85에서 60장 중 58~60장(후보 17개), 40장 중 36장(후보 143개).
 */
export const LIKE_MIN = 0.85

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

/**
 * 그림 벡터 → 품종 이름들과의 코사인 → 공고에 흔한 품종의 가산점(prior) → softmax(scale) → 상위 8. 보호소 사진과 내 사진이 같은 셈을 쓴다.
 * 가산점을 닮음에도 쓰는 까닭: 빼면 드문 이름으로 점수가 흩어져서, 흔한 검은 푸들 사진에 닮은 개가 74마리에서 1마리로 줄고
 * 같은 사진을 다른 길로 읽었을 때 0.85를 넘는 것도 40장 중 36장에서 31장이 된다(2026-12-28).
 * 8개인 까닭: 같은 사진을 다른 길로 읽으면(브라우저와 빌드) 아래쪽 순위가 바뀌는데, 5개에서 자르면 그 차이가 닮음에 더 크게 든다.
 */
export function likeFromVector(vec: ArrayLike<number>, model: Pick<ModelFile, 'scale' | 'breeds' | 'vectors' | 'prior'>): Like {
  let norm = 0
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i]
  norm = Math.sqrt(norm)
  if (!norm) return []
  const score = model.breeds.map((_, b) => {
    const t = model.vectors[b]
    let s = 0
    for (let i = 0; i < t.length; i++) s += t[i] * vec[i]
    return s / norm * model.scale + (model.prior?.[b] ?? 0)
  })
  const max = Math.max(...score)
  const e = score.map(c => Math.exp(c - max))
  const sum = e.reduce((x, y) => x + y, 0)
  return model.breeds.map((key, i): [string, number] => [key, Math.round(e[i] / sum * 1e4) / 1e4])
    .sort((x, y) => y[1] - x[1]).slice(0, 8).filter(([, p]) => p > 0)
}
