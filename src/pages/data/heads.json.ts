// data/heads.json: 품종마다 미리 그린 머리. 브라우저가 품종을 고른 뒤에 받는다.
import type { APIRoute } from 'astro'
import data from '../../data/site.json'
import type { SiteData } from '../../lib/types.ts'
import { buildHeads } from '../../lib/render.ts'

export const GET: APIRoute = () =>
  new Response(JSON.stringify(buildHeads(data as unknown as SiteData, import.meta.env.BASE_URL)), { headers: { 'Content-Type': 'application/json' } })
