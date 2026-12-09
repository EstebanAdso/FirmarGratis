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
  f === '/manifest.webmanifest' || f === '/favicon.svg' || f === '/favicon.ico' || f.startsWith('/icons/') ||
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

// ---- 3. dist/_headers para hosting estático (Cloudflare Pages / Netlify) ----
// Mismas cabeceras que el servidor Fastify, con la CSP calculada arriba.
const { cspDirectives, cspString, BASE_HEADERS } = await import('../server/security.mjs');
const csp = cspString(cspDirectives({ scripts: [...scriptHashes] }));
const block = (path, headers) => `${path}\n${Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n`;
const headersFile = [
  '# Generado por scripts/postbuild.mjs. No editar a mano.',
  block('/*', { 'Content-Security-Policy': csp, ...BASE_HEADERS }),
  block('/_astro/*', { 'Cache-Control': 'public, max-age=31536000, immutable' }),
  block('/pdfjs/*', { 'Cache-Control': 'public, max-age=2592000' }),
  block('/sw.js', { 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' }),
  block('/manifest.webmanifest', { 'Cache-Control': 'no-cache' }),
].join('\n');
if (headersFile.split('\n').some((l) => l.length > 2000)) throw new Error('_headers: línea de más de 2000 caracteres (límite de Cloudflare)');
writeFileSync(join(dist, '_headers'), headersFile);
console.log(`[postbuild] _headers: CSP de ${csp.length} caracteres`);
