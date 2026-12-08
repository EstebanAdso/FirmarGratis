// @ts-check
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://firmargratis.com',
  trailingSlash: 'never',
  compressHTML: true, // Astro 7 usa 'jsx' por defecto y elimina espacios entre texto y etiquetas
  build: { format: 'file', inlineStylesheets: 'never' },
  integrations: [preact(), sitemap({ filter: (p) => !p.includes('/404') })],
  vite: {
    build: { assetsInlineLimit: 0, target: 'es2022' },
    worker: { format: 'es' },
    optimizeDeps: { exclude: ['pdfjs-dist'] },
  },
});
