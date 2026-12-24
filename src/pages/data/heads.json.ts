// data/heads.json: 품종마다 미리 그린 머리. 브라우저가 품종을 고른 뒤에 받는다.
import { existsSync, readFileSync } from 'node:fs'
import type { APIRoute } from 'astro'
import data from '../../data/site.json'
import type { DogsFile, ModelFile } from '../../lib/types.ts'
import { buildHeads, recordedOf, siteOf } from '../../lib/render.ts'

// 사진 점수의 후보 품종(사진 점수를 만들지 않은 빌드에는 model.json이 없다)
const candidates = existsSync('public/data/model.json') ? new Set((JSON.parse(readFileSync('public/data/model.json', 'utf8')) as ModelFile).breeds) : undefined

const recorded = recordedOf((JSON.parse(readFileSync('public/data/dogs.json', 'utf8')) as DogsFile).dogs)

export const GET: APIRoute = () =>
  new Response(JSON.stringify(buildHeads(siteOf(data), import.meta.env.BASE_URL, candidates, recorded)), { headers: { 'Content-Type': 'application/json' } })
