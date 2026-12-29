// 빌드한 사이트가 실제로 쓰는 글자만 담은 글꼴 두 벌을 만든다: 돋움(dist/fonts/pretendard-core.woff2)과, AI가 한 말에 쓰는 바탕(gowun-batang-core.woff2).
// 글자는 dist의 HTML, 스크립트, 자료(JSON)에서 모은다. 여기 없는 글자(찾기 칸에 치는 글자 따위)는 CSS의 다음 글꼴(조각으로 나뉜 원래 글꼴)이 받는다.
// 실패해도 빌드를 멈추지 않는다: 파일이 없으면 브라우저가 다음 글꼴을 쓴다.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const SANS = 'node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2'
const SERIF = 'node_modules/@fontsource/gowun-batang/files/gowun-batang-korean-400-normal.woff2'
const dist = process.argv[2] ?? 'dist'

/** 글자를 모을 파일: HTML, 자료, 화면의 스크립트(사진 읽는 실행기 묶음은 화면 글이 아니다) */
export function textFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter(f => /\.(html|json)$/.test(f) || (/\.js$/.test(f) && !/transformers/.test(f)))
    .map(f => join(dir, f))
}

/** 쓰인 글자(중복 없이). 기본 라틴 글자는 늘 넣는다 */
export function usedChars(texts: Iterable<string>): string {
  const set = new Set<string>()
  for (let c = 0x20; c < 0x7f; c++) set.add(String.fromCharCode(c))
  for (const t of texts) for (const ch of t) set.add(ch)
  return [...set].sort().join('')
}

/** AI가 한 말(바탕체로 놓는 글): <q>와 .said-text의 안 */
export const saidText = (text: string): string[] => [...text.matchAll(/<q>(.*?)<\/q>|said-text[^>]*>(.*?)<\/p>/gs)].map(m => m[1] ?? m[2])

if (import.meta.main) {
  try {
    // 형 선언이 없는 꾸러미라 여기서 꼴을 적는다
    const { default: subsetFont } = await import('subset-font' as string) as { default: (font: Buffer, text: string, o: { targetFormat: 'woff2' }) => Promise<Buffer> }
    const texts = textFiles(dist).map(f => readFileSync(f, 'utf8'))
    mkdirSync(join(dist, 'fonts'), { recursive: true })
    for (const [file, source, chars] of [['pretendard-core.woff2', SANS, usedChars(texts)], ['gowun-batang-core.woff2', SERIF, usedChars(texts.flatMap(saidText))]]) {
      const font = await subsetFont(readFileSync(source), chars, { targetFormat: 'woff2' })
      writeFileSync(join(dist, 'fonts', file), font)
      console.log(`글꼴 ${file}: 글자 ${[...chars].length}개, ${Math.round(font.length / 1024)}KB`)
    }
  } catch (e) {
    console.warn(`글꼴을 줄이지 못했습니다(조각 글꼴을 그대로 씁니다): ${(e as Error).message}`)
  }
}
