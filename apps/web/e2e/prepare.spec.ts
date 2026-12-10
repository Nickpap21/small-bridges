import { expect, test, type Page } from '@playwright/test';
import { BOARDS, PATATA, PITA, board, keptCurrent, keptPreparation, listen, prepareAndOpen, walkTo } from './support/lesson';
import { expectAccessible, expectFingerSized, expectNoScore, expectNothingCutOff, expectStillAndPlain, lessonObjectDrawings, watch } from './support/rules';

/**
 * Boards G02, G03, G04 and G06: the lesson list and the pages on which a
 * guardian makes a lesson ready. Until there are accounts, "ready" ends with
 * opening the lesson on this same device.
 */
const lessonLinks = (page: Page) => page.getByRole('main').getByRole('list').getByRole('link');
const chips = (page: Page) => page.getByRole('group', { name: 'Αυτά που αγαπά' });
const sentence = (page: Page) => page.getByLabel('Η ΠΡΟΤΑΣΗ ΚΑΤΩ ΑΠΟ ΤΗΝ ΕΙΚΟΝΑ');
const caption = (page: Page) => page.getByLabel('ΤΙ ΛΕΕΙ ΟΤΑΝ ΤΟ ΔΕΙΧΝΕΙ');
const approve = (page: Page) => page.getByRole('button', { name: 'Το εγκρίνω' });
const openHere = (page: Page) => page.getByRole('button', { name: 'Άνοιξέ το σε αυτή τη συσκευή' });
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const preview = (page: Page) => page.getByRole('main').getByRole('img');

/** From the page that asks what the child loves to the picture about it. */
async function choose(page: Page, lesson: string, interest: string): Promise<void> {
  await page.goto(`/gonios/mathimata/${lesson}/endiaferon`);
  await chips(page).getByRole('button', { name: interest }).click();
  await page.getByRole('button', { name: 'Φτιάξε την εικόνα' }).click();
  await expect(approve(page)).toBeVisible();
}

test.describe('Μαθήματα', () => {
  test('lists the lessons of the unit in the book’s order, each with its syllables, and marks the class lesson', async ({ page }) => {
    await page.goto('/gonios/mathimata');
    await expect(page.getByText('ΓΛΩΣΣΑ Α΄ · 1η ΕΝΟΤΗΤΑ')).toBeVisible();
    await expect(title(page)).toHaveText('Πού είναι ο Άρης;');
    await expect(lessonLinks(page)).toHaveText([/^παπί\s*πα · πί\s*Σήμερα στην τάξη$/, /^πίτα\s*πί · τα$/, /^πατάτα\s*πα · τά · τα$/]);
    await expect(page.getByRole('navigation', { name: 'Ενότητες' }).locator('[aria-current="page"]')).toHaveText('Μαθήματα');
  });

  test('a lesson opens where its preparation was left', async ({ page }) => {
    await page.goto('/gonios/mathimata');
    // The class lesson comes ready, with the picture the team checked.
    await lessonLinks(page).filter({ hasText: 'παπί' }).click();
    await expect(page).toHaveURL(/\/gonios\/mathimata\/papi\/etoimo$/);
    await expect(title(page)).toHaveText('Το μάθημα είναι έτοιμο');

    await page.goBack();
    await lessonLinks(page).filter({ hasText: 'πίτα' }).click();
    await expect(page).toHaveURL(/\/gonios\/mathimata\/pita\/endiaferon$/);
    await expect(title(page)).toHaveText('Τι αγαπά ο Γιάννης;');
  });
});

