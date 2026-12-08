import { test, expect } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ready } from './helpers.mjs';

const fx = (n) => fileURLToPath(new URL(`../fixtures/${n}`, import.meta.url));

async function openFile(page, name) {
  await page.goto('/firmar');
  await ready(page);
  await page.locator('#fg-file').setInputFiles(fx(name));
}

async function addTypedSignature(page) {
  await page.locator('.tool--main:visible').first().click();
  const sheet = page.locator('dialog.sheet[open]');
  await expect(sheet).toBeVisible();
  await sheet.getByRole('tab', { name: /Escribir/ }).click();
  await sheet.getByLabel('Tu nombre completo').fill('María González');
  await sheet.getByRole('button', { name: /Usar firma/ }).click();
  await expect(page.locator('.place-hint')).toBeVisible();
}

test('firma un PDF de punta a punta y descarga un PDF válido', async ({ page }) => {
  await openFile(page, 'sample.pdf');
  await expect(page.locator('.page')).toHaveCount(2, { timeout: 20_000 });
  await expect(page.locator('.ed-name strong')).toHaveText('sample');
  await addTypedSignature(page);
  // colocar tocando la página 1
  const p1 = page.locator('.page').first();
  const b = await p1.boundingBox();
  await page.mouse.click(b.x + b.width * 0.3, b.y + Math.min(b.height * 0.5, 300));
  await expect(page.locator('.placed')).toHaveCount(1);
  // fecha con colocación rápida
  await page.locator('button.tool:visible', { hasText: 'Fecha' }).first().click();
  await page.getByRole('button', { name: 'Ponerlo aquí' }).click();
  await expect(page.locator('.placed')).toHaveCount(2);
  // deshacer / rehacer con teclado
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await expect(page.locator('.placed')).toHaveCount(1);
  await page.keyboard.press('Control+y');
  await expect(page.locator('.placed')).toHaveCount(2);
  // descargar con constancia
  await page.getByRole('button', { name: /Descargar/ }).first().click();
  const sheet = page.locator('dialog.sheet[open]');
  await sheet.getByText('Agregar hoja de constancia').click();
  await sheet.getByLabel('Tu nombre (aparecerá en la constancia)').fill('María González');
  const [dl] = await Promise.all([page.waitForEvent('download'), sheet.getByRole('button', { name: /Descargar PDF firmado/ }).click()]);
  expect(dl.suggestedFilename()).toBe('sample-firmado.pdf');
  const bytes = readFileSync(await dl.path());
  const doc = await PDFDocument.load(bytes);
  expect(doc.getPageCount()).toBe(3); // 2 + constancia
  expect(bytes.length).toBeGreaterThan(readFileSync(fx('sample.pdf')).length);
  await expect(sheet.getByText('¡Documento firmado!')).toBeVisible();
});

test('mover un elemento con el teclado y borrarlo', async ({ page }) => {
  await openFile(page, 'sample.pdf');
  await expect(page.locator('.page')).toHaveCount(2, { timeout: 20_000 });
  await addTypedSignature(page);
  await page.getByRole('button', { name: 'Ponerlo aquí' }).click();
  const item = page.locator('.placed').first();
  const before = await item.boundingBox();
  await item.focus();
  await page.keyboard.press('Shift+ArrowRight');
  const after = await item.boundingBox();
  expect(after.x).toBeGreaterThan(before.x);
  await page.keyboard.press('Delete');
  await expect(page.locator('.placed')).toHaveCount(0);
});

test('abre un Word (.docx) convirtiéndolo a PDF', async ({ page }) => {
  await openFile(page, 'sample.docx');
  await expect(page.locator('.page')).toHaveCount(1, { timeout: 30_000 });
});

test('abre una imagen', async ({ page }) => {
  await openFile(page, 'sample.png');
  await expect(page.locator('.page')).toHaveCount(1, { timeout: 20_000 });
});

test('rechaza archivos falsos con mensaje claro', async ({ page }) => {
  await openFile(page, 'fake.pdf');
  await expect(page.getByRole('alert')).toContainText('No reconocemos');
  await page.locator('#fg-file').setInputFiles(fx('old.doc'));
  await expect(page.getByRole('alert')).toContainText('.doc');
  await page.locator('#fg-file').setInputFiles(fx('truncated.pdf'));
  await expect(page.getByRole('alert')).toContainText(/No pudimos abrir/);
});

test('la firma dibujada se guarda y se reutiliza', async ({ page }) => {
  await openFile(page, 'sample.pdf');
  await expect(page.locator('.page')).toHaveCount(2, { timeout: 20_000 });
  await page.locator('.tool--main:visible').first().click();
  const sheet = page.locator('dialog.sheet[open]');
  const pad = sheet.locator('.pad-canvas');
  const b = await pad.boundingBox();
  await page.mouse.move(b.x + 30, b.y + b.height * 0.6);
  await page.mouse.down();
  for (let i = 0; i < 20; i++) await page.mouse.move(b.x + 30 + i * 12, b.y + b.height * (0.6 + Math.sin(i) * 0.2));
  await page.mouse.up();
  await sheet.getByRole('button', { name: /Usar firma/ }).click();
  await page.getByRole('button', { name: 'Ponerlo aquí' }).click();
  await expect(page.locator('.placed img')).toHaveCount(1);
  // reabrir: aparece la pestaña de guardadas
  await page.locator('.tool--main:visible').first().click();
  await expect(page.locator('dialog.sheet[open]').getByRole('tab', { name: /Guardadas/ })).toHaveAttribute('aria-selected', 'true');
});
