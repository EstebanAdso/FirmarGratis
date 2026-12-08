// Instalar la app: guía en iPhone, aviso nativo en Android, accesos en portada y panel de herramientas.
import { test, expect } from '@playwright/test';
import { ready } from './helpers.mjs';

const fresh = async (page) => {
  await page.addInitScript(() => localStorage.removeItem('fg.install.dismissed'));
  await page.clock.install();
};

test('iPhone: la tarjeta aparece y abre la guía «Compartir → Agregar a inicio»', async ({ page }, info) => {
  test.skip(info.project.name !== 'iphone', 'solo iPhone');
  await fresh(page);
  await page.goto('/');
  await ready(page);
  const card = page.locator('#ip-card');
  await expect(card).toBeHidden();
  await page.clock.fastForward(6000);
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Instalar' }).click();
  const guide = page.locator('#ip-guide');
  await expect(guide).toBeVisible();
  await expect(guide.getByText('Agregar a inicio', { exact: true })).toBeVisible();
  await expect(guide.getByText('Instalar aplicación')).toBeHidden(); // pasos de Android ocultos
  await guide.getByRole('button', { name: 'Entendido' }).click();
  await expect(guide).toBeHidden();
});

test('iPhone: cerrar la tarjeta la oculta y no vuelve en la siguiente visita', async ({ page }, info) => {
  test.skip(info.project.name !== 'iphone', 'solo iPhone');
  await fresh(page);
  await page.goto('/');
  await ready(page);
  await page.clock.fastForward(6000);
  await page.getByRole('button', { name: 'No mostrar por ahora' }).click();
  await expect(page.locator('#ip-card')).toBeHidden();
  await page.evaluate(() => localStorage.getItem('fg.install.dismissed')).then((v) => expect(Number(v)).toBeGreaterThan(0));
});

test('Android: usa el aviso nativo de instalación del navegador', async ({ page }, info) => {
  test.skip(info.project.name !== 'celular', 'solo Android');
  await fresh(page);
  await page.goto('/');
  await ready(page);
  // Simula que Chrome ofrece instalar
  await page.evaluate(() => {
    const ev = new Event('beforeinstallprompt', { cancelable: true });
    ev.prompt = async () => { window.__prompted = true; };
    ev.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(ev);
  });
  await page.clock.fastForward(6000);
  await page.locator('#ip-card').getByRole('button', { name: 'Instalar' }).click();
  await expect.poll(() => page.evaluate(() => window.__prompted === true)).toBe(true);
  await expect(page.locator('#ip-guide')).toBeHidden();
});

test('panel de herramientas: «Instalar la app» abre la guía cuando no hay aviso nativo', async ({ page }, info) => {
  test.skip(!['celular', 'iphone'].includes(info.project.name), 'solo celular');
  await page.goto('/');
  await ready(page);
  await page.locator('.bottom-nav a').nth(3).click();
  await page.locator('#tools-sheet').getByText('Instalar la app').click();
  await expect(page.locator('#tools-sheet')).toBeHidden();
  await expect(page.locator('#ip-guide')).toBeVisible();
});

test('portada: el botón de la sección verde está visible y abre la guía', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  const btn = page.locator('.install').getByRole('button', { name: /Instalar FirmarGratis/ });
  await btn.scrollIntoViewIfNeeded();
  await expect(btn).toBeVisible();
  await btn.click();
  await expect(page.locator('#ip-guide')).toBeVisible();
});

test('la tarjeta de instalar no tapa el final de la página', async ({ page }, info) => {
  test.skip(info.project.name !== 'iphone', 'solo iPhone');
  await fresh(page);
  await page.goto('/');
  await ready(page);
  await page.clock.fastForward(6000);
  const card = page.locator('#ip-card');
  await expect(card).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(300);
  // El último texto del footer queda por encima de la tarjeta
  const legal = await page.locator('.footer-legal').boundingBox();
  const c = await card.boundingBox();
  expect(legal.y + legal.height).toBeLessThanOrEqual(c.y + 1);
  // Al cerrarla, el espacio extra desaparece
  await page.getByRole('button', { name: 'No mostrar por ahora' }).click();
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ip-space'))).toBe('');
});
