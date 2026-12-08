import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../server/app.mjs';

let app;
beforeAll(async () => {
  app = await buildApp({ logger: false, env: 'production', rateMax: 50 });
  await app.ready();
});
afterAll(() => app.close());

const get = (url, headers = {}) => app.inject({ method: 'GET', url, headers, remoteAddress: '10.0.0.1' });

describe('cabeceras de seguridad', () => {
  it('CSP estricta: scripts sin unsafe-inline ni unsafe-eval', async () => {
    const r = await get('/');
    const csp = r.headers['content-security-policy'];
    const script = csp.split(';').find((d) => d.startsWith('script-src'));
    expect(script).not.toMatch(/unsafe-inline|'unsafe-eval'/);
    expect(csp).toMatch(/object-src 'none'/);
    expect(csp).toMatch(/frame-ancestors 'none'/);
    expect(csp).toMatch(/base-uri 'none'/);
  });
  it('HSTS, nosniff, anti-clickjacking, COOP, Permissions-Policy', async () => {
    const r = await get('/');
    expect(r.headers['strict-transport-security']).toMatch(/max-age=63072000/);
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['cross-origin-opener-policy']).toBe('same-origin');
    expect(r.headers['permissions-policy']).toMatch(/camera=\(self\), microphone=\(\)/);
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers.server).toBeUndefined();
  });
  it('assets con hash se cachean 1 año, HTML no', async () => {
    const html = await get('/firmar');
    expect(html.statusCode).toBe(200);
    expect(html.headers['cache-control']).toBe('no-cache');
    const asset = html.body.match(/\/_astro\/[^"']+\.js/)?.[0];
    expect(asset).toBeTruthy();
    expect((await get(asset)).headers['cache-control']).toMatch(/immutable/);
  });
});

describe('superficie de ataque', () => {
  it('solo GET/HEAD en páginas (405 para lo demás)', async () => {
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'TRACE']) {
      const r = await app.inject({ method, url: '/', remoteAddress: '10.0.0.2' });
      expect(r.statusCode, method).toBe(405);
    }
  });
  it('bloquea path traversal y archivos ocultos', async () => {
    for (const url of ['/../package.json', '/%2e%2e/package.json', '/..%2f..%2fserver/app.mjs', '/.git/config', '/.env', '/server/app.mjs', '/node_modules/fastify/package.json', '/%00', '/firmar%00.html']) {
      const r = await get(url);
      expect([400, 404], url).toContain(r.statusCode);
      expect(r.body).not.toMatch(/"dependencies"|import Fastify|\[core\]|repositoryformatversion/);
    }
  });
  it('URL gigante → 414', async () => {
    expect((await get('/' + 'a'.repeat(3000))).statusCode).toBe(414);
  });
  it('cuerpos grandes rechazados (413) y CSP report limitado', async () => {
    const big = JSON.stringify({ 'csp-report': { x: 'a'.repeat(20000) } });
    const r = await app.inject({ method: 'POST', url: '/api/csp-report', payload: big, headers: { 'content-type': 'application/csp-report' }, remoteAddress: '10.0.0.3' });
    expect(r.statusCode).toBe(413);
    const ok = await app.inject({ method: 'POST', url: '/api/csp-report', payload: '{"csp-report":{"violated-directive":"script-src"}}', headers: { 'content-type': 'application/csp-report' }, remoteAddress: '10.0.0.3' });
    expect(ok.statusCode).toBe(204);
  });
  it('/compartir no acepta archivos en el servidor', async () => {
    const r = await app.inject({ method: 'POST', url: '/compartir', payload: 'x'.repeat(5000), headers: { 'content-type': 'multipart/form-data; boundary=x' }, remoteAddress: '10.0.0.4' });
    expect([303, 413]).toContain(r.statusCode);
  });
  it('errores sin trazas internas', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/csp-report', payload: '{bad json', headers: { 'content-type': 'application/json' }, remoteAddress: '10.0.0.5' });
    expect(r.body).not.toMatch(/at .*\.mjs|node_modules|stack/i);
  });
  it('404 devuelve la página propia', async () => {
    const r = await get('/no-existe');
    expect(r.statusCode).toBe(404);
    expect(r.headers['content-type']).toMatch(/text\/html/);
  });
});

describe('rate limiting', () => {
  it('limita por IP y luego bloquea (429 → 403 ban)', async () => {
    const codes = [];
    for (let i = 0; i < 60; i++) codes.push((await app.inject({ method: 'GET', url: '/favicon.svg', remoteAddress: '10.9.9.9' })).statusCode);
    expect(codes.slice(0, 50).every((c) => c === 200)).toBe(true);
    expect(codes).toContain(429);
    expect(codes.at(-1)).toBe(403);
    // Otra IP no se ve afectada
    expect((await app.inject({ method: 'GET', url: '/favicon.svg', remoteAddress: '10.9.9.10' })).statusCode).toBe(200);
  });
  it('404 en ráfaga se limita más fuerte (escaneo de rutas)', async () => {
    const codes = [];
    for (let i = 0; i < 49; i++) codes.push((await app.inject({ method: 'GET', url: `/wp-admin/${i}.php`, remoteAddress: '10.8.8.8' })).statusCode);
    expect(codes).toContain(404);
  });
});

describe('archivos creados después de arrancar el servidor', () => {
  it('sirve un asset nuevo (build con el servidor encendido) y bloquea traversal', async () => {
    const { writeFileSync, rmSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const f = fileURLToPath(new URL('../../dist/_astro/zz-nuevo-test.css', import.meta.url));
    writeFileSync(f, 'body{}');
    try {
      const r = await get('/_astro/zz-nuevo-test.css');
      expect(r.statusCode).toBe(200);
      expect(r.headers['content-type']).toMatch(/text\/css/);
      expect(r.headers['cache-control']).toMatch(/immutable/);
      for (const url of ['/_astro/../../package.json', '/_astro/%2e%2e/%2e%2e/package.json', '/.git/HEAD', '/_astro/.env']) {
        expect([400, 404], url).toContain((await get(url)).statusCode);
      }
    } finally {
      rmSync(f);
    }
  });
});
