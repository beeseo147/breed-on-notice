// 사진 읽기. [강아지 사진 고르기]를 누른 뒤에만 불러온다(@huggingface/transformers와 모델 파일을 그때 받는다).
// 사진은 폰 안에서만 다룬다: 그림 벡터 → model.json의 글 벡터와 코사인 → softmax → 위에서 몇 개(likeFromVector, 보호소 사진과 같은 셈).
import { likeFromVector } from '../lib/likeness.ts'
import type { ModelFile } from '../lib/types.ts'

/** percent를 주면 받는 중의 진행 막대를 함께 보인다 */
type Say = (text: string, percent?: number) => void
type Embed = (image: ImageBitmap) => Promise<ArrayLike<number>>
export type Device = 'webgpu' | 'wasm'

/** WebGPU로 올리다 실패한 기기라는 표시(기기 저장소). 있으면 처음부터 WASM으로 올린다 */
const NO_GPU_KEY = 'gonggo:no-webgpu'

/**
 * 어느 방식으로 올릴까. 어댑터가 실제로 있을 때만 webgpu.
 * navigator.gpu는 있는데 어댑터가 null인 기기(GPU가 막힌 안드로이드)에서 webgpu로 한 번 올려 보면,
 * 실행기의 초기화 실패가 남아서 같은 쪽 안에서는 WASM으로도 올리지 못한다. 그래서 올리기 전에 묻는다.
 */
export async function pickDevice(gpu: { requestAdapter(): Promise<unknown> } | undefined, failedBefore: boolean): Promise<Device> {
  if (failedBefore || !gpu) return 'wasm'
  try { return (await gpu.requestAdapter()) ? 'webgpu' : 'wasm' } catch { return 'wasm' }
}

/** WebGPU로 올리지 못했다. 쪽을 다시 열면 WASM으로 읽는다(부르는 쪽이 [다시 시도]를 낸다) */
export class RetryOtherWay extends Error { override name = 'RetryOtherWay' }

/** 고른 방식으로 한 번만 올린다. webgpu가 실패하면 그 사실을 적어 두고(markFailed가 적었으면 true) 다시 열도록 넘긴다 */
export async function openModel<T>(device: Device, open: (device: Device) => Promise<T>, markFailed: () => boolean): Promise<T> {
  try { return await open(device) } catch (e) {
    if (device === 'webgpu' && markFailed()) throw new RetryOtherWay()
    throw e
  }
}

/** 받는 동안의 상태 글. 화면 읽기 프로그램이 매번 읽으므로 10% 단위로만 바뀐다 */
export const loadingText = (percent: number, total: number) =>
  `사진 읽는 모델을 받는 중입니다: ${Math.floor(percent / 10) * 10}% (처음 한 번, ${Math.round(total / 1e6)}MB). 그동안 아래에서 품종을 골라 볼 수 있습니다.`

/**
 * "개 사진" 물음의 점수가 이보다 낮으면 품종을 내지 않는다.
 * 잰 값(2026-12-23, 배율 100): 개가 아닌 사진 3장은 0.005 이하, 보호소의 개 사진 3,392장은 1%째가 0.26이고 0.1 미만이 7장(0.2%)이다.
 */
const DOG_MIN = 0.1
/** DOG_MIN을 잰 softmax 배율. 품종 점수의 배율(model.json의 scale)이 바뀌어도 개를 가르는 선은 그대로 둔다 */
const GATE_SCALE = 100
/** 모델이 보는 크기. 사진은 읽을 때부터 이 크기로 줄여 받는다(폰의 메모리를 아낀다) */
const SIDE = 224

let ready: Promise<{ embed: Embed; device: Device }> | undefined

/** 이 기기에 모델 파일이 이미 있는가(브라우저 저장소). 있으면 "받는 중"이라고 하지 않는다 */
async function stored(id: string): Promise<boolean> {
  try {
    for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) if (req.url.includes(id) && req.url.endsWith('.onnx')) return true
  } catch { /* 저장소를 볼 수 없으면 없는 것으로 친다 */ }
  return false
}

async function load(model: ModelFile, say: Say): Promise<{ embed: Embed; device: Device }> {
  const failedBefore = (() => { try { return localStorage.getItem(NO_GPU_KEY) !== null } catch { return false } })()
  const [T, device, had] = await Promise.all([import('@huggingface/transformers'), pickDevice((navigator as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu, failedBefore), stored(model.model)])
  T.env.allowLocalModels = false
  const processor = await T.AutoProcessor.from_pretrained(model.model)
  const progress_callback = (p: { status: string; file?: string; progress?: number; total?: number }) => {
    if (!had && p.status === 'progress' && p.file?.endsWith('.onnx') && p.total) say(loadingText(p.progress ?? 0, p.total), p.progress ?? 0)
  }
  // WebGPU 어댑터가 있으면 쓰고, 없으면 WASM 스레드 하나로 돈다. 잰 값: 데스크톱 크롬 한 장 0.04초 / 1초(보호소 사진 20장의 점수는 둘이 같았다), 안드로이드 크롬 145의 WASM 한 장 1.2~1.5초
  const vision = await openModel(device, dev => T.SiglipVisionModel.from_pretrained(model.model, { dtype: model.dtype as 'q4f16', device: dev, progress_callback }),
    () => { try { localStorage.setItem(NO_GPU_KEY, '1'); return true } catch { return false } })
  return {
    device,
    embed: async image => {
      const canvas = new OffscreenCanvas(SIDE, SIDE)
      canvas.getContext('2d')!.drawImage(image, 0, 0, SIDE, SIDE)
      const { pooler_output } = await vision(await processor(T.RawImage.fromCanvas(canvas)))
      return pooler_output.data as ArrayLike<number>
    },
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

/** 닮은 품종 점수(likeFromVector가 남기는 만큼). 개가 아닌 사진이면 null. 모델을 받지 못했거나 돌리지 못하면 던진다(부르는 쪽이 품종 고르기로 안내한다. RetryOtherWay면 [다시 시도]도 낸다) */
export async function recognize(image: ImageBitmap, model: ModelFile, say: Say): Promise<[string, number][] | null> {
  ready ??= load(model, say)
  let loaded: Awaited<typeof ready>
  // 다시 누르면 다시 받는다. WebGPU로 실패한 쪽에서는 되살릴 수 없으므로 같은 실패를 그대로 돌려준다
  try { loaded = await ready } catch (e) { if (!(e instanceof RetryOtherWay)) ready = undefined; throw e }
  say(loaded.device === 'wasm' ? '사진을 보는 중입니다. 이 기기에서는 사진 한 장을 읽는 데 1~2초가 걸립니다.' : '사진을 보는 중입니다.')
  const vec = await loaded.embed(image)
  if (dogScore(vec, model.gate, GATE_SCALE) < DOG_MIN) return null
  const like = likeFromVector(vec, model)
  if (!like.length) throw new Error('후보 품종이 없습니다')
  return like
}
