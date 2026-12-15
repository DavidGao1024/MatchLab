import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages 部署在 /MatchLab/ 子路径（base = 实际仓库名，图纸 Phase 0 步骤 7）
  base: '/MatchLab/',
  plugins: [vue(), tailwindcss()],
  server: {
    host: true,
    // 仅本地预览：/api 转发到 CF 生产后端（本地无 Pages Functions），
    // 使登录/管理后台可在本地 dev 预览；构建产物不受影响（2026-12-15）
    proxy: {
      '/MatchLab/api': {
        target: 'https://matchlab-c2o.pages.dev',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/MatchLab/, ''),
      },
    },
  },
})
