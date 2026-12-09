import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** The content policy nginx sends in production, read from the same file. */
function contentPolicy(): string {
  const file = readFileSync(new URL('../../deploy/csp.conf', import.meta.url), 'utf8');
  const policy = /^set \$csp "(.+)";$/m.exec(file)?.[1];
  if (!policy) throw new Error('deploy/csp.conf has no `set $csp "...";` line');
  return policy;
}

export default defineConfig({
  plugins: [react()],
  build: {
    // Small files would otherwise be inlined as data: URLs, which the content policy refuses for fonts.
    assetsInlineLimit: 0,
  },
  server: { port: 5173, proxy: { '/api': { target: 'http://localhost:8787', rewrite: (path) => path.replace(/^\/api/, '') } } },
  // The built app is tested under the production policy.
  preview: { headers: { 'Content-Security-Policy': contentPolicy() } },
  test: { include: ['src/**/*.test.{ts,tsx}'], environment: 'node' },
});
