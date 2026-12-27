import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'app',
  build: { outDir: '../dist', emptyOutDir: true },
  plugins: [react()],
  // "npm run interfaz": la API la pone "npm run dev" en otra terminal.
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
});
