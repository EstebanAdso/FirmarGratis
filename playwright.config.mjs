import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: true,
  reporter: [['list']],
  // E2E_BASE_URL permite probar contra otro hosting (p. ej. `wrangler pages dev` o una URL de preview)
  // storage.json marca la tarjeta «Instalar app» como descartada para que no tape botones en las pruebas
  use: { baseURL: process.env.E2E_BASE_URL || 'http://localhost:4401', locale: 'es-CO', acceptDownloads: true, storageState: 'tests/e2e/storage.json' },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: 'node server/index.mjs', url: 'http://localhost:4401/api/health', env: { PORT: '4401', RATE_MAX: '5000' }, reuseExistingServer: false },
  projects: [
    // Computador con webcam simulada (prueba de escanear con la cámara)
    { name: 'computador', testIgnore: /iphone\.spec\.mjs/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, permissions: ['camera'], launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } } },
    { name: 'tablet', testIgnore: /iphone\.spec\.mjs/, use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 }, hasTouch: true } },
    { name: 'celular', testIgnore: /iphone\.spec\.mjs/, use: { ...devices['Pixel 7'] } },
    // Safari en iPhone (motor WebKit): páginas + flujos de guardar/compartir propios de iOS
    { name: 'iphone', use: { ...devices['iPhone 15'] }, testMatch: /(iphone|site|install|fields)\.spec\.mjs/ },
  ],
});
