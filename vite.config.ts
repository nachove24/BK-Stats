import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { normalizarBase, rutaBase } from './src/pwa/basePath.ts';

export default defineConfig(({ mode }) => {
  const entorno = loadEnv(mode, process.cwd(), '');
  const base = normalizarBase(entorno.VITE_BASE);

  return {
    base,
    plugins: [
      react(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: [
          'favicon.ico',
          'bk-stats.svg',
          'apple-touch-icon-180x180.png',
        ],
        manifest: {
          name: 'BK Stats: estadísticas de básquet',
          short_name: 'BK Stats',
          description: 'Registro de estadísticas de básquet en vivo.',
          lang: 'es',
          start_url: './',
          scope: './',
          display: 'standalone',
          orientation: 'any',
          theme_color: '#0f172a',
          background_color: '#f1f5f9',
          icons: [
            {
              src: rutaBase(base, 'pwa-192x192.png'),
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: rutaBase(base, 'pwa-512x512.png'),
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: rutaBase(base, 'maskable-icon-512x512.png'),
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest}'],
        },
      }),
    ],
  };
});
