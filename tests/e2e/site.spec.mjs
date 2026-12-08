import { test, expect } from '@playwright/test';

const PAGES = ['/', '/firmar', '/firmar-pdf', '/firmar-word', '/firmar-imagen', '/crear-firma', '/firmar-pdf-en-celular', '/herramientas', '/herramientas/unir-pdf', '/herramientas/imagen-a-pdf', '/herramientas/escanear-documento', '/herramientas/word-a-pdf', '/herramientas/organizar-pdf', '/firma-electronica-colombia', '/firma-electronica-vs-firma-digital', '/privacidad', '/terminos'];

test.describe('todas las páginas', () => {
  for (const path of PAGES) {
    test(`${path}: carga sin errores, sin scroll horizontal, SEO básico`, async ({ page }) => {
      const errors = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      page.on('pageerror', (e) => errors.push(e.message));
      const res = await page.goto(path);
      expect(res.status()).toBe(200);
      await page.waitForLoadState('networkidle');
      expect(errors, errors.join('\n')).toEqual([]);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, 'scroll horizontal').toBeLessThanOrEqual(0);
      await expect(page.locator('h1')).toHaveCount(1);
      const desc = await page.locator('meta[name=description]').getAttribute('content');
      expect(desc.length).toBeGreaterThan(50);
      expect(desc.length).toBeLessThanOrEqual(170);
      // La canónica debe ser exactamente la URL limpia (sin .html), igual que og:url
      const expected = 'https://firmargratis.com' + (path === '/' ? '/' : path);
      expect(await page.locator('link[rel=canonical]').getAttribute('href')).toBe(expected);
      expect(await page.locator('meta[property="og:url"]').getAttribute('content')).toBe(expected);
      expect(await page.title()).toMatch(/FirmarGratis/);
    });
  }
});

test('el menú cambia según el tamaño de pantalla', async ({ page }, info) => {
  await page.goto('/');
  const desk = page.locator('.nav-desktop');
  const compact = page.locator('.nav-compact');
  const bottom = page.locator('.bottom-nav');
  if (info.project.name === 'computador') {
    await expect(desk).toBeVisible();
    await expect(compact).toBeHidden();
    await expect(bottom).toBeHidden();
    await page.locator('.nav-desktop summary').first().click();
    await expect(page.locator('.dropdown-panel').first()).toBeVisible();
  } else if (info.project.name === 'tablet') {
    await expect(desk).toBeHidden();
    await expect(compact).toBeVisible();
    await expect(bottom).toBeHidden();
    await page.getByRole('button', { name: 'Abrir menú' }).click();
    await expect(page.locator('#menu-sheet')).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar menú' }).click();
    await expect(page.locator('#menu-sheet')).toBeHidden();
  } else {
    await expect(desk).toBeHidden();
    await expect(compact).toBeHidden();
    await expect(bottom).toBeVisible();
    const box = await bottom.boundingBox();
    expect(box.y + box.height).toBeGreaterThan(page.viewportSize().height - 2); // pegada abajo
    for (const a of await bottom.locator('a').all()) expect((await a.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
});

test('404 propia', async ({ page }) => {
  const r = await page.goto('/no-existe');
  expect(r.status()).toBe(404);
  await expect(page.locator('h1')).toContainText('No encontramos');
});

test('celular: «Herramientas» (4.ª opción) abre el panel desde abajo con todas las herramientas', async ({ page }, info) => {
  test.skip(!['celular', 'iphone'].includes(info.project.name), 'solo en celular');
  await page.goto('/');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  const items = page.locator('.bottom-nav a');
  await expect(items).toHaveText(['Inicio', 'Firmar', 'Mi firma', 'Herramientas']);
  await items.nth(3).click();
  const sheet = page.locator('#tools-sheet');
  await expect(sheet).toBeVisible();
  await expect(page).toHaveURL(/\/$/); // no navegó: abrió el panel
  const links = sheet.locator('.ts-list a');
  await expect(links).toHaveCount(9);
  // ocupa todo el ancho y cada opción es fácil de tocar
  const box = await sheet.locator('.ts-inner').boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(page.viewportSize().width - 1);
  for (const a of await links.all()) expect((await a.boundingBox()).height).toBeGreaterThanOrEqual(56);
  // se cierra con la X
  await sheet.getByRole('button', { name: 'Cerrar herramientas' }).click();
  await expect(sheet).toBeHidden();
  // y al elegir una herramienta navega a ella
  await items.nth(3).click();
  await sheet.getByRole('link', { name: 'Unir PDF' }).click();
  await expect(page).toHaveURL(/\/herramientas\/unir-pdf$/);
});
