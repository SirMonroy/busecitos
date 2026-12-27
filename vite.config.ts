import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  root: 'app',
  worker: { format: 'es' }, // el del mapa (MapLibre)
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rolldownOptions: { input: ['app/index.html', 'app/privacidad.html', 'app/ayuda.html'] },
  },
  plugins: [
    react(),
    VitePWA({
      injectRegister: false, // lo registra app/estado/actualizar.ts
      workbox: {
        globPatterns: ['**/*.{html,js,css,woff2,svg,png}'],
        navigateFallbackDenylist: [/^\/(api|datos|assets)\//],
        clientsClaim: true, // desde la primera visita, sin esperar a recargar
        inlineWorkboxRuntime: true, // todo en sw.js...
        importScripts: ['/avisos-sw.js'], // ...menos las notificaciones
        globIgnores: ['datos/**', 'avisos-sw.js', 'insignia-96.png'], // el horario lo guarda app/estado/horario.ts
      },
      manifest: {
        id: '/',
        name: 'Busecitos',
        short_name: 'Busecitos',
        description: 'Los autobuses urbanos de Santiago de Compostela. App no oficial.',
        lang: 'es',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#FFFFFF',
        theme_color: '#FFFFFF',
        icons: [
          { src: '/icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  // "npm run interfaz": la API la pone "npm run dev" en otra terminal.
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
});
