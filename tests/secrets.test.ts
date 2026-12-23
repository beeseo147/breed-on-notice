import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findSecrets } from '../src/lib/secrets.ts'

test('grk_ 뒤에 20자 이상이면 잡는다', () => {
  assert.equal(findSecrets('x grk_' + 'a'.repeat(40) + ' y').length, 1)
})

test('문서의 자리표시는 잡지 않는다', () => {
  assert.deepEqual(findSecrets('GENRANK_API_KEY=grk_... Bearer grk_…'), [])
})

test('찾은 값은 가려서 돌려준다', () => {
  assert.equal(findSecrets('grk_' + 'B'.repeat(64))[0], 'grk_BB…(68자)')
})

test('공공데이터포털 키(16진수 64자)를 잡고, 앞 글자도 돌려주지 않는다', () => {
  assert.deepEqual(findSecrets('serviceKey=' + 'a1'.repeat(32) + '&_type=json'), ['…(64자)'])
  assert.deepEqual(findSecrets('A1'.repeat(32)), ['…(64자)'])
  assert.deepEqual(findSecrets('a1'.repeat(20) + ' ' + 'a1'.repeat(64)), [])   // git 해시(40자)와 sha512(128자)는 키가 아니다
})

test('검사 명령은 키와 .env 이름을 막고 값은 출력하지 않는다', (t) => {
  const script = join(import.meta.dirname, '../scripts/check-secrets.ts')
  const fake = 'grk_' + 'k'.repeat(40)
  const dir = mkdtempSync(join(tmpdir(), 'secrets-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' })
  const run = (...args: string[]) => spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' })

  git('init')
  writeFileSync(join(dir, 'ok.txt'), 'grk_...\n')
  git('add', '.')
  assert.equal(run('--staged').status, 0)
  assert.equal(run().status, 0)

  // '++'로 시작하는 줄은 diff에서 '+++'가 되고, UTF-16 파일은 git이 이진 파일로 본다.
  writeFileSync(join(dir, 'plus.txt'), `++k=${fake}\n`)
  writeFileSync(join(dir, 'utf16.txt'), Buffer.from(`\ufeffk=${fake}\n`, 'utf16le'))
  writeFileSync(join(dir, '.env.local'), '')
  git('add', '-f', '.')

  const cases: [string[], string[]][] = [
    [['--staged'], ['.env.local', 'plus.txt', 'utf16.txt']],
    [[], ['plus.txt', 'utf16.txt']],
    [['plus.txt'], ['plus.txt']],
  ]
  for (const [args, expected] of cases) {
    const { status, stdout, stderr } = run(...args)
    assert.equal(status, 1)
    for (const name of expected) assert.ok(stderr.includes(name), name)
    assert.ok(!stderr.includes('ok.txt'))
    assert.ok(!(stdout + stderr).includes(fake))
  }
})

test('검사 명령은 폴더를 받으면 그 아래 파일을 모두 검사한다', (t) => {
  const script = join(import.meta.dirname, '../scripts/check-secrets.ts')
  const fake = 'grk_' + 'k'.repeat(40)
  const dir = mkdtempSync(join(tmpdir(), 'secrets-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const run = () => spawnSync(process.execPath, [script, 'dist'], { cwd: dir, encoding: 'utf8' })

  mkdirSync(join(dir, 'dist/_astro'), { recursive: true })
  writeFileSync(join(dir, 'dist/index.html'), '<p>grk_...</p>\n')
  assert.equal(run().status, 0)

  writeFileSync(join(dir, 'dist/_astro/leak.js'), `const k = '${fake}'\n`)
  const { status, stdout, stderr } = run()
  assert.equal(status, 1)
  assert.ok(stderr.includes('leak.js'))
  assert.ok(!stderr.includes('index.html'))
  assert.ok(!(stdout + stderr).includes(fake))
})

test('키 검사의 빈틈: .env를 지우는 커밋, 하위 폴더에서 부르기, git 실패', (t) => {   // 마지막 검수 Minor 6, 7, 8의 재현
  const script = join(import.meta.dirname, '../scripts/check-secrets.ts')
  const fake = 'grk_' + 'k'.repeat(40)
  const dir = mkdtempSync(join(tmpdir(), 'secrets-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'core.hooksPath=', ...args], { cwd: dir, stdio: 'pipe' })
  const run = (cwd: string, env: Record<string, string> = {}) =>
    spawnSync(process.execPath, [script, '--staged'], { cwd, encoding: 'utf8', env: { ...process.env, ...env } })

  // 6: 이미 올라간 .env 파일을 지우는 커밋은 받아야 한다
  git('init')
  mkdirSync(join(dir, 'sub'))
  writeFileSync(join(dir, '.env.txt'), '')
  writeFileSync(join(dir, 'sub/[key].txt'), 'ok\n')
  git('add', '-f', '.')
  git('commit', '-m', 'init')
  git('rm', '--cached', '.env.txt')
  assert.equal(run(dir).status, 0)

  // 7: 하위 폴더에서 불러도 키를 잡는다(대괄호가 든 이름도)
  writeFileSync(join(dir, 'sub/[key].txt'), `k=${fake}\n`)
  git('add', '.')
  for (const cwd of [dir, join(dir, 'sub')]) {
    const r = run(cwd)
    assert.equal(r.status, 1, cwd)
    assert.ok(r.stderr.includes('[key].txt'))
    assert.ok(!(r.stdout + r.stderr).includes(fake))
  }

  // 8: git이 실패하면 정한 말만 남기고 멈춘다
  const broken = run(dir, { GIT_DIR: join(dir, 'no-such-repo') })
  assert.equal(broken.status, 1)
  assert.match(broken.stderr, /^키 검사를 하지 못했습니다\(git 명령 실패\)\r?\n$/)
})