test.describe('preparing a lesson', () => {
  test('asks what the child loves, with the family’s saved interests to choose from', async ({ page }) => {
    await page.goto('/gonios/mathimata/pita/endiaferon');
    await expect(page.getByRole('banner')).toContainText('Μάθημα «πίτα»');
    await expect(page.getByRole('banner')).toContainText('1 / 3');
    await expect(page.getByRole('banner')).toContainText('Βήμα 1 από 3');
    await expect(title(page)).toHaveText('Τι αγαπά ο Γιάννης;');
    await expect(chips(page).getByRole('button')).toHaveText(['Δελτίο καιρού', 'Τρένα', 'Φρούτα στον πάγκο']);
    await expect(chips(page).getByRole('button', { pressed: true })).toHaveText('Δελτίο καιρού');

    await chips(page).getByRole('button', { name: 'Τρένα' }).click();
    await expect(chips(page).getByRole('button', { pressed: true })).toHaveText('Τρένα');
    await expect(page.getByText('Το ενδιαφέρον αλλάζει την εικόνα. Η λέξη του μαθήματος μένει ίδια.')).toBeVisible();
  });

  test('shows the guardian the picture and the words exactly as the child will get them', async ({ page }) => {
    await choose(page, 'pita', 'Τρένα');
    await expect(page).toHaveURL(/\/gonios\/mathimata\/pita\/proepiskopisi$/);
    await expect(page.getByRole('banner')).toContainText('2 / 3');
    await expect(title(page)).toHaveText('Δες το πριν το δει ο Γιάννης');
    await expect(preview(page)).toHaveAccessibleName('Ένα κόκκινο τρένο με ένα βαγόνι. Η πίτα είναι πάνω στο βαγόνι.');
    await expect(page.locator('[data-lesson-object="pie"]')).toHaveCount(1);
    await expect(sentence(page)).toHaveValue('Το τρένο φέρνει μια πίτα.');
    await expect(sentence(page)).toHaveAccessibleDescription('Η λέξη «πίτα» είναι μέσα στην πρόταση.');
    await expect(caption(page)).toHaveValue('Το τρένο φτάνει. Φέρνει μια πίτα!');
    await expect(page.getByText('Το παιδί δεν βλέπει τίποτα πριν το εγκρίνεις.')).toBeVisible();
    await expect(approve(page)).toBeEnabled();
  });

  test('the interest changes the picture, never the word or the drawing of its object', async ({ page }) => {
    const pictures = new Set<string>();
    const pies = new Set<string>();
    for (const interest of ['Δελτίο καιρού', 'Τρένα', 'Φρούτα στον πάγκο']) {
      await choose(page, 'pita', interest);
      await expect(page.getByRole('banner')).toContainText('Μάθημα «πίτα»');
      await expect(sentence(page)).toHaveValue(/(^|[ «])πίτα([ ».!]|$)/);
      pictures.add((await preview(page).getAttribute('aria-label')) ?? '');
      for (const drawing of await lessonObjectDrawings(page, 'pie')) pies.add(drawing);
    }
    expect(pictures.size).toBe(3);
    expect(pies.size).toBe(1);
  });

  test('does not take a sentence without the lesson’s word, and says in plain words what to change', async ({ page }) => {
    await choose(page, 'pita', 'Τρένα');

    await sentence(page).fill('Το τρένο φέρνει κάτι.');
    await expect(sentence(page)).toHaveAccessibleDescription('Η λέξη «πίτα» λείπει από την πρόταση.');
    await expect(approve(page)).toBeDisabled();

    await sentence(page).fill('Το τρένο φέρνει πίτες.');
    await expect(sentence(page)).toHaveAccessibleDescription('Η λέξη «πίτα» λείπει από την πρόταση.');

    await sentence(page).fill('');
    await expect(sentence(page)).toHaveAccessibleDescription('Γράψε μια πρόταση με τη λέξη «πίτα».');

    await sentence(page).fill('The train brings a πίτα.');
    await expect(sentence(page)).toHaveAccessibleDescription('Γράψε την πρόταση μόνο με ελληνικά γράμματα.');
    await expect(approve(page)).toBeDisabled();

    await sentence(page).fill('Το τρένο φέρνει μια ζεστή πίτα.');
    await expect(sentence(page)).toHaveAccessibleDescription('Η λέξη «πίτα» είναι μέσα στην πρόταση.');
    await expect(approve(page)).toBeEnabled();

    await caption(page).fill('<b>πίτα</b>');
    await expect(caption(page)).toHaveAccessibleDescription('Γράψε ένα μικρό κείμενο, μόνο με ελληνικά γράμματα.');
    await expect(approve(page)).toBeDisabled();
    // Nothing on this page is an alarm: no alert, and nothing was kept of the words that were refused.
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(await keptPreparation(page, 'pita')).toMatchObject({ sentence: 'Το τρένο φέρνει μια πίτα.', approved: false });
  });

  test('says in four lines what is ready', async ({ page }) => {
    await choose(page, 'pita', 'Τρένα');
    await approve(page).click();
    await expect(page).toHaveURL(/\/gonios\/mathimata\/pita\/etoimo$/);
    await expect(page.getByRole('banner')).toContainText('3 / 3');
    await expect(title(page)).toHaveText('Το μάθημα είναι έτοιμο');
    await expect(preview(page)).toHaveAccessibleName('Ένα κόκκινο τρένο με ένα βαγόνι. Η πίτα είναι πάνω στο βαγόνι.');
    await expect(page.getByRole('term')).toHaveText(['Λέξη', 'Εικόνα', 'Γραφή', 'Βήματα']);
    await expect(page.getByRole('definition')).toHaveText(['πίτα · πί + τα', 'τρένα', 'με το δάχτυλο', '8, με τη σειρά του Γιάννη']);
  });

  test('puts the lesson on this device with the guardian’s own words, and the device keeps it', async ({ page }) => {
    await listen(page);
    await choose(page, 'pita', 'Τρένα');
    await sentence(page).fill('Το τρένο φέρνει μια ζεστή πίτα.');
    await approve(page).click();
    await openHere(page).click();

    await expect(page).toHaveURL(/\/paidi$/);
    await expect(board(page, 'start')).toBeVisible();
    await expect(board(page, 'start').locator('[data-card="title"]')).toHaveText('πίτα');
    await walkTo(page, 'see', undefined, PITA);
    await expect(board(page, 'see').getByText('Το τρένο φέρνει μια ζεστή πίτα.')).toBeVisible();

    // The next time the tablet is opened it is still this lesson.
    await expect.poll(() => keptCurrent(page)).toBe('pita');
    await page.goto('/paidi');
    await expect(page.getByRole('main').locator('[data-lesson-object="pie"]').first()).toBeVisible();
    await expect(page.getByRole('main').locator('[data-lesson-object="duck"]')).toHaveCount(0);
  });

  test('nothing reaches the child before the guardian approves it', async ({ page }) => {
    await listen(page);
    // The guardian chooses another picture for the class lesson and stops there.
    await choose(page, 'papi', 'Τρένα');
    await expect(preview(page)).toHaveAccessibleName('Ένα κόκκινο τρένο με ένα βαγόνι. Το παπί κάθεται στο βαγόνι.');
    await expect.poll(() => keptPreparation(page, 'papi')).toEqual({ interest: 'τα τρένα', sentence: 'Το παπί ταξιδεύει με το τρένο.', approved: false });

    // The child's side still has the picture that was approved.
    await page.goto('/paidi');
    await walkTo(page, 'see');
    await expect(board(page, 'see').getByRole('img').first()).toHaveAccessibleName('Βρέχει στη λίμνη. Το παπί κρατά μια κόκκινη ομπρέλα.');

    // "Ready" cannot be opened by its address, and the one tap in the note leads to the approval instead of the lesson.
    await page.goto('/gonios/mathimata/papi/etoimo');
    await expect(page).toHaveURL(/\/gonios\/mathimata\/papi\/proepiskopisi$/);
    await page.goto('/gonios');
    await page.getByRole('button', { name: 'Άνοιξε το μάθημα «παπί»' }).click();
    await expect(page).toHaveURL(/\/gonios\/mathimata\/papi\/proepiskopisi$/);

    // Once approved, it is the lesson.
    await approve(page).click();
    await openHere(page).click();
    await walkTo(page, 'see');
    await expect(board(page, 'see').getByRole('img').first()).toHaveAccessibleName('Ένα κόκκινο τρένο με ένα βαγόνι. Το παπί κάθεται στο βαγόνι.');
  });

  test('walks back one page at a time, and an address that cannot be opened yet leads to the furthest page that can', async ({ page }) => {
    await choose(page, 'pita', 'Τρένα');
    await approve(page).click();
    await expect(title(page)).toHaveText('Το μάθημα είναι έτοιμο');

    const back = page.getByRole('link', { name: 'Πίσω' });
    await back.click();
    await expect(page).toHaveURL(/\/pita\/proepiskopisi$/);
    await back.click();
    await expect(page).toHaveURL(/\/pita\/endiaferon$/);
    // The interest that was chosen is still the one that is pressed.
    await expect(chips(page).getByRole('button', { pressed: true })).toHaveText('Τρένα');
    await back.click();
    await expect(page).toHaveURL(/\/gonios\/mathimata$/);

    await page.goto('/gonios/mathimata/patata/etoimo');
    await expect(page).toHaveURL(/\/patata\/endiaferon$/);
    await page.goto('/gonios/mathimata/patata/proepiskopisi');
    await expect(page).toHaveURL(/\/patata\/endiaferon$/);
    await page.goto('/gonios/mathimata/kati-allo/etoimo');
    await expect(page).toHaveURL(/\/gonios\/mathimata$/);
  });

  test('keeps the guardian’s work on the device', async ({ page }) => {
    await choose(page, 'pita', 'Φρούτα στον πάγκο');
    await expect.poll(() => keptPreparation(page, 'pita')).toMatchObject({ interest: 'τα φρούτα στον πάγκο', approved: false });
    await page.reload();
    await expect(sentence(page)).toHaveValue('Η πίτα είναι δίπλα στα μήλα.');

    await approve(page).click();
    await expect.poll(() => keptPreparation(page, 'pita')).toMatchObject({ approved: true });
    await page.goto('/gonios/mathimata');
    await lessonLinks(page).filter({ hasText: 'πίτα' }).click();
    await expect(page).toHaveURL(/\/pita\/etoimo$/);
    await expect(page.getByRole('definition').nth(1)).toHaveText('φρούτα στον πάγκο');
  });

  test('«Άλλαξε» in the note leads to what the child loves, and the note then names it', async ({ page }) => {
    await page.goto('/gonios');
    await expect(page.getByText('Αγαπά: το δελτίο καιρού')).toBeVisible();
    await page.getByRole('link', { name: 'Άλλαξε' }).click();
    await expect(page).toHaveURL(/\/gonios\/mathimata\/papi\/endiaferon$/);

    await chips(page).getByRole('button', { name: 'Τρένα' }).click();
    await page.getByRole('button', { name: 'Φτιάξε την εικόνα' }).click();
    await page.getByRole('link', { name: 'Πίσω' }).click();
    await page.getByRole('link', { name: 'Πίσω' }).click();
    await page.getByRole('navigation', { name: 'Ενότητες' }).getByRole('link', { name: 'Σημειώσεις' }).click();
    await expect(page.getByText('Αγαπά: τα τρένα')).toBeVisible();
  });
});

