// 쪽마다 공유 그림 한 장(og/home.png, og/about.png, og/breed/<key>.png, og/question/<slug>.png). 주소는 seo.ts의 pageMeta가 주는 og 경로와 같아야 한다.
import { readFileSync } from 'node:fs'
import type { APIRoute } from 'astro'
import data from '../../data/site.json'
import type { DogsFile } from '../../lib/types.ts'
import { absentLine, countLine, md, num, pageBreeds, questionLine, recordedOf, saidCaveats, siteOf, today } from '../../lib/render.ts'
import { answersOf, NAME, SUB } from '../../lib/seo.ts'
import { ogPng, type OgInput } from '../../og/og.ts'

export function getStaticPaths() {
  const site = siteOf(data)
  const s = site.stats
  const dogs = (JSON.parse(readFileSync('public/data/dogs.json', 'utf8')) as DogsFile).dogs
  // 공유한 그림은 뒤에도 남으므로 "오늘"이 아니라 보호소 자료를 받은 날짜를 적는다
  const day = md(today(Date.parse(s.fetchedAt)))
  const page = (path: string, og: OgInput) => ({ params: { path }, props: { og } })
  return [
    page('home', { over: SUB.replace('오늘', day), title: NAME, lines: [`AI 답 ${num(answersOf(site))}편 · ${day} 보호소의 강아지 ${num(s.notice + s.protect)}마리`, `그 가운데 믹스견 ${num(s.mix)}마리`] }),
    page('about', { over: NAME, title: '자료와 재는 법', lines: ['GenRank의 AI 답은 매주, 보호소 공고는 매일 받습니다'] }),
    ...site.questions.map(q => page(`question/${q.q}`, { over: NAME, title: q.text, lines: questionLine(site, q.q).split(': ') })),
    ...pageBreeds(site, recordedOf(dogs)).map(b => {
      const talk = site.talk[b.key]
      const buts = saidCaveats(talk).slice(0, 3).map(c => `${c.topic} ${num(c.said)}편`).join(' · ')
      const recorded = `${day} 보호소에 기록된 강아지 ${num(dogs.filter(d => d.breed === b.key).length)}마리`
      return page(`breed/${b.key}`, { over: NAME, title: b.ko, lines: talk.recAnswers ? [countLine(talk), ...(buts ? [`다만: ${buts}`] : [])] : [absentLine(talk.answers), recorded] })
    }),
  ]
}

export const GET: APIRoute = async ({ props }) =>
  new Response(new Uint8Array(await ogPng(props.og as OgInput)), { headers: { 'Content-Type': 'image/png' } })
