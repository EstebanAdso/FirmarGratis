// Espera a que todas las islas interactivas (Preact) estén hidratadas antes de interactuar.
export async function ready(page) {
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'), null, { timeout: 30_000 });
}
