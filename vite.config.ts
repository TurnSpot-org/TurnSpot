/// <reference types="vitest/config" />
import { existsSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

/** 线上页面的安全响应头：只认这几项（HSTS、缓存头对本地预览无意义） */
const PAGE_HEADERS = ['Content-Security-Policy', 'Referrer-Policy', 'X-Frame-Options', 'X-Content-Type-Options']

/**
 * 从部署模板 server/deploy/nginx.conf 的 `location /` 读取页面响应头，供 vite preview 使用，
 * 让本地预览与线上的 CSP 一致（开发模式 vite dev 不加：HMR 需要内联脚本与 WebSocket）。
 * server/ 是独立仓库，不存在时跳过。
 */
function productionHeaders(): Record<string, string> {
  const file = new URL('./server/deploy/nginx.conf', import.meta.url)
  if (!existsSync(file)) {
    console.warn('[preview] 未找到 server/deploy/nginx.conf，预览不带线上响应头')
    return {}
  }
  const conf = readFileSync(file, 'utf8')
  const block = /location \/ \{([\s\S]*?)\n\s*\}/.exec(conf)?.[1] ?? ''
  const headers: Record<string, string> = {}
  for (const m of block.matchAll(/^\s*add_header\s+([\w-]+)\s+(?:"([^"]*)"|(\S+?))(?:\s+always)?;/gm)) {
    const name = PAGE_HEADERS.find((h) => h.toLowerCase() === m[1].toLowerCase())
    if (name) headers[name] = m[2] ?? m[3]
  }
  if (!headers['Content-Security-Policy']) console.warn('[preview] nginx.conf 中未找到 CSP，预览不带 CSP')
  return headers
}

export default defineConfig(({ isPreview }) => ({
  base: './',
  plugins: [vue()],
  // 后端测试在 server/ 内单独运行
  test: { include: ['src/**/*.test.ts'] },
  server: {
    // 后端（独立仓库 server/）开发时监听 8787；同源代理让会话 Cookie 无需跨域配置
    // API_PORT 可指向另一个后端实例（如开启模拟 GitHub 的测试实例）
    proxy: { '/api': { target: `http://127.0.0.1:${process.env.API_PORT ?? 8787}`, changeOrigin: false } },
  },
  // npm run build && npm run preview：带线上同款 CSP 检查构建产物
  preview: { headers: isPreview ? productionHeaders() : {} },
}))
