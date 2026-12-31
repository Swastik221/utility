import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import { resolve } from 'node:path'

const alias = { '@shared': resolve('src/shared') }
const page = (n: string) => resolve('src/renderer', `${n}.html`)
export default defineConfig({
  main: { resolve: { alias }, build: { externalizeDeps: false, rollupOptions: { external: ['electron'], input: { index: resolve('src/main/index.ts'), 'calendar-worker': resolve('src/main/calendar-worker.ts') } } } },
  preload: { resolve: { alias }, build: { externalizeDeps: false, rollupOptions: { external: ['electron'], input: resolve('src/preload/index.ts'), output: { format: 'cjs', entryFileNames: 'index.cjs' } } } },
  renderer: { root: 'src/renderer', resolve: { alias }, plugins: [react()], build: { assetsInlineLimit: 0, modulePreload: { polyfill: false }, rollupOptions: { input: Object.fromEntries(['main', 'mascot', 'panel', 'quick', 'capture'].map(n => [n, page(n)])) } } }
})
