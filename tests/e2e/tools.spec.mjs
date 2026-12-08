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
