// 키 꼴이나 .env 파일을 찾으면 파일 이름만 알리고 종료 코드 1.
// 사용: node scripts/check-secrets.ts [--staged] [경로…]
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { findSecrets, KEY_PATTERN } from '../src/lib/secrets.ts'

// git이 실패하면 git의 오류 글을 내보내지 않고 정한 말만 남기고 멈춘다(검사하지 못한 것은 통과가 아니다).
function git(...args: string[]): string {
  try {
    return execFileSync('git', args, { encoding: 'utf8', maxBuffer: Infinity, stdio: ['ignore', 'pipe', 'ignore'] })
  } catch {
    console.error('키 검사를 하지 못했습니다(git 명령 실패)')
    process.exit(1)
  }
}
const list = (...args: string[]) => git(...args, '-z').split('\0').filter(Boolean)

// UTF-16으로 저장한 파일은 글자 사이에 NUL이 낀다.
const hasKey = (text: string) => findSecrets(text.replaceAll('\0', '')).length > 0

// 사용자의 git 설정(색, 외부 diff)과 이진 판정에 검사가 빠지지 않게 옵션을 고정한다.
// 파일 이름은 저장소 뿌리에서 본 경로다. 하위 폴더에서 불러도 찾고, 대괄호가 든 이름도 글자 그대로 찾는다.
const addedLines = (file: string) =>
  git('diff', '--cached', '-U0', '--text', '--no-color', '--no-ext-diff', '--no-textconv', '--', `:(top,literal)${file}`)
    .split('\n')
    .filter((line) => line.startsWith('+'))
    .join('\n')

// 폴더는 그 아래 파일을 모두 본다(빌드 결과 `dist` 검사).
const expand = (path: string) =>
  statSync(path).isDirectory()
    ? readdirSync(path, { recursive: true, withFileTypes: true })
        .filter((e) => !e.isDirectory())
        .map((e) => join(e.parentPath, e.name))
    : [path]

const args = process.argv.slice(2)
const paths = args.filter((a) => a !== '--staged')

const bad = args.includes('--staged')
  ? list('diff', '--cached', '--name-only', '--diff-filter=d').filter((f) => /(^|\/)\.env/.test(f) || hasKey(addedLines(f)))   // 지우는 파일은 보지 않는다
  : (paths.length ? paths.flatMap(expand) : list('ls-files').filter((f) => existsSync(f))).filter((f) => hasKey(readFileSync(f, 'utf8')))

for (const f of bad) {
  console.error(`커밋·배포 금지(키 또는 .env): ${f.replace(new RegExp(KEY_PATTERN, 'g'), '…')}`)
}
if (bad.length) process.exitCode = 1
