// 보호소 사진마다 그림 벡터를 만들어 .cache/profiles.json에 쌓고, 후보 품종 이름의 글 벡터를 public/data/model.json에 둔다.
// 실행: npm run profile. 사진은 메모리에서만 다루고 파일로 남기지 않는다. 이미 벡터가 있는 개는 다시 받지 않는다.
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { AutoProcessor, AutoTokenizer, env, RawImage, SiglipTextModel, SiglipVisionModel } from '@huggingface/transformers'
import { breedOf } from '../src/lib/names.ts'
import { toDog } from '../src/lib/shelter.ts'
import { encodeVec, loadGenrank, loadShelter, readJson, type Profiles } from './build-data.ts'

// 브라우저(src/client/recognize.ts)도 같은 모델·같은 dtype의 그림 쪽을 써야 점수의 모양을 견줄 수 있다.
const MODEL = 'Xenova/siglip-base-patch16-224', DTYPE = 'q4f16', SCALE = 100
/** 개인지 가르는 물음. 첫 줄이 개다. 이 글 벡터는 model.json의 gate에 싣는다. */
const GATE = ['a photo of a dog', 'a photo of a cat', 'a photo of a person', 'a photo of an animal that is not a dog',
  'a photo of food or drink', 'a photo of an object', 'a photo of a landscape']
env.cacheDir = '.cache/hf'

const started = Date.now()
const shelter = loadShelter()
const dogs = [...shelter.notice, ...shelter.protect].map(raw => toDog(raw, 'notice', null, []))
const kinds = [...new Set(dogs.map(d => d.kind))]
const { breeds, talk } = loadGenrank(kinds)

// 후보 품종: 영어 이름이 있고, 공고에 실제로 나왔거나 GenRank가 3편 이상 권한 품종. 믹스견은 후보가 아니다.
const present = new Set(kinds.map(kind => breedOf(kind, breeds)))
const candidates = breeds.filter(b => b.en && b.key !== 'mix'
  && (present.has(b.key) || (talk.get(b.key)?.recAnswers ?? 0) >= 3))

const tokenizer = await AutoTokenizer.from_pretrained(MODEL)
const text = await SiglipTextModel.from_pretrained(MODEL, { dtype: DTYPE })
// 이름은 소문자로 준다(SigLIP은 소문자 글로 배웠다. 위키데이터의 `Shiba Inu`를 그대로 주면 시바견 17마리 중 0마리를 맞힌다).
// 문장은 "… dog."로 끝낸다. 위키데이터 이름은 poodle·boxer·pointer처럼 개라는 말이 없다.
// 2026-12-23 품종이 적힌 개 400마리에서 기록된 품종이 셋 안에 든 비율: 이 문장 89%, "…, a type of dog." 75%.
const prompts = [...candidates.map(b => `a photo of a ${b.en!.toLowerCase()} dog.`), ...GATE]
const { pooler_output: words } = await text(tokenizer(prompts, { padding: 'max_length', max_length: 64, truncation: true }))
await text.dispose()
const width: number = words.dims[1]
const vectors = prompts.map((_, i) => {
  const v = Array.from(words.data.slice(i * width, (i + 1) * width) as ArrayLike<number>)
  const length = Math.hypot(...v)
  return v.map(x => Math.round(x / length * 1e5) / 1e5)
})
mkdirSync('public/data', { recursive: true })
writeFileSync('public/data/model.json', JSON.stringify({
  model: MODEL, dtype: DTYPE, scale: SCALE, breeds: candidates.map(b => b.key),
  vectors: vectors.slice(0, candidates.length), gate: vectors.slice(candidates.length),
}))

const name = `${MODEL} ${DTYPE}`
const saved = readJson<Profiles>('.cache/profiles.json')
const cache: Profiles = saved?.model === name ? saved : { model: name, vec: {} }
function save() {
  mkdirSync('.cache', { recursive: true })
  writeFileSync('.cache/profiles.json.tmp', JSON.stringify(cache))
  renameSync('.cache/profiles.json.tmp', '.cache/profiles.json')
}
// 목록에서 내려간 개의 벡터는 버린다. 고정 자료로 도는 날(받은 자료가 없는 날)에는 쌓아 둔 것을 지우지 않는다.
const listed = new Set(dogs.map(d => d.id))
if (!shelter.fixture) for (const id of Object.keys(cache.vec)) if (!listed.has(id)) delete cache.vec[id]

const had = dogs.filter(d => cache.vec[d.id]).length
const todo = dogs.filter(d => d.photo && !cache.vec[d.id])
const processor = await AutoProcessor.from_pretrained(MODEL)
const vision = await SiglipVisionModel.from_pretrained(MODEL, { dtype: DTYPE })
let made = 0, failed = 0
for (const dog of todo) {
  try {
    const response = await fetch(dog.photo!, { signal: AbortSignal.timeout(20_000) })
    if (!response.ok) throw new Error()
    const blob = await response.blob()
    if (blob.size > 20e6) throw new Error()
    const { pooler_output } = await vision(await processor(await RawImage.fromBlob(blob)))
    cache.vec[dog.id] = encodeVec(pooler_output.data as ArrayLike<number>)
    if (++made % 200 === 0) save()
  } catch {
    failed++   // 한 장 실패(404, 그림이 아님, 시간 초과)는 건너뛴다. 내일 다시 받아 본다.
  }
}
save()
console.log(`사진 점수: 후보 품종 ${candidates.length}개, 개 ${dogs.length}마리 중 앞서 만든 것 ${had}`
  + `, 새로 만든 것 ${made}, 실패 ${failed}, ${Math.round((Date.now() - started) / 1000)}초`)
if (todo.length > 20 && failed > todo.length / 2) process.exitCode = 1   // 절반 넘게 실패하면 사진 서버나 모델 쪽 문제다
