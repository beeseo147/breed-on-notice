// 보호소 공고(공고 중·보호 중인 개)와 보호센터 정보를 받아 .cache/shelter/에 둔다. 실행: npm run shelter
// 실패하거나 0건이면 앞서 받은 파일을 그대로 두고 종료 코드만 1로 한다. 키와 주소는 찍지 않는다.
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { fetchDogs, fetchShelters, ShelterError } from '../src/lib/shelter.ts'

const DIR = '.cache/shelter/'
const key = process.env.DATA_GO_KR_KEY
if (!key) {
  console.error('DATA_GO_KR_KEY가 없습니다. 앞서 받은 자료를 그대로 둡니다.')
  process.exit(1)
}
const o = { key, fetch, sleep: (ms: number) => new Promise<void>(r => setTimeout(r, ms)) }
mkdirSync(DIR, { recursive: true })
let failed = false

/** 다 받은 뒤에만 파일을 바꾼다(쓰다가 끊겨도 앞 파일이 남는다). */
async function save(name: string, get: () => Promise<Record<string, unknown[]>>) {
  try {
    const data = await get()
    writeFileSync(DIR + name + '.tmp', JSON.stringify({ fetchedAt: new Date().toISOString(), ...data }))
    renameSync(DIR + name + '.tmp', DIR + name)
    console.log(name, Object.entries(data).map(([k, v]) => `${k} ${v.length}건`).join(', '))
  } catch (e) {
    failed = true
    console.error(e instanceof ShelterError ? e.message : `${name}: 알 수 없는 오류`)
  }
}

await save('dogs.json', async () => ({ notice: await fetchDogs(o, 'notice'), protect: await fetchDogs(o, 'protect') }))
await save('shelters.json', async () => ({ shelters: await fetchShelters(o) }))
process.exit(failed ? 1 : 0)
