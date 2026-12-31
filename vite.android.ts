import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { resolve } from 'node:path'
export default defineConfig({
  root: 'src/android', base: './', resolve: { alias: { '@shared': resolve('src/shared') } }, plugins: [react()], worker: { format: 'es' },
  build: { outDir: resolve('android-dist'), emptyOutDir: true, assetsInlineLimit: 0, target: 'es2022', modulePreload: { polyfill: false } }
})
