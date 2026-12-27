import { defineConfig } from '@playwright/test';

const PUERTO = Number(process.env.PUERTO ?? 4173);

export default defineConfig({
  testDir: 'pruebas',
  testMatch: '*.spec.ts',
  outputDir: 'node_modules/.cache/pruebas',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    // El navegador ya instalado, para no descargar otro: Edge en Windows, Chrome en GitHub y, en la nube de
    // Claude, el que diga CHROME_PATH.
    ...(process.env.CHROME_PATH ? { launchOptions: { executablePath: process.env.CHROME_PATH } } : { channel: process.platform === 'win32' ? 'msedge' : 'chrome' }),
    viewport: { width: 390, height: 844 },
    locale: 'es-ES',
    timezoneId: 'America/New_York', // a propósito: la app debe dar la hora de Santiago igualmente
    serviceWorkers: 'block', // salvo en las pruebas sin conexión
    screenshot: 'only-on-failure',
  },
  webServer: { command: `node node_modules/vite/bin/vite.js preview --port ${PUERTO} --strictPort`, url: `http://localhost:${PUERTO}`, reuseExistingServer: false },
});
