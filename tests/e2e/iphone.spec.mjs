// Comportamiento específico de iPhone (motor WebKit, como Safari en iOS).
import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { ready } from './helpers.mjs';

const fx = (n) => fileURLToPath(new URL(`../fixtures/${n}`, import.meta.url));

// Simula el menú de compartir de iOS y registra qué archivo se le entregó
async function mockShare(page) {
  await page.addInitScript(() => {
    window.__shared = [];
    navigator.canShare = (d) => !!d && Array.isArray(d.files) && d.files.length > 0;
    navigator.share = async (d) => {
      for (const f of d.files) window.__shared.push({ name: f.name, type: f.type, size: f.size });
    };
  });
}

test('Crear mi firma: en iPhone «Guardar imagen» abre el menú de compartir con un PNG', async ({ page }) => {
  await mockShare(page);
  await page.goto('/crear-firma');
  await ready(page);
  await page.getByRole('button', { name: 'Escribir', exact: true }).click();
  await page.getByLabel('Tu nombre').fill('Ana Ruiz');
  await page.getByRole('button', { name: /Crear mi firma/ }).click();
  await expect(page.getByText(/elige «Guardar imagen»/)).toBeVisible();
  await page.getByRole('button', { name: /Guardar imagen/ }).click();
  await expect.poll(() => page.evaluate(() => window.__shared)).toEqual([expect.objectContaining({ name: 'mi-firma.png', type: 'image/png' })]);
  expect((await page.evaluate(() => window.__shared))[0].size).toBeGreaterThan(500);
});

test('Crear mi firma: si iOS no ofrece compartir, descarga el archivo', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.canShare = undefined;
    navigator.share = undefined;
  });
  await page.goto('/crear-firma');
  await ready(page);
  await page.getByRole('button', { name: 'Escribir', exact: true }).click();
  await page.getByLabel('Tu nombre').fill('Ana Ruiz');
  await page.getByRole('button', { name: /Crear mi firma/ }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Guardar imagen/ }).click()]);
  expect(dl.suggestedFilename()).toBe('mi-firma.png');
});

test('Firmar PDF en iPhone: «Guardar o enviar PDF» entrega el PDF firmado al menú de compartir', async ({ page }) => {
  await mockShare(page);
  await page.goto('/firmar');
  await ready(page);
  await page.locator('#fg-file').setInputFiles(fx('sample.pdf'));
  await expect(page.locator('.page')).toHaveCount(2, { timeout: 20_000 });
  await page.locator('.tool--main:visible').first().click();
  const sheet = page.locator('dialog.sheet[open]');
  await sheet.getByRole('tab', { name: /Escribir/ }).click();
  await sheet.getByLabel('Tu nombre completo').fill('María González');
  await sheet.getByRole('button', { name: /Usar firma/ }).click();
  await page.getByRole('button', { name: 'Ponerlo aquí' }).click();
  await page.getByRole('button', { name: /Descargar/ }).first().click();
  let autoDownload = false;
  page.on('download', () => (autoDownload = true));
  await page.locator('dialog.sheet[open]').getByRole('button', { name: /Descargar PDF firmado/ }).click();
  await expect(page.getByText('¡Documento firmado!')).toBeVisible();
  expect(autoDownload).toBe(false); // en iPhone no se intenta una descarga que Safari ignoraría
  await page.getByRole('button', { name: /Guardar o enviar PDF/ }).click();
  await expect.poll(() => page.evaluate(() => window.__shared)).toEqual([expect.objectContaining({ name: 'sample-firmado.pdf', type: 'application/pdf' })]);
});
