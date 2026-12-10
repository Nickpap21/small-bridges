import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import el from './src/i18n/locales/el.json' with { type: 'json' };

/** The content policy nginx sends in production, read from the same file. */
function contentPolicy(): string {
  const file = readFileSync(new URL('../../deploy/csp.conf', import.meta.url), 'utf8');
  const policy = /^set \$csp "(.+)";$/m.exec(file)?.[1];
  if (!policy) throw new Error('deploy/csp.conf has no `set $csp "...";` line');
  return policy;
}

/** `/api` goes to the API with the prefix taken off, as nginx does in production. */
function apiAt(target: string) {
  return { '/api': { target, rewrite: (path: string) => path.replace(/^\/api/, '') } };
}

export default defineConfig({
  plugins: [
    react(),
    // The app's name is interface text like any other, so index.html takes it from the translation file.
    {
      name: 'app-name',
      transformIndexHtml: (html: string) => html.replaceAll('%APP_NAME%', el.app.name).replaceAll('%APP_SHORT_NAME%', el.app.shortName),
    },
    // Makes the app installable and keeps every file it needs on the device, so a lesson runs with no connection.
    VitePWA({
      // A new version takes over the next time the app is opened. It never reloads a page the child is on.
      registerType: 'autoUpdate',
      // Registered from a file of our own, because the content policy forbids inline scripts.
      injectRegister: 'script-defer',
      includeAssets: ['icon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: el.app.name,
        short_name: el.app.shortName,
        description: el.app.description,
        lang: 'el',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#E7DCC9',
        theme_color: '#E7DCC9',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Code, styles, pictures, and the Greek and Latin parts of the two typefaces. Other scripts' font files stay on the server.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}', 'assets/*-{greek,latin}-*.woff2'],
        // Every address of the app is the same page; the API is never answered from the device.
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    // Small files would otherwise be inlined as data: URLs, which the content policy refuses for fonts.
    assetsInlineLimit: 0,
    // One file on purpose: it is kept whole on the device, and there is no part that could be missing offline.
    chunkSizeWarningLimit: 800,
  },
  server: { port: 5173, proxy: apiAt('http://localhost:8787') },
  // The built app is tested under the production policy, with the API the end-to-end tests start beside it.
  preview: { headers: { 'Content-Security-Policy': contentPolicy() }, proxy: apiAt('http://127.0.0.1:8788') },
  test: { include: ['src/**/*.test.{ts,tsx}'], environment: 'node' },
});
