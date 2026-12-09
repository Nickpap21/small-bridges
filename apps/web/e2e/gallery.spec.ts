import { expect, test, type Page } from '@playwright/test';

/** What is running right now, as the browser sees it. */
function runningAnimations(page: Page) {
  return page.evaluate(() =>
    document.getAnimations().map((animation) => {
      const timing = animation.effect?.getComputedTiming();
      return { iterations: timing?.iterations, duration: timing?.duration };
    }),
  );
}

test.describe('the materials', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/gallery');
  });

  test('draw the lesson object identically wherever it appears', async ({ page }) => {
    const drawings = await page.evaluate(() =>
      [...document.querySelectorAll('[data-lesson-object="duck"]')].map((group) =>
        [...group.children]
          .map((shape) =>
            [shape.tagName, ...['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height'].map((name) => shape.getAttribute(name) ?? '')].join(' '),
          )
          .join('|'),
      ),
    );
    // Three bridges, the picture, its outline, the object alone and its outline.
    expect(drawings).toHaveLength(7);
    expect(new Set(drawings).size).toBe(1);
  });

  test('show the bridge at the start, in the middle of a stage, and at the end', async ({ page }) => {
    const bridges = page.getByRole('list', { name: 'Η σειρά του μαθήματος' });
    await expect(bridges).toHaveCount(3);
    await expect(bridges.nth(0).locator('[aria-current="step"]')).toHaveText('Το παπί είναι εδώ');
    const middle = bridges.nth(1);
    await expect(middle.locator('li[data-state="crossed"]')).toHaveText(['Βλέπω', 'Ακούω']);
    await expect(middle.locator('[aria-current="step"]')).toContainText('Λύνω');
    await expect(middle.locator('[aria-current="step"]')).toContainText('Βήμα 2 από 3');
    await expect(bridges.nth(2).locator('li[data-state="crossed"]')).toHaveCount(8);
    await expect(bridges.nth(2).locator('[aria-current="step"]')).toHaveText('Το παπί έφτασε απέναντι');
  });

  test('set lesson words in the school letters, and words with undrawn letters in the fallback typeface', async ({ page }) => {
    const letters = page.locator('[data-section="letters"]');
    for (const word of ['παπί', 'πίτα', 'πανί']) {
      await expect(letters.getByText(word, { exact: true }).locator('xpath=preceding-sibling::*[@data-school-letters]')).toHaveCount(1);
    }
    const fallback = letters.getByText('ομπρέλα', { exact: true });
    await expect(fallback).toBeVisible();
    expect(await fallback.evaluate((element) => getComputedStyle(element).fontFamily)).toContain('Didact Gothic');
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.fonts.check('400 40px "Didact Gothic"', 'ομπρέλα'))).toBe(true);
  });

  test('move a pressed card slowly and once at "calm"', async ({ page }) => {
    const cards = page.getByRole('group', { name: 'Κάρτες για δοκιμή' });
    await cards.getByRole('button', { name: 'πα' }).click();
    const running = await runningAnimations(page);
    expect(running.length).toBeGreaterThan(0);
    for (const animation of running) {
      expect(animation.iterations).toBe(1);
      expect(animation.duration).toBeGreaterThanOrEqual(300);
    }
    await expect(cards.getByRole('button', { name: 'πα' })).toHaveAttribute('data-state', 'lit');
    await expect.poll(async () => (await runningAnimations(page)).length).toBe(0);
  });

  test('move nothing at all at "still"', async ({ page }) => {
    await page.getByRole('group', { name: 'ΚΙΝΗΣΗ' }).getByRole('button', { name: 'Ακίνητα' }).click();
    const cards = page.getByRole('group', { name: 'Κάρτες για δοκιμή' });
    await cards.getByRole('button', { name: 'πί' }).click();
    expect(await runningAnimations(page)).toEqual([]);
    await expect(cards.getByRole('button', { name: 'πί' })).toHaveAttribute('data-state', 'lit');
  });

  test('move nothing when the device asks for reduced motion, whatever the setting', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('group', { name: 'ΚΙΝΗΣΗ' }).getByRole('button', { name: 'Κανονικά' }).click();
    await page.getByRole('group', { name: 'Κάρτες για δοκιμή' }).getByRole('button', { name: 'πα' }).click();
    expect(await runningAnimations(page)).toEqual([]);
  });
});
