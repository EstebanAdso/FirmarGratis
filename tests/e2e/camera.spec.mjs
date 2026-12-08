// Escanear con la cámara del computador (webcam simulada por Chromium).
import { test, expect } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';
import { readFileSync } from 'node:fs';
import { ready } from './helpers.mjs';

test('computador: abre la webcam, toma varias páginas y crea el PDF', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'solo computador con webcam');
  await page.goto('/herramientas/escanear-documento');
  await ready(page);
  await page.getByRole('button', { name: /Tomar foto del documento/ }).click();
  const cam = page.locator('dialog.cam');
  await expect(cam).toBeVisible();
  await expect(cam.locator('.cam-guide')).toBeVisible({ timeout: 10_000 }); // cámara encendida
  await expect.poll(() => cam.locator('video').evaluate((v) => v.videoWidth)).toBeGreaterThan(0);
  const shutter = cam.getByRole('button', { name: 'Tomar foto' });
  await shutter.click();
  await expect(cam.locator('.cam-count')).toHaveText('1');
  await shutter.click();
  await expect(cam.locator('.cam-count')).toHaveText('2');
  await cam.getByRole('button', { name: /Listo/ }).click();
  await expect(cam).toBeHidden();
  // la cámara se apaga al cerrar
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('video')].every((v) => !v.srcObject || v.srcObject.getTracks().every((t) => t.readyState === 'ended')))).toBe(true);
  await expect(page.locator('.file-row')).toHaveCount(2);
  await page.getByRole('button', { name: /Crear PDF \(2 pág/ }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar PDF' }).click()]);
  expect((await PDFDocument.load(readFileSync(await dl.path()))).getPageCount()).toBe(2);
});

test('computador: si se niega el permiso explica cómo activarlo', async ({ browser }, info) => {
  test.skip(info.project.name !== 'computador', 'solo computador');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, storageState: 'tests/e2e/storage.json' });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' }));
  });
  await page.goto('/herramientas/escanear-documento');
  await ready(page);
  await page.getByRole('button', { name: /Tomar foto del documento/ }).click();
  await expect(page.locator('dialog.cam')).toContainText('No tenemos permiso para usar la cámara');
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
  await ctx.close();
});
