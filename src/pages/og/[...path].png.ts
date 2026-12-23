// 쪽마다 공유 그림 한 장(og/home.png, og/about.png, og/breed/<key>.png). 주소는 seo.ts의 pageMeta가 주는 og 경로와 같아야 한다.
import type { APIRoute } from 'astro'
import data from '../../data/site.json'
import type { SiteData } from '../../lib/types.ts'
import { countLine, pageBreeds, saidCaveats } from '../../lib/render.ts'
import { answersOf, NAME, SUB } from '../../lib/seo.ts'
import { ogPng, type OgInput } from '../../og/og.ts'

export function getStaticPaths() {
  const site = data as unknown as SiteData
  const s = site.stats
  const page = (path: string, og: OgInput) => ({ params: { path }, props: { og } })
  return [
    page('home', { over: SUB, title: NAME, lines: [`AI 답 ${answersOf(site)}편 · 오늘 보호소의 개 ${s.notice + s.protect}마리`, `그 가운데 믹스견 ${s.mix}마리`] }),
    page('about', { over: NAME, title: '자료와 재는 법', lines: ['GenRank의 AI 답은 매주, 보호소 공고는 매일 받습니다'] }),
    ...pageBreeds(site).map(b => {
      const talk = site.talk[b.key]
      const buts = saidCaveats(talk).slice(0, 3).map(c => `${c.topic} ${c.said}편`).join(' · ')
      return page(`breed/${b.key}`, { over: NAME, title: b.ko, lines: [countLine(talk), ...(buts ? [`다만: ${buts}`] : [])] })
    }),
  ]
}

export const GET: APIRoute = async ({ props }) =>
  new Response(new Uint8Array(await ogPng(props.og as OgInput)), { headers: { 'Content-Type': 'image/png' } })
