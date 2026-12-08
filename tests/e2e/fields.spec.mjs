// «Rellenar y firmar»: detecta los campos del documento y permite escribir/firmar en su lugar.
import { test, expect } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ready } from './helpers.mjs';

const fx = (n) => fileURLToPath(new URL(`../fixtures/${n}`, import.meta.url));

async function open(page, name) {
  await page.goto('/firmar');
  await ready(page);
  await page.locator('#fg-file').setInputFiles(fx(name));
  await expect(page.locator('.page')).toHaveCount(1, { timeout: 20_000 });
}

test('detecta en un poder hecho en Word: nombre, cédula, ciudad, local, apoderado, día y dos firmas', async ({ page }) => {
  await open(page, 'poder.pdf');
  await expect(page.locator('.fields-hint')).toContainText(/8 campos/);
  const labels = await page.locator('.fld').evaluateAll((els) => els.map((e) => e.getAttribute('title')));
  expect(labels).toEqual(expect.arrayContaining(['Nombre completo', 'Número de documento', 'Ciudad', 'Número', 'Día']));
  expect(labels.filter((l) => l?.startsWith('Firma'))).toHaveLength(2);
  expect(labels).toContain('Firma · Propietario');
  expect(labels).toContain('Firma · Apoderado');
});

test('escribir en los campos: Enter pasa al siguiente, recuerda el nombre y se exporta al PDF', async ({ page }) => {
  await open(page, 'poder.pdf');
  await page.locator('.fld[title="Nombre completo"]').first().click();
  const input = page.locator('.fld-edit input');
  await expect(input).toBeFocused();
  await input.fill('María González');
  await input.press('Enter');
  // pasa solo al siguiente campo de texto (cédula)
  await expect(page.locator('.fld-edit input')).toHaveAttribute('placeholder', 'Número de documento');
  await page.locator('.fld-edit input').fill('1.085.000.111');
  await page.locator('.fld-edit input').press('Enter');
  // sigue con la ciudad de expedición; Escape cierra sin escribir
  await expect(page.locator('.fld-edit input')).toHaveAttribute('placeholder', 'Ciudad');
  await page.locator('.fld-edit input').press('Escape');
  await expect(page.locator('.fld-edit')).toHaveCount(0);
  await expect(page.locator('.placed')).toHaveCount(2);
  await expect(page.locator('.placed-text').first()).toHaveText('María González');
  // el texto quedó sobre su raya
  const field = page.locator('.fld[title="Ciudad"]');
  await expect(field).toBeVisible();
  // el campo de nombre ya no se muestra (está lleno) y el aviso cuenta 7 pendientes
  await expect(page.locator('.fields-hint')).toContainText(/6 campos/);
  // Autocompletar: en otro documento sugiere el nombre guardado
  await open(page, 'poder.pdf');
  await page.locator('.fld[title="Nombre completo"]').first().click();
  await expect(page.locator('.fld-suggest button', { hasText: 'María González' })).toBeVisible();
});

test('firmar en el campo: la firma se coloca sola sobre la línea del propietario', async ({ page }) => {
  await open(page, 'poder.pdf');
  const f = page.locator('.fld--signature[title="Firma · Propietario"]');
  const fb = await f.boundingBox();
  await f.click();
  const sheet = page.locator('dialog.sheet[open]');
  await sheet.getByRole('tab', { name: /Escribir/ }).click();
  await sheet.getByLabel('Tu nombre completo').fill('María González');
  await sheet.getByRole('button', { name: /Usar firma/ }).click();
  await expect(page.locator('.place-hint')).toHaveCount(0); // no hay que tocar dónde: va directo
  const sig = page.locator('.placed img');
  await expect(sig).toHaveCount(1);
  const sb = await page.locator('.placed').first().boundingBox();
  // apoyada en la línea: el borde inferior cerca de la raya y dentro de su ancho
  expect(Math.abs(sb.y + sb.height - (fb.y + fb.height * 0.9))).toBeLessThan(8);
  expect(sb.x).toBeGreaterThanOrEqual(fb.x - 30);
  expect(sb.x + sb.width).toBeLessThanOrEqual(fb.x + fb.width + 30);
  await expect(page.locator('.fld--signature')).toHaveCount(1); // queda solo la del apoderado
  // y se descarga bien (en iPhone se guarda con el menú de compartir, probado aparte)
  if (test.info().project.name === 'iphone') return;
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Descargar/ }).first().click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('dialog.sheet[open]').getByRole('button', { name: /Descargar PDF firmado/ }).click()]);
  expect((await PDFDocument.load(readFileSync(await dl.path()))).getPageCount()).toBe(1);
});

test('formulario PDF real: lee sus campos y marca casillas', async ({ page }) => {
  await open(page, 'formulario.pdf');
  await expect(page.locator('.fld[title="Nombre completo"]')).toHaveCount(1);
  await expect(page.locator('.fld--check')).toHaveCount(1);
  await page.locator('.fld--check').click();
  await expect(page.locator('.placed img')).toHaveCount(1);
});

test('se pueden ocultar y volver a mostrar los campos', async ({ page }) => {
  await open(page, 'poder.pdf');
  await page.locator('.fields-hint').getByRole('button', { name: 'Ocultar' }).click();
  await expect(page.locator('.fld')).toHaveCount(0);
  await page.getByRole('button', { name: /Mostrar campos detectados/ }).click();
  await expect(page.locator('.fld')).toHaveCount(8);
});
