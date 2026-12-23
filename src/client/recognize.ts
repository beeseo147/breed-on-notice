// 사진 읽기. [강아지 사진 고르기]를 누른 뒤에만 불러온다(@huggingface/transformers와 모델 파일을 그때 받는다).
// 사진은 폰 안에서만 다룬다: 그림 벡터 → model.json의 글 벡터와 코사인 → softmax → 위에서 몇 개(likeFromVector, 보호소 사진과 같은 셈).
import { likeFromVector } from '../lib/likeness.ts'
import type { ModelFile } from '../lib/types.ts'

type Say = (text: string) => void
type Embed = (image: ImageBitmap) => Promise<ArrayLike<number>>

/**
 * "개 사진" 물음의 점수가 이보다 낮으면 품종을 내지 않는다.
 * 잰 값(2026-12-23, 배율 100): 개가 아닌 사진 3장은 0.005 이하, 보호소의 개 사진 3,392장은 1%째가 0.26이고 0.1 미만이 7장(0.2%)이다.
 */
const DOG_MIN = 0.1
/** DOG_MIN을 잰 softmax 배율. 품종 점수의 배율(model.json의 scale)이 바뀌어도 개를 가르는 선은 그대로 둔다 */
const GATE_SCALE = 100
/** 모델이 보는 크기. 사진은 읽을 때부터 이 크기로 줄여 받는다(폰의 메모리를 아낀다) */
const SIDE = 224

let ready: Promise<Embed> | undefined

async function load(model: ModelFile, say: Say): Promise<Embed> {
  const T = await import('@huggingface/transformers')
  T.env.allowLocalModels = false
  const processor = await T.AutoProcessor.from_pretrained(model.model)
  const progress_callback = (p: { status: string; file?: string; progress?: number; total?: number }) => {
    if (p.status === 'progress' && p.file?.endsWith('.onnx') && p.total) say(`사진 읽는 모델을 받는 중입니다: ${Math.round(p.progress ?? 0)}% (처음 한 번, ${Math.round(p.total / 1e6)}MB). 그동안 아래에서 품종을 골라 볼 수 있습니다.`)
  }
  const options = { dtype: model.dtype as 'q4f16', progress_callback }
  // WebGPU가 되면 쓰고, 안 되면 WASM 스레드 하나로 돈다. 데스크톱 크롬에서 잰 값: 한 장 0.04초 / 1초, 보호소 사진 20장의 점수는 둘이 같았다(빌드 값과의 닮음 0.92 / 0.93)
  const vision = await ('gpu' in navigator
    ? T.SiglipVisionModel.from_pretrained(model.model, { ...options, device: 'webgpu' }).catch(() => T.SiglipVisionModel.from_pretrained(model.model, options))
    : T.SiglipVisionModel.from_pretrained(model.model, options))
  return async image => {
    const canvas = new OffscreenCanvas(SIDE, SIDE)
    canvas.getContext('2d')!.drawImage(image, 0, 0, SIDE, SIDE)
    const { pooler_output } = await vision(await processor(T.RawImage.fromCanvas(canvas)))
    return pooler_output.data as ArrayLike<number>
  }
}

/** "개 사진" 물음(gate의 첫 줄)의 점수(0~1). 물음이 비었으면 가르지 않는다(1) */
export function dogScore(vec: ArrayLike<number>, gate: number[][], scale: number): number {
  if (!gate.length) return 1
  let norm = 0
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i]
  const cos = gate.map(g => g.reduce((s, x, i) => s + x * vec[i], 0) / Math.sqrt(norm))
  const max = Math.max(...cos)
  const e = cos.map(c => Math.exp((c - max) * scale))
  return e[0] / e.reduce((a, b) => a + b, 0)
}

/** 닮은 품종 점수(likeFromVector가 남기는 만큼). 개가 아닌 사진이면 null. 모델을 받지 못했거나 돌리지 못하면 던진다(부르는 쪽이 품종 고르기로 안내한다) */
export async function recognize(image: ImageBitmap, model: ModelFile, say: Say): Promise<[string, number][] | null> {
  ready ??= load(model, say)
  let embed: Embed
  try { embed = await ready } catch (e) { ready = undefined; throw e }   // 다시 누르면 다시 받는다
  say('사진을 보는 중입니다.')
  const vec = await embed(image)
  if (dogScore(vec, model.gate, GATE_SCALE) < DOG_MIN) return null
  const like = likeFromVector(vec, model)
  if (!like.length) throw new Error('후보 품종이 없습니다')
  return like
}
