// 사진 읽기를 어느 방식으로 올릴지 고르는 규칙과, 받는 동안의 상태 글.
import assert from 'node:assert/strict'
import test from 'node:test'
import { loadingText, openModel, pickDevice, RetryOtherWay } from '../src/client/recognize.ts'

const gpu = (adapter: unknown) => { const g = { asked: 0, requestAdapter: async () => { g.asked++; return adapter } }; return g }

test('어댑터가 없는 기기: webgpu를 시도하지 않고 wasm으로 한 번만 올린다', async () => {
  const device = await pickDevice(gpu(null), false)
  assert.equal(device, 'wasm')
  const tried: string[] = []
  assert.equal(await openModel(device, async d => { tried.push(d); return 'model' }, () => true), 'model')
  assert.deepEqual(tried, ['wasm'])
})

test('어댑터가 있으면 webgpu, navigator.gpu가 없거나 어댑터 확인이 던지면 wasm', async () => {
  assert.equal(await pickDevice(gpu({}), false), 'webgpu')
  assert.equal(await pickDevice(undefined, false), 'wasm')
  assert.equal(await pickDevice({ requestAdapter: async () => { throw new Error('막힘') } }, false), 'wasm')
})

test('저장된 실패 표시가 있으면 어댑터를 묻지 않고 wasm', async () => {
  const g = gpu({})
  assert.equal(await pickDevice(g, true), 'wasm')
  assert.equal(g.asked, 0)
})

test('webgpu로 올리다 실패하면 같은 쪽에서 wasm으로 다시 올리지 않는다: 실패를 적어 두고 "다시 시도"로 넘긴다', async () => {
  const tried: string[] = []
  let marked = 0
  const open = async (d: string) => { tried.push(d); throw new Error('Failed to get GPU adapter') }
  await assert.rejects(openModel('webgpu', open, () => { marked++; return true }), RetryOtherWay)
  assert.deepEqual([tried, marked], [['webgpu'], 1])
  // 실패를 적어 둘 수 없는 기기(저장소가 막힘)에서는 다시 열어도 같으므로 "다시 시도"를 권하지 않는다
  await assert.rejects(openModel('webgpu', open, () => false), /GPU adapter/)
  // wasm의 실패는 표시하지 않는다
  await assert.rejects(openModel('wasm', open, () => { marked++; return true }), /GPU adapter/)
  assert.equal(marked, 1)
})

test('모델 받는 동안의 상태 글은 10% 단위로만 바뀐다', () => {
  const texts = new Set(Array.from({ length: 161 }, (_, i) => loadingText(i * 100 / 160, 55.4e6)))
  assert.equal(texts.size, 11)
  assert.match(loadingText(37.2, 55.4e6), /30% \(처음 한 번, 55MB\)/)
})
