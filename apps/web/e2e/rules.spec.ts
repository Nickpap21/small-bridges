import { expect, test } from '@playwright/test';
import { expectAccessible, expectFingerSized, expectFitsWidth, expectStillAndPlain, watch } from './support/rules';

/**
 * The rules that hold on every page, checked on every page. A new route is
 * added to this list in the same change that adds the route. The boards of
 * the lesson are all at `/paidi`; they are checked one by one in
 * lesson.spec.ts with the same checks.
 */
const PAGES = [
  '/',
  '/gallery',
  '/paidi',
  '/gonios',
  '/gonios/mathimata',
  '/gonios/mathimata/pita/endiaferon',
  // The class lesson comes with a picture the team checked, so these two pages open on a new device.
  '/gonios/mathimata/papi/proepiskopisi',
  '/gonios/mathimata/papi/etoimo',
  '/gonios/mathimata/papi/foni',
  '/gonios/mathimata/papi/fyllo',
  '/gonios/paidi',
  '/gonios/paidi/onoma',
  '/gonios/paidi/seira',
  '/gonios/paidi/foni',
  '/gonios/logariasmos',
  '/gonios/logariasmos/eikones',
  '/syskevi',
];

for (const path of PAGES) {
  test.describe(`page ${path}`, () => {
    test('talks to no other server, and runs cleanly under the content policy', async ({ page, baseURL }) => {
      const seen = watch(page, baseURL);
      const response = await page.goto(path, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      expect(response?.headers()['content-security-policy']).toContain("default-src 'self'");
      expect(seen.elsewhere).toEqual([]);
      expect(seen.problems).toEqual([]);
    });

    test('is in Greek and has no accessibility violations', async ({ page }) => {
      await page.goto(path);
      await expectAccessible(page);
    });

    test('has nothing that moves by itself, and no left-side accent bars', async ({ page }) => {
      await page.goto(path, { waitUntil: 'networkidle' });
      await expectStillAndPlain(page);
    });

    test('fits the width of the screen', async ({ page }) => {
      await page.goto(path, { waitUntil: 'networkidle' });
      await expectFitsWidth(page);
    });

    test('has buttons and links big enough for a finger', async ({ page }, testInfo) => {
      // The child's screens are for a tablet; on a phone they are only shown scaled down.
      test.skip(path === '/paidi' && testInfo.project.name === 'phone', 'the child side is used on a tablet');
      await page.goto(path, { waitUntil: 'networkidle' });
      await expectFingerSized(page);
    });
  });
}
