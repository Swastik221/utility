import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
const site = process.env.SITE_URL ?? 'https://stoic-planner.vercel.app'
export default defineConfig({ root: fileURLToPath(new URL('.', import.meta.url)), base: '/', plugins: [{ name: 'site-url', transformIndexHtml: (h: string) => h.replaceAll('%SITE%', site) }], resolve: { alias: { '@shared': fileURLToPath(new URL('../src/shared', import.meta.url)) } }, build: { outDir: '../site-dist', emptyOutDir: true, assetsInlineLimit: 0, modulePreload: { polyfill: false } } })
