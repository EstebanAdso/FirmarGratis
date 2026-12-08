// Capturas de revisión visual (no forman parte del build).
import { chromium, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';
const base = process.env.BASE || 'http://localhost:4401';
const out = (n) => fileURLToPath(new URL(`../docs/screens/${n}.png`, import.meta.url));
const fx = fileURLToPath(new URL('../tests/fixtures/sample.pdf', import.meta.url));
const b = await chromium.launch();
for (const [name, ctxOpts] of [['celular', devices['Pixel 7']], ['tablet', { viewport: { width: 820, height: 1180 }, hasTouch: true }], ['computador', { viewport: { width: 1440, height: 900 } }]]) {
  const ctx = await b.newContext({ ...ctxOpts, colorScheme: 'light' });
  const p = await ctx.newPage();
  await p.goto(base + '/');
  await p.waitForTimeout(3600);
  await p.screenshot({ path: out(`inicio-${name}`) });
  await p.screenshot({ path: out(`inicio-completo-${name}`), fullPage: true });
  await p.goto(base + '/firmar');
  await p.locator('#fg-file').setInputFiles(fx);
  await p.locator('.page').first().waitFor();
  await p.waitForTimeout(800);
  await p.locator('.tool--main:visible').first().click();
  await p.getByRole('tab', { name: /Escribir/ }).click();
  await p.getByLabel('Tu nombre completo').fill('María González');
  await p.waitForTimeout(500);
  await p.screenshot({ path: out(`firma-${name}`) });
  await p.getByRole('button', { name: /Usar firma/ }).click();
  await p.getByRole('button', { name: 'Ponerlo aquí' }).click();
  await p.waitForTimeout(500);
  await p.screenshot({ path: out(`editor-${name}`) });
  await ctx.close();
}
await b.close();
console.log('capturas en docs/screens');
