import { expect, test, type Page } from '@playwright/test';
import { prepare } from './support/family';
import { expectAccessible, expectFingerSized, expectFitsWidth, expectStillAndPlain, lessonObjectDrawings } from './support/rules';

/**
 * Milestone 4: the worksheet (board «Φύλλο εργασίας»): the lesson on one A4
 * page, with the picture the guardian approved as lines to colour in.
 */
const title = (page: Page) => page.getByRole('heading', { level: 1 });
/** The worksheet as it is shown on the screen; the copy that goes to the printer is not shown. */
const sheet = (page: Page, word: string) => page.getByRole('article', { name: `Φύλλο εργασίας: ${word}` });

test.describe('the worksheet', () => {
  test('opens from a lesson that is ready and carries that lesson: its picture, word, syllables and other words', async ({ page }) => {
    await page.goto('/gonios/mathimata/papi/etoimo');
    await expect(title(page)).toHaveText('Το μάθημα είναι έτοιμο');
    const drawnOnScreen = (await lessonObjectDrawings(page))[0];
    await page.getByRole('link', { name: 'Φύλλο για το χαρτί' }).click();
    await expect(title(page)).toHaveText('Το φύλλο του μαθήματος');

    const paper = sheet(page, 'παπί');
    await expect(paper).toBeVisible();
    await expect(paper.getByRole('heading', { level: 2 })).toHaveText(['Χρωματίζω.', 'Γράφω πάνω στα γράμματα.', 'Ενώνω τις συλλαβές.', 'Κυκλώνω τη λέξη «παπί».', 'Γράφω τη λέξη.']);
    await expect(paper).toContainText('Όνομα:');
    await expect(paper).toContainText('Γλώσσα Α΄ · παπί');
    await expect(paper.getByRole('img', { name: 'Η λέξη «παπί» με αχνά γράμματα' })).toHaveText('παπί παπί');
    await expect(paper).toContainText('πα + πί =');
    const choices = await paper.getByRole('listitem').allInnerTexts();
    expect(choices).toHaveLength(3);
    expect(new Set(choices)).toEqual(new Set(['παπί', 'πίτα', 'πανί']));
    await expect(paper.getByRole('img', { name: 'Η εικόνα του μαθήματος για χρωμάτισμα' })).toBeVisible();

    // The lesson's object: the same drawing as on the screen, once in the picture and once at the foot of the page.
    const onPaper = await paper.locator('[data-lesson-object="duck"]').evaluateAll((groups) =>
      groups.map((group) =>
        [...group.children]
          .map((shape) => [shape.tagName, ...['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height'].map((name) => shape.getAttribute(name) ?? '')].join(' '))
          .join('|'),
      ),
    );
    expect(drawnOnScreen).toBeTruthy();
    expect(onPaper).toEqual([drawnOnScreen, drawnOnScreen]);
    // The picture is lines to colour in: nothing in it is filled with colour.
    const fills = await paper.getByRole('img', { name: 'Η εικόνα του μαθήματος για χρωμάτισμα' }).locator('[fill]').evaluateAll((shapes) => [...new Set(shapes.map((shape) => (shape.getAttribute('fill') ?? '').toUpperCase()))].sort());
    expect(fills).toEqual(['#1A1A1A', '#FFFFFF', 'NONE']);

    await expectAccessible(page);
    await expectStillAndPlain(page);
    await expectFingerSized(page);
    await expectFitsWidth(page);
    await page.getByRole('link', { name: 'Πίσω' }).click();
    await expect(title(page)).toHaveText('Το μάθημα είναι έτοιμο');
  });

  test('«Τύπωσε το φύλλο» prints one A4 page with only the worksheet on it', async ({ page }) => {
    await page.addInitScript(() => {
      let asked = 0;
      Object.defineProperty(window, '__printed', { get: () => asked });
      window.print = () => {
        asked += 1;
      };
    });
    await page.goto('/gonios/mathimata/papi/fyllo');
    await page.evaluate(() => document.fonts.ready);
    await page.getByRole('button', { name: 'Τύπωσε το φύλλο' }).click();
    expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);

    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('#root')).toBeHidden();
    const paper = sheet(page, 'παπί');
    await expect(paper).toHaveCount(1);
    await expect(paper).toBeVisible();
    await expect(page.getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('link')).toHaveCount(0);
    // Black on white, whatever the app looks like.
    expect(await paper.evaluate((node) => [getComputedStyle(node).backgroundColor, getComputedStyle(node).color])).toEqual(['rgb(255, 255, 255)', 'rgb(26, 26, 26)']);
    const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
    expect(pdf.match(/\/Type\s*\/Page(?!s)/g)).toHaveLength(1);
    const [, width, height] = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf) ?? [];
    // A4 in points.
    expect(Math.round(Number(width))).toBe(595);
    expect(Math.round(Number(height))).toBe(842);
    await page.emulateMedia({ media: 'screen' });
    await expect(page.locator('#root')).toBeVisible();
  });

  test('is of the lesson and the picture the guardian made ready, and there is none before that', async ({ page }) => {
    await page.goto('/gonios/mathimata/pita/fyllo');
    await expect(title(page)).toHaveText('Τι αγαπά ο Γιάννης;');
    await prepare(page, 'πίτα', 'Τρένα');
    await page.getByRole('link', { name: 'Φύλλο για το χαρτί' }).click();
    const paper = sheet(page, 'πίτα');
    await expect(paper).toContainText('Γλώσσα Α΄ · πίτα');
    await expect(paper.getByRole('img', { name: 'Η λέξη «πίτα» με αχνά γράμματα' })).toHaveText('πίτα πίτα');
    await expect(paper).toContainText('πί + τα =');
    await expect(paper.getByRole('heading', { level: 2 })).toContainText(['Κυκλώνω τη λέξη «πίτα».']);
    await expect(paper.locator('[data-lesson-object]')).toHaveCount(2);
  });

  test('needs no connection', async ({ page, context }) => {
    await page.goto('/gonios/mathimata/papi/etoimo');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('link', { name: 'Φύλλο για το χαρτί' }).click();
    await expect(sheet(page, 'παπί')).toBeVisible();
    await expect(sheet(page, 'παπί').getByRole('img', { name: 'Η εικόνα του μαθήματος για χρωμάτισμα' })).toBeVisible();
  });
});
