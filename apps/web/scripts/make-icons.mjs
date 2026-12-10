// Draws the home-screen icons from public/icon.svg. Run with `node scripts/make-icons.mjs`
// after changing the icon; the PNG files it writes are committed.
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const here = new URL('..', import.meta.url);
const svg = readFileSync(new URL('public/icon.svg', here), 'utf8');
// Without the rounded corners, and smaller on a full background: the phone cuts its own shape out of a "maskable" icon.
const drawing = svg.replace(/<svg[^>]*>/, '').replace('</svg>', '').replace(/<rect width="64" height="64" rx="14"[^>]*\/>/, '');
const full = (scale) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#E7DCC9"/><g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${drawing}</g></svg>`;

const icons = [
  { file: 'icon-192.png', size: 192, markup: svg },
  { file: 'icon-512.png', size: 512, markup: svg },
  { file: 'maskable-512.png', size: 512, markup: full(0.72) },
  { file: 'apple-touch-icon.png', size: 180, markup: full(0.86) },
];

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
for (const { file, size, markup } of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${markup}`);
  await page.screenshot({ path: new URL(`public/icons/${file}`, here).pathname, omitBackground: true });
  await page.close();
}
await browser.close();
