import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * The rules that hold on every page, checked on every page. A new route is
 * added to this list in the same change that adds the route.
 */
const PAGES = ['/', '/gallery', '/paidi', '/gonios', '/gonios/mathimata', '/gonios/paidi'];

for (const path of PAGES) {
  test.describe(`page ${path}`, () => {
    test('talks to no other server, and runs cleanly under the content policy', async ({ page, baseURL }) => {
      const elsewhere: string[] = [];
      const problems: string[] = [];
      page.on('request', (request) => {
        const url = request.url();
        if (!url.startsWith(`${baseURL}/`) && !url.startsWith('data:') && !url.startsWith('blob:')) elsewhere.push(url);
      });
      page.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text().slice(0, 200));
      });
      page.on('pageerror', (error) => problems.push(String(error)));
      const response = await page.goto(path, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      expect(response?.headers()['content-security-policy']).toContain("default-src 'self'");
      expect(elsewhere).toEqual([]);
      expect(problems).toEqual([]);
    });

    test('is in Greek and has no accessibility violations', async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('lang', 'el');
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });

    test('has nothing that moves by itself, and no left-side accent bars', async ({ page }) => {
      await page.goto(path, { waitUntil: 'networkidle' });
      const found = await page.evaluate(() => {
        const moving = document.getAnimations().length;
        const looping: string[] = [];
        const bars: string[] = [];
        for (const element of document.querySelectorAll<HTMLElement>('body *')) {
          const style = getComputedStyle(element);
          if (style.animationIterationCount.includes('infinite')) looping.push(element.className);
          const left = parseFloat(style.borderLeftWidth);
          const right = parseFloat(style.borderRightWidth);
          if (left > 0 && left !== right) bars.push(element.className);
          if (/inset\s+[1-9]\d*px\s+0px\s+0px/.test(style.boxShadow)) bars.push(element.className);
        }
        return { moving, looping, bars };
      });
      expect(found).toEqual({ moving: 0, looping: [], bars: [] });
    });

    test('fits the width of the screen', async ({ page }) => {
      await page.goto(path, { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });

    test('has buttons and links big enough for a finger', async ({ page }, testInfo) => {
      // The child's screens are for a tablet; on a phone they are only shown scaled down.
      test.skip(path === '/paidi' && testInfo.project.name === 'phone', 'the child side is used on a tablet');
      await page.goto(path, { waitUntil: 'networkidle' });
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, a[href]')]
          .map((element) => ({ name: element.innerText.trim() || element.getAttribute('aria-label'), box: element.getBoundingClientRect() }))
          .filter(({ box }) => box.width < 44 || box.height < 44)
          .map(({ name, box }) => `${name} ${Math.round(box.width)}×${Math.round(box.height)}`),
      );
      expect(small).toEqual([]);
    });
  });
}
