import { expect, test } from '@playwright/test';
import { board, goButton, kept, listen, open, walkTo } from './support/lesson';

/** A lesson that is on the tablet needs no connection: not to open, not to play, not to resume. */
test.describe('without a connection', () => {
  test('the app opens, the lesson plays and resumes, and nothing it needs is missing', async ({ page, context }) => {
    test.slow();
    await listen(page);
    await open(page);
    // The first visit puts the app on the device; from the next opening on, it is served from there.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });

    await context.setOffline(true);
    const failed: string[] = [];
    page.on('requestfailed', (request) => failed.push(request.url()));
    page.on('response', (response) => {
      if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
    });

    await page.reload();
    await expect(board(page, 'start')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.fonts.check('700 28px "Manrope Variable"', 'Γράψε'))).toBe(true);

    await walkTo(page, 'join');
    await expect.poll(async () => JSON.stringify((await kept(page))?.value)).toContain('join');
    await page.reload();
    await expect(board(page, 'join')).toBeVisible();
    await walkTo(page, 'write-trace');
    await expect(goButton(page)).toHaveCount(0);
    // And on to the far bank: making, reading, playing and showing need no connection either.
    await walkTo(page, 'end');

    // The parent's pages are on the device too.
    await page.goto('/gonios/paidi');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Το παιδί');
    expect(failed).toEqual([]);
  });

  test('can be put on the home screen: it has a name, a colour and icons of its own', async ({ page, request }) => {
    await page.goto('/');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBeTruthy();
    const manifest = (await (await request.get(href ?? '')).json()) as { name: string; lang: string; display: string; start_url: string; icons: { src: string; sizes: string; purpose?: string }[] };
    expect(manifest).toMatchObject({ name: 'Μικρές Γέφυρες', lang: 'el', display: 'standalone', start_url: '/' });
    expect(manifest.icons.map((icon) => `${icon.sizes} ${icon.purpose ?? 'any'}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
    for (const icon of manifest.icons) expect((await request.get(icon.src)).headers()['content-type']).toBe('image/png');
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/icons/apple-touch-icon.png');
  });
});
