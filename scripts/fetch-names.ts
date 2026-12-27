import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { field, record, rows } from '../src/lib/trim.ts'
import type { WikiBreed } from '../src/lib/names.ts'

// 개 품종, 개의 변종, 교배종과 각각의 바로 아래 분류를 한 번에 받는다.
const query = `SELECT ?b ?ko ?en ?links (GROUP_CONCAT(DISTINCT ?alt; separator="|") AS ?alts) WHERE {
  VALUES ?class { wd:Q39367 wd:Q15852455 wd:Q38547 }
  { ?b wdt:P31 ?class } UNION { ?kind wdt:P279 ?class . ?b wdt:P31 ?kind }
  ?b rdfs:label ?ko FILTER(LANG(?ko)="ko")
  ?b wikibase:sitelinks ?links .
  OPTIONAL { ?b rdfs:label ?en FILTER(LANG(?en)="en") }
  OPTIONAL { ?b skos:altLabel ?alt FILTER(LANG(?alt)="ko") }
} GROUP BY ?b ?ko ?en ?links`

async function fetchNames(): Promise<WikiBreed[]> {
  const response = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(query), {
    headers: {
      'User-Agent': 'breed-on-notice/1.0 (https://github.com/beeseo147/breed-on-notice)',
      Accept: 'application/sparql-results+json',
    },
    signal: AbortSignal.timeout(25000),
  })
  if (!response.ok) throw new Error()
  const results = record(record(await response.json()).results)
  const names = rows(results.bindings).map(row => {
    const id = field(record(row.b), 'value').split('/').pop()
    const ko = field(record(row.ko), 'value').trim()
    const en = row.en ? field(record(row.en), 'value').trim() || null : null
    const alts = field(record(row.alts), 'value').split('|').filter(Boolean).sort()
    const links = Number(field(record(row.links), 'value'))
    if (!Number.isInteger(links) || !id || !/^Q\d+$/.test(id) || !ko) throw new Error()
    return { id, ko, en, alts, links }
  })
  if (!names.length || new Set(names.map(n => n.id)).size !== names.length) throw new Error()
  return names.sort((a, b) => a.id.localeCompare(b.id))
}

try {
  const names = await fetchNames()
  mkdirSync('data/genrank', { recursive: true })
  const temp = 'data/genrank/names.json.tmp'
  const json = JSON.stringify(names, null, 2)
  if (/01[016789][- .]?\d{3,4}[- .]?\d{4}/.test(json)) throw new Error()
  writeFileSync(temp, json + '\n')
  renameSync(temp, 'data/names.json')
  console.log(`위키데이터 한국어 이름 ${names.length}개`)
} catch {
  console.error('위키데이터 이름을 갱신하지 못했습니다. 기존 자료는 그대로 둡니다.')
  process.exitCode = 1
}
