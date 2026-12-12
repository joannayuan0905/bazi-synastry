import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // 預設相對路徑，放在 /bazi-synastry/ 等子目錄也能載入資源；需要絕對路徑時以 VITE_BASE 指定
  base: process.env.VITE_BASE ?? './',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  build: { chunkSizeWarningLimit: 1000 },
})
