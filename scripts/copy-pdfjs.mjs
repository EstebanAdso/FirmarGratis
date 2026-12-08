// Copia los recursos estáticos de pdf.js (cmaps, fuentes estándar, wasm, icc) a public/pdfjs
// para servirlos desde nuestro propio dominio (sin CDNs de terceros).
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = dirname(require.resolve('pdfjs-dist/package.json'));
const out = fileURLToPath(new URL('../public/pdfjs/', import.meta.url));
mkdirSync(out, { recursive: true });
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  cpSync(join(root, dir), join(out, dir), { recursive: true });
}
console.log('pdf.js assets ->', out);
