import { defineConfig } from 'vitest/config';

// Pruebas de lógica. Las de pantalla están en pruebas/ y las ejecuta Playwright.
export default defineConfig({ test: { include: ['{core,data,worker,app}/**/*.test.ts'] } });
