// Pasos posteriores al build:
// 1) Genera la lista de precache del service worker (modo sin conexión).
// 2) Calcula hashes SHA-256 de scripts/estilos en línea para una CSP estricta sin 'unsafe-inline' en scripts.
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, cpSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
// Vite no copia carpetas ocultas de public/: aseguramos /.well-known
cpSync(join(root, 'public', '.well-known'), join(dist, '.well-known'), { recursive: true });
const files = walk(dist).map((p) => '/' + relative(dist, p).split(sep).join('/'));

// ---- 1. Precache ----
const precache = files.filter((f) =>
  (f.endsWith('.html') && !f.endsWith('/404.html')) ||
  f.startsWith('/_astro/') ||
  f === '/manifest.webmanifest' || f === '/favicon.svg' || f.startsWith('/icons/') ||
  f.startsWith('/pdfjs/wasm/'),
).map((f) => (f.endsWith('.html') ? (f === '/index.html' ? '/' : f.slice(0, -5)) : f));
const version = createHash('sha256').update(precache.join('|') + files.filter((f) => f.startsWith('/_astro/')).join('|')).digest('hex').slice(0, 12);
const swPath = join(dist, 'sw.js');
const sw = readFileSync(swPath, 'utf8').replace('__VERSION__', version);
writeFileSync(swPath, `self.__PRECACHE = ${JSON.stringify(precache)};\n${sw}`);
console.log(`[postbuild] sw.js: ${precache.length} recursos en precache (v${version})`);

// ---- 2. Hashes CSP ----
const scriptHashes = new Set();
const styleHashes = new Set();
const sha = (s) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;
for (const f of files.filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(join(dist, f), 'utf8');
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/type=["']?application\/ld\+json/i.test(m[1])) continue; // JSON-LD no se ejecuta
    if (m[2].trim()) scriptHashes.add(sha(m[2]));
  }
  for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) styleHashes.add(sha(m[1]));
}
mkdirSync(join(root, 'server', 'generated'), { recursive: true });
writeFileSync(
  join(root, 'server', 'generated', 'csp.json'),
  JSON.stringify({ scripts: [...scriptHashes].sort(), styles: [...styleHashes].sort() }, null, 2),
);
console.log(`[postbuild] CSP: ${scriptHashes.size} hashes de script, ${styleHashes.size} de estilo`);
