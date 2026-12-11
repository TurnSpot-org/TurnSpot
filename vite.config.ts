import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: './',
  plugins: [vue()],
  server: {
    // 后端（独立仓库 server/）开发时监听 8787；同源代理让会话 Cookie 无需跨域配置
    // API_PORT 可指向另一个后端实例（如开启模拟 GitHub 的测试实例）
    proxy: { '/api': { target: `http://127.0.0.1:${process.env.API_PORT ?? 8787}`, changeOrigin: false } },
  },
})
