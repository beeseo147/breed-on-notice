// 공유 그림(1200×630): 게시판에 붙은 공고 쪽지 한 장. 글꼴 파일을 읽느라 Node API를 쓰므로 src/lib 밖에 둔다.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import satori from 'satori'
import { Resvg } from '@resvg/resvg-js'

const PAPER = '#f2eee3'
const INK = '#1d1c1a'
const STAMP = '#a82a1e'

const require = createRequire(import.meta.url)
const font = (name: string, weight: 400 | 700, file: string) =>
  ({ name, weight, style: 'normal' as const, data: readFileSync(require.resolve(file)) })
// 제목은 고운바탕 700(한글 조각에 영문과 숫자가 없어 라틴 조각을 함께 읽는다), 나머지는 Pretendard. 없는 글자는 다음 글꼴에서 찾는다.
const fonts = [
  font('Gowun Batang', 700, '@fontsource/gowun-batang/files/gowun-batang-korean-700-normal.woff'),
  font('Gowun Batang', 700, '@fontsource/gowun-batang/files/gowun-batang-latin-700-normal.woff'),
  font('Pretendard', 400, 'pretendard/dist/public/static/Pretendard-Regular.otf'),
]

type Style = Record<string, string | number>
type Node = { type: string; props: { style: Style; children?: (Node | string)[] | string } }
/** satori는 자식이 둘 이상인 div에 display: flex를 요구한다 */
const box = (style: Style, ...children: (Node | string)[]): Node => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } })

/** over는 위의 작은 글, title은 큰 글, lines는 그 아래 한두 줄(수와 단위가 든 글) */
export type OgInput = { over: string; title: string; lines: string[] }

export async function ogPng(o: OgInput): Promise<Buffer> {
  const size = o.title.length <= 9 ? 104 : o.title.length <= 14 ? 80 : 60
  const svg = await satori(box(
    { width: 1200, height: 630, background: PAPER, fontFamily: 'Pretendard', color: INK },
    box(
      { flex: 1, flexDirection: 'column', justifyContent: 'space-between', margin: 36, padding: '36px 48px', border: `3px solid ${INK}`, borderTopWidth: 10 },
      box({ alignItems: 'center', fontSize: 30 },
        box({ padding: '2px 12px', marginRight: 20, border: `4px solid ${STAMP}`, color: STAMP, fontFamily: 'Gowun Batang', fontWeight: 700 }, '공고'),
        box({}, o.over)),
      box({ fontFamily: 'Gowun Batang', fontWeight: 700, fontSize: size, lineHeight: 1.25, wordBreak: 'keep-all' }, o.title),
      box({ flexDirection: 'column', fontSize: 30, lineHeight: 1.45 },
        ...o.lines.map(line => box({ wordBreak: 'keep-all' }, line)),
        box({ marginTop: 20, paddingTop: 16, borderTop: `2px solid ${INK}`, fontSize: 24 }, '출처: GenRank.com · 사진·공고: 국가동물보호정보시스템(농림축산검역본부)')),
    ),
  ), { width: 1200, height: 630, fonts })
  return new Resvg(svg).render().asPng()   // satori가 그린 글자는 이미 도형이라 글꼴을 다시 넘기지 않는다
}
