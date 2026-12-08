// Genera las imágenes del README (docs/readme/*.png) con capturas reales del sitio.
// Uso: npm run build && (PORT=4401 node server/index.mjs &) && node scripts/readme-shots.mjs
import { chromium, devices } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const B = process.env.BASE || 'http://localhost:4401';
const OUT = fileURLToPath(new URL('../docs/readme/', import.meta.url));
const fx = (n) => fileURLToPath(new URL(`../tests/fixtures/${n}`, import.meta.url));
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const ready = (p) => p.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
const skipInstall = (p) => p.addInitScript(() => localStorage.setItem('fg.install.dismissed', '9999999999999'));

// ---------- 1. Portada en computador ----------
{
  const c = await b.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1.5, colorScheme: 'light' });
  const p = await c.newPage();
  await skipInstall(p);
  await p.goto(B + '/');
  await ready(p);
  await p.waitForTimeout(3600);
  await p.screenshot({ path: OUT + 'portada.png' });
  await c.close();
}

// ---------- 2. Capturas de celular (se componen después en marcos) ----------
async function phoneShots(scheme) {
  const c = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 2, colorScheme: scheme });
  const p = await c.newPage();
  await skipInstall(p);
  const shots = {};
  const snap = async (k) => (shots[k] = (await p.screenshot()).toString('base64'));
  await p.goto(B + '/firmar');
  await ready(p);
  await snap('elegir');
  await p.locator('#fg-file').setInputFiles(fx('sample.pdf'));
  await p.locator('.page').first().waitFor();
  await p.waitForTimeout(900);
  await p.locator('.tool--main:visible').first().click();
  await p.waitForTimeout(400);
  const cv = await p.locator('dialog[open] .pad-canvas').boundingBox();
  // firma de ejemplo dibujada con el dedo
  const pts = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    pts.push([cv.x + 24 + t * (cv.width - 48), cv.y + cv.height * (0.62 - Math.sin(t * Math.PI * 3.2) * 0.22 * (1 - t * 0.4))]);
  }
  await p.mouse.move(...pts[0]);
  await p.mouse.down();
  for (const pt of pts) await p.mouse.move(...pt, { steps: 2 });
  await p.mouse.up();
  await p.mouse.move(cv.x + cv.width * 0.3, cv.y + cv.height * 0.75);
  await p.mouse.down();
  await p.mouse.move(cv.x + cv.width * 0.8, cv.y + cv.height * 0.72, { steps: 12 });
  await p.mouse.up();
  await snap('firma');
  await p.getByRole('button', { name: /Usar firma/ }).click();
  await p.getByRole('button', { name: 'Ponerlo aquí' }).click();
  await p.waitForTimeout(400);
  await snap('colocada');
  await p.goto(B + '/');
  await ready(p);
  await p.locator('.bottom-nav a').nth(3).click();
  await p.waitForTimeout(600);
  await snap('herramientas');
  await p.goto(B + '/crear-firma');
  await ready(p);
  await p.locator('.ink-tray').scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollBy(0, -80));
  await p.waitForTimeout(300);
  await snap('crear');
  await c.close();
  return shots;
}
const light = await phoneShots('light');
const dark = await phoneShots('dark');

// ---------- 3. Composición: celulares en marcos sobre la hoja cuadriculada ----------
const font = (pkg, file) => `data:font/woff2;base64,${readFileSync(new URL(`../node_modules/${pkg}/files/${file}`, import.meta.url)).toString('base64')}`;
async function compose(name, items, { bg = 'light', title = '' } = {}) {
  const dark = bg === 'dark';
  const c = await b.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const p = await c.newPage();
  await p.setContent(`<!doctype html><html><head><style>
    @font-face{font-family:B;src:url(${font('@fontsource-variable/bricolage-grotesque', 'bricolage-grotesque-latin-wght-normal.woff2')})}
    @font-face{font-family:C;src:url(${font('@fontsource-variable/caveat', 'caveat-latin-wght-normal.woff2')})}
    html,body{margin:0}
    .stage{width:1600px;height:1000px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;
      background:${dark ? '#0e1630' : '#fff'};
      background-image:linear-gradient(${dark ? '#1e2a4d' : '#d6e4f5'} 1px,transparent 1px),linear-gradient(90deg,${dark ? '#1e2a4d' : '#d6e4f5'} 1px,transparent 1px);background-size:32px 32px}
    h1{margin:0;font:800 44px/1 B,sans-serif;letter-spacing:-.03em;color:${dark ? '#eef2fb' : '#14213d'}}
    .row{display:flex;gap:56px;align-items:flex-end}
    figure{margin:0;display:grid;justify-items:center;gap:16px}
    .phone{width:340px;border-radius:44px;padding:12px;background:#0b1020;box-shadow:0 40px 80px -30px rgba(14,22,48,.55),0 0 0 2px #2a3352 inset}
    .phone img{display:block;width:100%;border-radius:33px}
    figcaption{font:600 30px C,cursive;color:${dark ? '#8aa4ff' : '#1d3fc4'};transform:rotate(-2deg)}
  </style></head><body><div class="stage">
    ${title ? `<h1>${title}</h1>` : ''}
    <div class="row">${items.map(([img, cap]) => `<figure><div class="phone"><img src="data:image/png;base64,${img}"></div><figcaption>${cap}</figcaption></figure>`).join('')}</div>
  </div></body></html>`);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  await p.locator('.stage').screenshot({ path: OUT + name });
  await c.close();
}

await compose('como-se-usa.png', [[light.elegir, '1. abre tu documento'], [light.firma, '2. dibuja tu firma'], [light.colocada, '3. colócala y descarga']]);
await compose('herramientas-celular.png', [[light.herramientas, 'todas las herramientas'], [light.crear, 'crea tu firma con estilo']]);
await compose('modo-oscuro.png', [[dark.elegir, 'modo oscuro'], [dark.firma, 'pinceles y borrador'], [dark.herramientas, 'a un toque']], { bg: 'dark' });
await b.close();
console.log('Imágenes en docs/readme/');
