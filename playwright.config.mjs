import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4401', locale: 'es-CO', acceptDownloads: true },
  webServer: { command: 'node server/index.mjs', url: 'http://localhost:4401/api/health', env: { PORT: '4401', RATE_MAX: '5000' }, reuseExistingServer: false },
  projects: [
    { name: 'computador', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 }, hasTouch: true } },
    { name: 'celular', use: { ...devices['Pixel 7'] } },
  ],
});
