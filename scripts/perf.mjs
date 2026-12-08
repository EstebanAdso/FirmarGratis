// Pruebas de rendimiento:
//  1) Lighthouse móvil (red 4G lenta + CPU 4x más lenta) en páginas clave.
//  2) Prueba de carga del servidor con autocannon (rendimiento y que el rate-limit proteja).
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';
import autocannon from 'autocannon';
import { writeFileSync, mkdirSync } from 'node:fs';

const PORT = 4402;
const BASE = `http://127.0.0.1:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer(env) {
  const p = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, PORT: String(PORT), ...env }, stdio: 'ignore' });
  return p;
}

const results = { fecha: new Date().toISOString(), lighthouse: {}, carga: {} };

// ---------- 1. Lighthouse ----------
let srv = startServer({ RATE_MAX: '100000' });
await wait(1500);
const { default: lighthouse } = await import('lighthouse');
const chrome = await chromium.launch({ args: ['--remote-debugging-port=9333'] });
for (const path of ['/', '/firmar', '/firmar-pdf', '/herramientas/unir-pdf']) {
  const r = await lighthouse(BASE + path, { port: 9333, output: 'json', logLevel: 'error', onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'], formFactor: 'mobile', screenEmulation: { mobile: true, width: 412, height: 823, deviceScaleFactor: 1.75, disabled: false }, throttlingMethod: 'simulate' });
  const c = r.lhr.categories;
  const a = r.lhr.audits;
  results.lighthouse[path] = {
    rendimiento: Math.round(c.performance.score * 100),
    accesibilidad: Math.round(c.accessibility.score * 100),
    buenasPracticas: Math.round(c['best-practices'].score * 100),
    seo: Math.round(c.seo.score * 100),
    FCP: a['first-contentful-paint'].displayValue,
    LCP: a['largest-contentful-paint'].displayValue,
    TBT: a['total-blocking-time'].displayValue,
    CLS: a['cumulative-layout-shift'].displayValue,
    pesoTotal: a['total-byte-weight'].displayValue,
    fallos: Object.values(a).filter((x) => x.score !== null && x.score < 0.9 && x.scoreDisplayMode !== 'informative' && x.scoreDisplayMode !== 'notApplicable').map((x) => x.id).slice(0, 12),
  };
  console.log(path, results.lighthouse[path]);
}
await chrome.close();

// ---------- 2. Carga: capacidad bruta ----------
const run = (opts) => new Promise((res) => autocannon(opts, (_e, r) => res(r)));
let r = await run({ url: BASE + '/', connections: 100, duration: 10, headers: { 'accept-encoding': 'br' } });
results.carga.capacidad = { peticionesPorSegundo: Math.round(r.requests.average), latenciaP50ms: r.latency.p50, latenciaP99ms: r.latency.p99, errores: r.errors, timeouts: r.timeouts, codigos: { '2xx': r['2xx'], 'no2xx': r.non2xx } };
console.log('capacidad', results.carga.capacidad);
srv.kill();
await wait(800);

// ---------- 3. Carga: ataque desde una IP con el límite real (300/min) ----------
srv = startServer({});
await wait(1500);
r = await run({ url: BASE + '/', connections: 50, duration: 10 });
results.carga.ataqueUnaIP = { total: r.requests.total, aceptadas2xx: r['2xx'], bloqueadas: r.non2xx, latenciaP99ms: r.latency.p99 };
console.log('ataque desde una IP', results.carga.ataqueUnaIP);
// el servidor sigue sano (health está permitido desde localhost)
const h = await fetch(BASE + '/api/health');
results.carga.saludTrasAtaque = h.status;
srv.kill();

mkdirSync('docs', { recursive: true });
writeFileSync('docs/perf-results.json', JSON.stringify(results, null, 2));
console.log('\nResultados en docs/perf-results.json');
process.exit(0);
