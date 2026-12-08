import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// Valida el archivo de cabeceras que usa Cloudflare Pages (requiere `npm run build` antes).
const file = readFileSync(new URL('../../dist/_headers', import.meta.url), 'utf8');
const csp = readFileSync(new URL('../../server/generated/csp.json', import.meta.url), 'utf8');

describe('dist/_headers (Cloudflare Pages)', () => {
  it('aplica la CSP estricta a todas las rutas con los hashes del build', () => {
    const line = file.split('\n').find((l) => l.includes('Content-Security-Policy:'));
    const scriptSrc = line.split(';').find((d) => d.includes('script-src'));
    expect(scriptSrc).not.toMatch(/unsafe-inline|'unsafe-eval'/);
    for (const h of JSON.parse(csp).scripts) expect(scriptSrc).toContain(h);
    expect(line).toMatch(/frame-ancestors 'none'/);
    expect(line).toMatch(/object-src 'none'/);
  });
  it('incluye HSTS, anti-clickjacking, nosniff y Permissions-Policy', () => {
    for (const h of ['Strict-Transport-Security: max-age=63072000', 'X-Frame-Options: DENY', 'X-Content-Type-Options: nosniff', 'Permissions-Policy: camera=(self), microphone=()']) expect(file).toContain(h);
  });
  it('cachea los assets con hash como inmutables y el service worker sin caché', () => {
    expect(file).toMatch(/\/_astro\/\*\n  Cache-Control: public, max-age=31536000, immutable/);
    expect(file).toMatch(/\/sw\.js\n  Cache-Control: no-cache/);
  });
  it('respeta el límite de 2000 caracteres por línea de Cloudflare', () => {
    expect(Math.max(...file.split('\n').map((l) => l.length))).toBeLessThanOrEqual(2000);
  });
});
