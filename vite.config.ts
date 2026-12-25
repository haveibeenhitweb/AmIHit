import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';

/** Link previews need a full address. The publishing workflow passes the real one. */
const site = (process.env.SITE_URL || 'https://haveibeenhitweb.github.io/AmIHit').replace(/\/?$/, '/');

export default defineConfig({
  base: './',
  plugins: [preact({ devToolsEnabled: false }), { name: 'site-url', transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', site) }],
  build: { target: 'es2023', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  test: { include: ['tests/**/*.test.ts'] },
});
