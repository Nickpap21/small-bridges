import { expect, test } from '@playwright/test';

/** Board G-P00, the first thing the child sees. */
test.describe('the start of a lesson', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/paidi');
  });

  test('greets the child and shows what the lesson is about', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Γεια σου, Γιάννη!');
    await expect(page.getByRole('main').getByText('παπί', { exact: true })).toBeVisible();
    await expect(page.getByText('Γιάννης', { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Η εικόνα του μαθήματος είναι ακόμα κλειστή' })).toBeVisible();
  });

  test('shows the eight stages as a bridge, in order, with the lesson object at the start', async ({ page }) => {
    const bridge = page.getByRole('list', { name: 'Η σειρά του μαθήματος' });
    await expect(bridge.locator('li[data-state]')).toHaveText(['Βλέπω', 'Ακούω', 'Λύνω', 'Γράφω', 'Φτιάχνω', 'Διαβάζω', 'Παίζω', 'Δείχνω']);
    await expect(bridge.locator('li[data-state="ahead"]')).toHaveCount(8);
    await expect(bridge.locator('[aria-current="step"]')).toHaveText('Το παπί είναι εδώ');
    await expect(bridge.locator('[data-lesson-object="duck"]')).toHaveCount(1);
  });

  test('offers one way forward and one way to hear it again', async ({ page }) => {
    await expect(page.getByRole('button')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Ξεκινάμε' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Άκου ξανά την οδηγία' })).toBeVisible();
  });

  test('has no timer, score or count anywhere', async ({ page }) => {
    await expect(page.getByRole('timer')).toHaveCount(0);
    await expect(page.getByRole('progressbar')).toHaveCount(0);
    await expect(page.getByRole('main')).not.toHaveText(/\d/);
  });

  for (const size of [
    { width: 1180, height: 820 },
    { width: 1024, height: 768 },
    { width: 1366, height: 1024 },
    { width: 820, height: 1180 },
  ]) {
    test(`keeps the whole board on screen at ${size.width}×${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      const board = page.getByRole('main');
      await expect(async () => {
        const box = await board.boundingBox();
        expect(box).not.toBeNull();
        if (!box) return;
        expect(box.x).toBeGreaterThanOrEqual(-0.5);
        expect(box.y).toBeGreaterThanOrEqual(-0.5);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width + 0.5);
        expect(box.y + box.height).toBeLessThanOrEqual(size.height + 0.5);
        // The board is scaled as one piece, so it always keeps its proportions.
        expect(box.width / box.height).toBeCloseTo(1180 / 820, 2);
      }).toPass();
      await expect(page.getByRole('button', { name: 'Ξεκινάμε' })).toBeInViewport({ ratio: 0.99 });
    });
  }
});
