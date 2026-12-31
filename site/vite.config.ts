import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
export default defineConfig({ root: fileURLToPath(new URL('.', import.meta.url)), base: '/utility/', resolve: { alias: { '@shared': fileURLToPath(new URL('../src/shared', import.meta.url)) } }, build: { outDir: '../site-dist', emptyOutDir: true, assetsInlineLimit: 0, modulePreload: { polyfill: false } } })
