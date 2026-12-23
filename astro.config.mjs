import { defineConfig } from 'astro/config'
import sitemap from '@astrojs/sitemap'

// 배포 주소는 환경 변수로 받는다(GitHub Pages라면 SITE_URL=https://<계정>.github.io, BASE_PATH=/<저장소 이름>).
export default defineConfig({
  output: 'static',
  site: process.env.SITE_URL ?? 'http://localhost:4321',
  base: process.env.BASE_PATH ?? '/',
  trailingSlash: 'always',
  integrations: [sitemap()],
  // 사진 읽기의 실행기(.wasm)는 브라우저가 cdn.jsdelivr.net에서 받는다. 묶음에 딸려 오는 27MB 사본은 쓰이지 않으므로 싣지 않는다
  vite: { plugins: [{ name: 'drop-unused-ort-wasm', generateBundle(_, bundle) { for (const name in bundle) if (name.endsWith('.wasm')) delete bundle[name] } }] },
})