/**
 * A lesson is data: the two lessons that were added as rows, drawings and
 * pictures, with no code of their own, are walked from the guardian's pages
 * to the end of the bridge under the same rules as the first.
 */
test.describe('a lesson is data', () => {
  for (const { lesson, object, interest } of [
    { lesson: PITA, object: 'pie', interest: 'Φρούτα στον πάγκο' },
    { lesson: PATATA, object: 'potato', interest: 'Δελτίο καιρού' },
  ]) {
    test(`«${lesson.word}» runs from the guardian’s pages to the end of the bridge, and every board keeps the rules`, async ({ page, baseURL }, testInfo) => {
      test.slow();
      const seen = watch(page, baseURL);
      await listen(page);
      await prepareAndOpen(page, lesson.word, interest);

      const visited: string[] = [];
      const drawings = new Set<string>();
      await walkTo(
        page,
        'end',
        async (name) => {
          visited.push(name);
          for (const drawing of await lessonObjectDrawings(page, object)) drawings.add(drawing);
          await expectAccessible(page);
          await expectStillAndPlain(page);
          await expectNoScore(page);
          await expectNothingCutOff(page);
          if (testInfo.project.name === 'tablet') await expectFingerSized(page);
          // The book's pages for this lesson are not known yet; the board names the book and no page.
          if (name === 'book') await expect(page.locator('[data-page-number]')).toHaveText(['Γλώσσα Α΄']);
        },
        lesson,
      );
      expect(visited).toEqual(BOARDS);
      expect(drawings.size).toBe(1);
      await expect(board(page, 'end').locator('[data-card="title"]')).toHaveText(lesson.word);
      expect(seen.elsewhere).toEqual([]);
      expect(seen.problems).toEqual([]);
    });
  }
});
