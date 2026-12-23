import { defineConfig } from 'astro/config'
import sitemap from '@astrojs/sitemap'

// 배포 주소는 환경 변수로 받는다(GitHub Pages라면 SITE_URL=https://<계정>.github.io, BASE_PATH=/<저장소 이름>).
export default defineConfig({
  output: 'static',
  site: process.env.SITE_URL ?? 'http://localhost:4321',
  base: process.env.BASE_PATH ?? '/',
  trailingSlash: 'always',
  integrations: [sitemap()],
})
