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
  await expect(page.locator('.result-box img')).toBeVisible();
});

test('/firmar sin documento muestra la navegación del celular', async ({ page }, info) => {
  await page.goto('/firmar');
  await ready(page);
  if (info.project.name === 'celular') await expect(page.locator('.bottom-nav')).toBeVisible();
  await page.locator('#fg-file').setInputFiles(fx('sample.pdf'));
  await expect(page.locator('.page')).toHaveCount(2, { timeout: 20_000 });
  await expect(page.locator('.bottom-nav')).toBeHidden(); // con documento abierto, el editor usa su propia barra
});
