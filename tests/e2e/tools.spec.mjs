import { test, expect } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ready } from './helpers.mjs';
const fx = (n) => fileURLToPath(new URL(`../fixtures/${n}`, import.meta.url));

test('unir dos PDF', async ({ page }) => {
  await page.goto('/herramientas/unir-pdf');
  await ready(page);
  await page.locator('input[type=file]').setInputFiles([fx('sample.pdf'), fx('sample.pdf')]);
  await page.getByRole('button', { name: /Unir 2 PDF/ }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar PDF' }).click()]);
  expect((await PDFDocument.load(readFileSync(await dl.path()))).getPageCount()).toBe(4);
});

test('imagen a PDF', async ({ page }) => {
  await page.goto('/herramientas/imagen-a-pdf');
  await ready(page);
  await page.locator('input[type=file][multiple]').setInputFiles([fx('sample.png'), fx('sample.png')]);
  await page.getByRole('button', { name: /Crear PDF \(2 pág/ }).click();
  await expect(page.getByRole('status')).toContainText('Listo');
});

test('organizar: quitar una página', async ({ page }) => {
  await page.goto('/herramientas/organizar-pdf');
  await ready(page);
  await page.locator('input[type=file]').setInputFiles(fx('sample.pdf'));
  await page.getByRole('button', { name: 'Quitar página 2' }).click();
  await page.getByRole('button', { name: /Guardar PDF \(1 pág/ }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar PDF' }).click()]);
  expect((await PDFDocument.load(readFileSync(await dl.path()))).getPageCount()).toBe(1);
});

test('crear firma y descargar PNG', async ({ page }) => {
  await page.goto('/crear-firma');
  await ready(page);
  await page.getByRole('button', { name: 'Escribir', exact: true }).click();
  await page.getByLabel('Tu nombre').fill('Ana Ruiz');
  await page.getByRole('button', { name: /Crear mi firma/ }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Descargar PNG/ }).click()]);
  expect(dl.suggestedFilename()).toBe('mi-firma.png');
});

test('firmar en pantalla completa y la firma se recorta al volver', async ({ page }) => {
  await page.goto('/crear-firma');
  await ready(page);
  await page.getByRole('button', { name: /Ampliar/ }).click();
  const pad = page.locator('.pad--full');
  await expect(pad).toBeVisible();
  const box = await pad.locator('.pad-canvas').boundingBox();
  const vp = page.viewportSize();
  expect(box.width).toBeGreaterThan(vp.width * 0.95); // ocupa todo el ancho
  await page.mouse.move(box.x + 40, box.y + box.height * 0.5);
  await page.mouse.down();
  for (let i = 0; i < 25; i++) await page.mouse.move(box.x + 40 + i * ((box.width - 80) / 25), box.y + box.height * (0.5 + Math.sin(i / 2) * 0.2));
  await page.mouse.up();
  await page.getByRole('button', { name: 'Listo' }).click();
  await expect(page.locator('.pad--full')).toHaveCount(0);
  // la firma sigue en el lienzo normal, completa y dentro de sus bordes
  const ink = await page.evaluate(() => {
    const c = document.querySelector('.pad-canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let minY = 1e9, maxY = -1, minX = 1e9, maxX = -1;
    for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) if (d[(y * c.width + x) * 4 + 3] > 10) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
    return { minX, maxX, minY, maxY, w: c.width, h: c.height };
  });
  expect(ink.maxY).toBeGreaterThan(0);
  expect(ink.minY).toBeGreaterThan(0);
  expect(ink.maxY).toBeLessThan(ink.h - 1);
  expect(ink.minX).toBeGreaterThan(0);
  expect(ink.maxX).toBeLessThan(ink.w - 1);
  await page.getByRole('button', { name: /Crear mi firma/ }).click();
  await expect(page.getByRole('button', { name: /Descargar PNG|Guardar imagen/ })).toBeVisible();
});

test('/firmar sin documento muestra la navegación del celular', async ({ page }, info) => {
  await page.goto('/firmar');
  await ready(page);
  if (info.project.name === 'celular') await expect(page.locator('.bottom-nav')).toBeVisible();
  await page.locator('#fg-file').setInputFiles(fx('sample.pdf'));
  await expect(page.locator('.page')).toHaveCount(2, { timeout: 20_000 });
  await expect(page.locator('.bottom-nav')).toBeHidden(); // con documento abierto, el editor usa su propia barra
});

test('borrador: quita el trazo que tocas y «Deshacer» lo recupera', async ({ page }) => {
  await page.goto('/crear-firma');
  await ready(page);
  const cv = page.locator('.pad-canvas');
  const b = await cv.boundingBox();
  const inkPixels = () => page.evaluate(() => {
    const c = document.querySelector('.pad-canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 16) if (d[i] > 10) n++;
    return n;
  });
  const line = async (y) => {
    await page.mouse.move(b.x + 30, b.y + y);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(b.x + 30 + i * ((b.width - 60) / 12), b.y + y);
    await page.mouse.up();
  };
  await line(b.height * 0.3);
  await line(b.height * 0.7);
  const both = await inkPixels();
  await page.getByRole('radio', { name: 'Borrador' }).click();
  await expect(page.getByRole('radio', { name: 'Borrador' })).toHaveAttribute('aria-checked', 'true');
  // pasar el borrador por el primer trazo
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 5, b.y + b.height * 0.3);
  await page.mouse.up();
  await page.mouse.move(b.x - 20, b.y - 20); // salir para ocultar el indicador
  const one = await inkPixels();
  expect(one).toBeLessThan(both * 0.65);
  expect(one).toBeGreaterThan(both * 0.35);
  await page.getByRole('button', { name: /Deshacer/ }).first().click();
  await expect.poll(inkPixels).toBeGreaterThan(both * 0.9);
  // elegir una punta vuelve al modo dibujo
  await page.getByRole('radio', { name: 'Pluma' }).click();
  await expect(page.getByRole('radio', { name: 'Borrador' })).toHaveAttribute('aria-checked', 'false');
});

test('Crear mi firma: el botón pasa a «Descargar PNG» y cualquier cambio lo devuelve a «Crear mi firma»', async ({ page }) => {
  await page.goto('/crear-firma');
  await ready(page);
  await page.getByRole('button', { name: 'Escribir', exact: true }).click();
  await page.getByLabel('Tu nombre').fill('Ana Ruiz');
  await page.getByRole('button', { name: /Crear mi firma/ }).click();
  await expect(page.getByRole('button', { name: /Crear mi firma/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Descargar PNG/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Usarla en un documento/ })).toBeVisible();
  await expect(page.locator('.result-box')).toHaveCount(0); // sin vista previa repetida
  // cambiar el color invalida la firma creada
  await page.getByRole('radio', { name: /Tinta azul/ }).click();
  await expect(page.getByRole('button', { name: /Crear mi firma/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Descargar PNG/ })).toHaveCount(0);
  // y escribir otra cosa también
  await page.getByRole('button', { name: /Crear mi firma/ }).click();
  await page.getByLabel('Tu nombre').fill('Ana R.');
  await expect(page.getByRole('button', { name: /Crear mi firma/ })).toBeVisible();
});

test('celular: deslizar el dedo sobre la firma mientras haces scroll no dibuja; centrada sí', async ({ page }, info) => {
  test.skip(!['celular', 'iphone'].includes(info.project.name), 'solo pantallas táctiles');
  await page.goto('/crear-firma');
  await ready(page);
  const pad = page.locator('.pad');
  const swipe = (dy) => page.evaluate((dy) => {
    const c = document.querySelector('.pad-canvas');
    const r = c.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const ev = (type, yy) => c.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: x, clientY: yy, bubbles: true, cancelable: true, button: 0, buttons: 1 }));
    ev('pointerdown', y);
    for (let i = 1; i <= 8; i++) ev('pointermove', y + (dy * i) / 8);
    ev('pointerup', y + dy);
  }, dy);
  const ink = () => page.evaluate(() => {
    const c = document.querySelector('.pad-canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 16) if (d[i] > 10) n++;
    return n;
  });
  // Al cargar, el recuadro queda abajo (no centrado): bloqueado
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(pad).toHaveClass(/pad--locked/);
  await expect(page.locator('.pad-lock')).toBeVisible();
  await swipe(-120);
  expect(await ink()).toBe(0);
  // Un toque corto lo centra y lo habilita
  await page.evaluate(() => {
    const c = document.querySelector('.pad-canvas');
    const r = c.getBoundingClientRect();
    const o = { pointerType: 'touch', pointerId: 8, isPrimary: true, clientX: r.left + 40, clientY: r.top + 40, bubbles: true, cancelable: true, button: 0 };
    c.dispatchEvent(new PointerEvent('pointerdown', o));
    c.dispatchEvent(new PointerEvent('pointerup', o));
  });
  await expect(pad).toHaveClass(/pad--armed/);
  await page.waitForTimeout(700); // termina el scroll suave
  await expect(pad).toHaveClass(/pad--armed/);
  await swipe(60);
  await expect.poll(ink).toBeGreaterThan(0);
  // Si vuelves arriba, se bloquea de nuevo
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(pad).toHaveClass(/pad--locked/);
});
