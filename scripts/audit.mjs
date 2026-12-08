// Auditoría visual: capturas de todas las páginas y estados en 3 tamaños × claro/oscuro.
// Uso: npm run build && node server/index.mjs (puerto 4401) & node scripts/audit.mjs
// Salida: docs/audit/<tema>/<tamaño>/<pagina>.png  (carpeta ignorada por git)
import { chromium, devices } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const B = process.env.BASE || 'http://localhost:4401';
const OUT = fileURLToPath(new URL('../docs/audit/', import.meta.url));
const fx = (n) => fileURLToPath(new URL(`../tests/fixtures/${n}`, import.meta.url));
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;

const PAGES = [
  ['inicio', '/'], ['firmar', '/firmar'], ['firmar-pdf', '/firmar-pdf'], ['firmar-word', '/firmar-word'], ['firmar-imagen', '/firmar-imagen'],
  ['crear-firma', '/crear-firma'], ['firmar-celular', '/firmar-pdf-en-celular'], ['firma-gratis', '/firma-electronica-gratis'],
  ['herramientas', '/herramientas'], ['unir-pdf', '/herramientas/unir-pdf'], ['imagen-a-pdf', '/herramientas/imagen-a-pdf'],
  ['escanear', '/herramientas/escanear-documento'], ['word-a-pdf', '/herramientas/word-a-pdf'], ['organizar', '/herramientas/organizar-pdf'],
  ['colombia', '/firma-electronica-colombia'], ['mexico', '/firma-electronica-mexico'], ['espana', '/firma-electronica-espana'],
  ['vs-digital', '/firma-electronica-vs-firma-digital'], ['privacidad', '/privacidad'], ['terminos', '/terminos'], ['404', '/no-existe'],
];
const SIZES = {
  celular: { ...devices['Pixel 7'] },
  tablet: { viewport: { width: 820, height: 1180 }, hasTouch: true, deviceScaleFactor: 1 },
  computador: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const ready = (p) => p.waitForFunction(() => !document.querySelector('astro-island[ssr]'), null, { timeout: 20000 }).catch(() => {});

const b = await chromium.launch();
for (const scheme of ['light', 'dark']) {
  for (const [size, opts] of Object.entries(SIZES)) {
    if (ONLY && !ONLY.includes(size)) continue;
    const dir = `${OUT}${scheme}/${size}/`;
    mkdirSync(dir, { recursive: true });
    const c = await b.newContext({ ...opts, colorScheme: scheme, deviceScaleFactor: size === 'celular' ? 1.5 : 1 });
    const p = await c.newPage();
    const snap = async (name, full = true) => {
      await p.waitForTimeout(250);
      await p.screenshot({ path: `${dir}${name}.png`, fullPage: full });
    };
    for (const [name, url] of PAGES) {
      await p.goto(B + url);
      await ready(p);
      // terminar animaciones de entrada (firma de la portada)
      await p.waitForTimeout(name === 'inicio' ? 3600 : 300);
      await snap(name);
    }
    // ---- Estados interactivos ----
    await p.goto(B + '/');
    await ready(p);
    if (size === 'computador') {
      await p.locator('.nav-desktop summary').first().click();
      await snap('estado-menu-firmar', false);
    } else if (size === 'tablet') {
      await p.getByRole('button', { name: 'Abrir menú' }).click();
      await snap('estado-menu-lateral', false);
    }
    // Editor con documento
    await p.goto(B + '/firmar');
    await ready(p);
    await p.locator('#fg-file').setInputFiles(fx('sample.pdf'));
    await p.locator('.page').first().waitFor();
    await p.waitForTimeout(1200);
    await snap('estado-editor', false);
    await p.locator('.tool--main:visible').first().click();
    await p.waitForTimeout(400);
    await snap('estado-hoja-firma-dibujar', false);
    await p.getByRole('tab', { name: /Escribir/ }).click();
    await p.getByLabel('Tu nombre completo').fill('María González');
    await snap('estado-hoja-firma-escribir', false);
    await p.getByRole('tab', { name: /Foto/ }).click();
    await snap('estado-hoja-firma-foto', false);
    await p.getByRole('tab', { name: /Escribir/ }).click();
    await p.getByRole('button', { name: /Usar firma/ }).click();
    await snap('estado-colocando', false);
    await p.getByRole('button', { name: 'Ponerlo aquí' }).click();
    await snap('estado-firma-colocada', false);
    await p.getByRole('button', { name: /Descargar/ }).first().click();
    await snap('estado-descargar', false);
    await p.keyboard.press('Escape');
    // Herramientas con archivos
    await p.goto(B + '/herramientas/unir-pdf');
    await ready(p);
    await p.locator('input[type=file]').first().setInputFiles([fx('sample.pdf'), fx('sample.pdf')]);
    await snap('estado-unir-con-archivos');
    await p.goto(B + '/herramientas/organizar-pdf');
    await ready(p);
    await p.locator('input[type=file]').first().setInputFiles(fx('sample.pdf'));
    await p.locator('.pg-card').first().waitFor();
    await p.waitForTimeout(600);
    await snap('estado-organizar-con-paginas');
    await c.close();
    console.log('✓', scheme, size);
  }
}
await b.close();
