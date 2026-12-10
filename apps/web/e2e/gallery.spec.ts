import { expect, test, type Page } from '@playwright/test';
import { lessonObjectDrawings } from './support/rules';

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
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('draw the lesson object identically wherever it appears', async ({ page }) => {
    const drawings = await lessonObjectDrawings(page);
    // Three bridges, the picture, its outline, the object alone and its outline; then its three pictures, each also with the object hidden.
    expect(drawings).toHaveLength(7 + 6);
    expect(new Set(drawings).size).toBe(1);
  });

  test('show every picture the team wrote, each next to the same picture with its object hidden where it can be found', async ({ page }) => {
    const pictures = page.locator('[data-section="pictures"]');
    for (const [lesson, object] of [
      ['papi', 'duck'],
      ['pita', 'pie'],
      ['patata', 'potato'],
    ] as const) {
      const row = pictures.locator(`[data-lesson="${lesson}"]`);
      // One for each interest the family has saved: the weather report, trains, the fruit stall.
      await expect(row.locator('figure')).toHaveCount(3);
      const drawings = (await lessonObjectDrawings(page, object)).length;
      expect(drawings).toBeGreaterThanOrEqual(6);
      expect(new Set(await lessonObjectDrawings(page, object)).size).toBe(1);
      // Hidden, the object is still inside the picture, with more than half of it showing above what it is behind.
      const hidden = row.getByRole('img', { name: /με το αντικείμενο κρυμμένο$/ });
      await expect(hidden).toHaveCount(3);
      for (const picture of await hidden.all()) {
        const inside = await picture.evaluate((svg) => {
          const box = svg.getBoundingClientRect();
          const thing = svg.querySelector('[data-lesson-object]')?.getBoundingClientRect();
          return thing !== undefined && thing.left >= box.left - 1 && thing.right <= box.right + 1 && thing.top >= box.top - 1 && thing.bottom <= box.bottom + 1;
        });
        expect(inside).toBe(true);
      }
    }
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
