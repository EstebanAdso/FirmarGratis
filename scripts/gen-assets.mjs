// Genera favicons (favicon.ico + PNG), íconos PWA e imagen para redes sociales (og.png) con Chromium.
// `npm run assets -- --favicons` regenera solo los favicons.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const logo = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const fontCss = (pkg, file) => `data:font/woff2;base64,${readFileSync(new URL(`../node_modules/${pkg}/files/${file}`, import.meta.url)).toString('base64')}`;
mkdirSync(new URL('../public/icons/', import.meta.url), { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();

async function shot(html, w, h, out, transparent = false) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:transparent}</style></head><body>${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  const buf = await page.screenshot({ omitBackground: transparent });
  if (out) { writeFileSync(fileURLToPath(new URL(`../public/${out}`, import.meta.url)), buf); console.log('✓', out); }
  return buf;
}
const sized = (s) => `<div style="width:${s}px;height:${s}px">${logo.replace('<svg', `<svg width="${s}" height="${s}"`)}</div>`;

// favicon.ico multi-tamaño (16/32/48) con PNG embebido, más PNG en múltiplos de 48 (lo que pide Google Search).
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, buf }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(buf.length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += buf.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.buf)]);
}
const icoImages = [];
for (const s of [16, 32, 48]) icoImages.push({ size: s, buf: await shot(sized(s), s, s, null, true) });
writeFileSync(fileURLToPath(new URL('../public/favicon.ico', import.meta.url)), ico(icoImages));
console.log('✓ favicon.ico');
for (const s of [48, 96, 144]) await shot(sized(s), s, s, `icons/favicon-${s}.png`, true);
if (process.argv.includes('--favicons')) { await browser.close(); process.exit(0); }

for (const s of [192, 512]) {
  await shot(`<div style="width:${s}px;height:${s}px">${logo.replace('<svg', `<svg width="${s}" height="${s}"`).replace('rx="9"', 'rx="9"')}</div>`, s, s, `icons/icon-${s}.png`);
}
// Maskable: fondo a sangre y logo dentro de la zona segura (80%)
await shot(`<div style="width:512px;height:512px;background:#1D3FC4;display:grid;place-items:center">${logo.replace('<svg', '<svg width="400" height="400"')}</div>`, 512, 512, 'icons/maskable-512.png');
await shot(`<div style="width:180px;height:180px;background:#1D3FC4;display:grid;place-items:center">${logo.replace('<svg', '<svg width="150" height="150"')}</div>`, 180, 180, 'icons/apple-touch-icon.png');

const og = `
<style>
@font-face{font-family:B;src:url(${fontCss('@fontsource-variable/bricolage-grotesque', 'bricolage-grotesque-latin-wght-normal.woff2')})}
@font-face{font-family:C;src:url(${fontCss('@fontsource-variable/caveat', 'caveat-latin-wght-normal.woff2')})}
.og{width:1200px;height:630px;position:relative;background:#fff;
background-image:linear-gradient(#D6E4F5 1px,transparent 1px),linear-gradient(90deg,#D6E4F5 1px,transparent 1px);background-size:30px 30px;font-family:B,sans-serif;color:#14213D}
.og:before{content:'';position:absolute;left:96px;top:0;bottom:0;width:3px;background:#E0474C}
h1{position:absolute;left:150px;top:120px;margin:0;font-size:92px;line-height:.95;letter-spacing:-.04em;font-weight:800;width:720px}
.hl{background:linear-gradient(104deg,transparent 1%,#FFE14D 2%,#FFE14D 97%,transparent 99%) 0 88%/100% .6em no-repeat}
p{position:absolute;left:152px;top:470px;margin:0;font:600 40px C,cursive;color:#1D3FC4}
.brand{position:absolute;left:150px;top:46px;display:flex;gap:14px;align-items:center;font-weight:800;font-size:34px;letter-spacing:-.03em}
.brand b{color:#1D3FC4}
svg.sig{position:absolute;right:60px;top:300px;width:300px;transform:rotate(-6deg);fill:none;stroke:#1D3FC4;stroke-width:5;stroke-linecap:round;stroke-linejoin:round}
</style>
<div class="og"><div class="brand">${logo.replace('<svg', '<svg width="52" height="52"')}<span>Firmar<b>Gratis</b></span></div>
<h1>Firma tus documentos <span class="hl">gratis</span>.</h1>
<p>PDF · Word · fotos — sin subir nada</p>
<svg class="sig" viewBox="0 0 300 110"><path d="M14 78c22-6 30-58 52-58 17 0 1 52 19 52 12 0 15-24 28-24 10 0 9 16 22 16 15 0 21-34 39-34 11 0 7 26 20 26 10 0 15-10 25-13 11-3 19 4 33 0"/><path stroke-width="3" d="M40 92c40-6 120-10 210-6"/></svg></div>`;
await shot(og, 1200, 630, 'og.png');
await browser.close();
