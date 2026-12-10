import { expect, test, type Page } from '@playwright/test';
import { BOARDS, board, card, carry, goButton, kept, listen, open, said, touch, trace, traceCard, walkTo } from './support/lesson';
import { expectAccessible, expectFingerSized, expectNoScore, expectNothingCutOff, expectStillAndPlain, lessonObjectDrawings, watch } from './support/rules';

/**
 * The lesson «παπί» as a whole, and its first half board by board: Αρχή,
 * Βλέπω, Ακούω, Λύνω (three steps and the word made), Γράφω. The boards of
 * the second half are in lesson-second-half.spec.ts.
 */
const bridge = (page: Page) => page.getByRole('list', { name: 'Η σειρά του μαθήματος' });
const here = (page: Page) => bridge(page).locator('li[aria-current="step"]');
/** On «Βλέπω»: the card that shows the word of the thing touched last. */
const wordCard = (page: Page) => board(page, 'see').locator('button[data-state]');

test.beforeEach(async ({ page }) => {
  await listen(page);
});

test.describe('every board of the lesson', () => {
  test('keeps the rules: accessible, still, no score, finger-sized, the same lesson object, and no word to any other server', async ({ page, baseURL }, testInfo) => {
    test.slow();
    const seen = watch(page, baseURL);
    await open(page);
    const visited: string[] = [];
    const ducks = new Set<string>();
    const check = async (name: string) => {
      visited.push(name);
      for (const drawing of await lessonObjectDrawings(page)) ducks.add(drawing);
      await expectAccessible(page);
      await expectStillAndPlain(page);
      await expectNoScore(page);
      await expectNothingCutOff(page);
      // The child's boards are made for a tablet; on a phone they are only shown scaled down.
      if (testInfo.project.name === 'tablet') await expectFingerSized(page);
    };
    await walkTo(page, 'end', async (name) => {
      await check(name);
      if (name !== 'choose') return;
      // The walk goes on through the colouring page; the other two things to make are looked at from here.
      for (const [choice, side] of [
        ['Παζλ', 'puzzle'],
        ['Τραγούδι', 'song'],
      ] as const) {
        await page.getByRole('button', { name: choice }).click();
        await expect(board(page, side)).toBeVisible();
        await check(side);
        await page.getByRole('button', { name: 'Κάτι άλλο' }).click();
        await expect(board(page, 'choose')).toBeVisible();
      }
    });
    expect(visited).toEqual(BOARDS.flatMap((name) => (name === 'choose' ? ['choose', 'puzzle', 'song'] : [name])));
    // The lesson object is one and the same drawing on the bridge, in the picture, next to every exercise,
    // on every piece of the puzzle, on the colouring page and where it hides.
    expect(ducks.size).toBe(1);
    expect(seen.elsewhere).toEqual([]);
    expect(seen.problems).toEqual([]);
  });

  test('says its line when the child arrives, and again on «Άκου ξανά»', async ({ page }) => {
    await open(page);
    await said(page);
    await page.getByRole('button', { name: 'Ξεκινάμε' }).click();
    expect(await said(page)).toEqual(['Άγγιξε και άκου.', 'Το παπί κρατά μια ομπρέλα.']);
    await page.getByRole('button', { name: 'Άκου ξανά την οδηγία' }).click();
    expect(await said(page)).toEqual(['Άγγιξε και άκου.', 'Το παπί κρατά μια ομπρέλα.']);
  });
});

test.describe('Βλέπω', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await walkTo(page, 'see');
    await said(page);
  });

  test('shows the picture large, with the sentence under it and the lesson word marked', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Άγγιξε και άκου.');
    await expect(page.getByRole('img', { name: 'Βρέχει στη λίμνη. Το παπί κρατά μια κόκκινη ομπρέλα.' })).toBeVisible();
    await expect(page.getByText('Το παπί κρατά μια ομπρέλα.')).toBeVisible();
    await expect(page.locator('mark')).toHaveText('παπί');
    await expect(here(page)).toContainText('Βλέπω');
    await expect(page.getByRole('img', { name: 'Εδώ θα φανεί η λέξη' })).toBeVisible();
  });

  test('shows and says the word of whatever is touched, even where two things overlap', async ({ page }) => {
    await touch(page, 'ομπρέλα');
    await expect(wordCard(page)).toHaveText('ομπρέλα');
    expect(await said(page)).toEqual(['ομπρέλα']);

    await touch(page, 'σύννεφο');
    await expect(wordCard(page)).toHaveText('σύννεφο');
    expect(await said(page)).toEqual(['σύννεφο']);

    // The word card says its word again.
    await wordCard(page).click();
    expect(await said(page)).toEqual(['σύννεφο']);

    // Beside the drawing but inside its ring still means that thing.
    const ring = await board(page, 'see').locator('button[aria-label="σύννεφο"]').boundingBox();
    if (!ring) throw new Error('no ring');
    await page.mouse.click(ring.x + ring.width / 2, ring.y + ring.height - 3);
    expect(await said(page)).toEqual(['σύννεφο']);
  });

  test('lets the child walk on only after they have met the lesson’s own object', async ({ page }) => {
    await touch(page, 'ομπρέλα');
    await expect(goButton(page)).toHaveCount(0);
    await touch(page, 'παπί');
    expect(await said(page)).toEqual(['ομπρέλα', 'παπί']);
    await expect(goButton(page)).toHaveText('Πάμε στο «Ακούω»');
    // Nothing moves on by itself.
    await expect(board(page, 'see')).toBeVisible();
    await goButton(page).click();
    await expect(board(page, 'listen')).toBeVisible();
  });

  test('can be used without touch: each thing in the picture is a button', async ({ page }) => {
    const rings = board(page, 'see').locator('button[aria-pressed]');
    expect(await rings.evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')))).toEqual(['σύννεφο', 'ομπρέλα', 'παπί']);
    await page.getByRole('button', { name: 'παπί', exact: true }).focus();
    await page.keyboard.press('Enter');
    expect(await said(page)).toEqual(['παπί']);
    await expect(page.getByRole('button', { name: 'παπί', pressed: true })).toHaveCount(1);
  });
});

test.describe('Ακούω', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await walkTo(page, 'listen');
    await said(page);
  });

  test('lays the word out as letters, syllables and the whole word', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Άκου τους ήχους.');
    await expect(page.getByRole('group', { name: 'Γράμματα' }).getByRole('button')).toHaveText(['π', 'α', 'π', 'ί']);
    await expect(page.getByRole('group', { name: 'Συλλαβές' }).getByRole('button')).toHaveText(['πα', 'πί']);
    await expect(card(page, 'παπί')).toBeVisible();
  });

  test('says and lights the piece that is touched, one at a time', async ({ page }) => {
    await card(page, 'πα').click();
    await expect(card(page, 'πα')).toHaveAttribute('data-state', 'lit');
    await card(page, 'πί').click();
    await expect(card(page, 'πί')).toHaveAttribute('data-state', 'lit');
    await expect(card(page, 'πα')).toHaveAttribute('data-state', 'idle');
    expect(await said(page)).toEqual(['πα', 'πί']);
  });

  test('is finished when both syllables and the word have been heard', async ({ page }) => {
    await card(page, 'πα').click();
    await card(page, 'πί').click();
    await expect(goButton(page)).toHaveCount(0);
    await card(page, 'παπί').click();
    await expect(goButton(page)).toHaveText('Πάμε στο «Λύνω»');
  });

  test('keeps single letters silent until a person has recorded them', async ({ page }) => {
    await card(page, 'π').click();
    await expect(card(page, 'π')).toHaveAttribute('data-state', 'lit');
    expect(await said(page)).toEqual([]);
  });
});

test.describe('Λύνω', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await walkTo(page, 'find');
    await said(page);
  });

  test('«Βρες τη λέξη»: a wrong card sinks back and its word is said; nothing else happens', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Βρες τη λέξη.');
    await expect(here(page)).toContainText('Βήμα 1 από 3');

    await card(page, 'πίτα').click();
    await expect(card(page, 'πίτα')).toHaveAttribute('data-state', 'sunk');
    expect(await said(page)).toEqual(['πίτα']);
    await expect(board(page, 'find')).toBeVisible();
    await expect(goButton(page)).toHaveCount(0);
    await expectNoScore(page);

    // The sunk card can still be touched and still only says its word.
    await card(page, 'πίτα').click();
    expect(await said(page)).toEqual(['πίτα']);
    await expect(card(page, 'πανί')).toHaveAttribute('data-state', 'idle');
  });

  test('«Βρες τη λέξη»: the right card lights up and the way on appears', async ({ page }) => {
    await page.getByRole('button', { name: 'Άκου τη λέξη' }).click();
    expect(await said(page)).toEqual(['παπί']);
    await card(page, 'παπί').click();
    await expect(card(page, 'παπί')).toHaveAttribute('data-state', 'lit');
    await goButton(page).click();
    await expect(board(page, 'join')).toBeVisible();
    await expect(here(page)).toContainText('Βήμα 2 από 3');
  });

  test('«Βάλε τις συλλαβές στη σειρά»: by carrying; a syllable let go on the wrong place lies back in the tray', async ({ page }) => {
    await walkTo(page, 'join');
    await said(page);
    const tray = page.getByRole('group', { name: 'Κάρτες' });
    const places = page.getByRole('group', { name: 'Θέσεις' });
    await expect(tray.getByRole('button')).toHaveCount(3);
    await expect(places.getByRole('img', { name: 'Κενή θέση' })).toHaveCount(2);

    await carry(page, card(page, 'πί'), 0);
    await expect(tray.getByRole('button')).toHaveCount(3);
    await expect(tray.locator('[data-state="sunk"]')).toHaveText('πί');
    expect(await said(page)).toEqual(['πί']);

    await carry(page, card(page, 'πα'), 0);
    await expect(places.locator('[data-slot="0"]')).toHaveText('πα');
    await carry(page, card(page, 'πί'), 1);
    await expect(places.locator('[data-slot="1"]')).toHaveText('πί');
    expect(await said(page)).toEqual(['πα', 'πί', 'παπί']);
    // The syllable that does not belong stays where it was.
    await expect(tray.getByRole('button')).toHaveText(['τα']);
  });

  test('«Βάλε τις συλλαβές στη σειρά»: a card let go away from any place goes back and nothing is said', async ({ page }) => {
    await walkTo(page, 'join');
    await said(page);
    const from = await card(page, 'πα').boundingBox();
    if (!from) throw new Error('no card');
    await page.mouse.move(from.x + 20, from.y + 20);
    await page.mouse.down();
    await page.mouse.move(from.x - 200, from.y + 150, { steps: 5 });
    await page.mouse.up();
    await expect(page.getByRole('group', { name: 'Κάρτες' }).getByRole('button')).toHaveCount(3);
    await expect(page.locator('[data-state="sunk"]')).toHaveCount(0);
    expect(await said(page)).toEqual([]);
  });

  test('«Βάλε τα γράμματα στη σειρά»: by tapping; the last letter makes the word', async ({ page }) => {
    await walkTo(page, 'letters');
    await said(page);
    await expect(here(page)).toContainText('Βήμα 3 από 3');
    const tray = page.getByRole('group', { name: 'Κάρτες' });
    await expect(tray.getByRole('button')).toHaveCount(5);

    await card(page, 'π').click();
    await card(page, 'τ').click();
    await expect(tray.locator('[data-state="sunk"]')).toHaveText('τ');
    await expect(board(page, 'letters')).toBeVisible();
    for (const letter of ['α', 'π', 'ί']) await card(page, letter).click();

    await expect(board(page, 'made')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Έφτιαξες τη λέξη.');
    expect(await said(page)).toEqual(['παπί', 'Έφτιαξες τη λέξη.']);
    await expect(goButton(page)).toHaveText('Πάμε στο «Γράφω»');
  });
});

test.describe('Γράφω με το δάχτυλο', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await walkTo(page, 'write-trace');
    await said(page);
  });

  const written = (page: Page) => traceCard(page).locator('g[data-written="yes"]');

  test('a letter turns dark when the finger has gone over it', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Γράψε «παπί» με το δάχτυλο.');
    await expect(traceCard(page)).toHaveAccessibleName('Η λέξη παπί για να γράψεις από πάνω. Κανένα γράμμα δεν έχει γραφτεί ακόμα.');
    await trace(page, 0);
    await trace(page, 1);
    await expect(written(page)).toHaveCount(2);
    await expect(traceCard(page)).toHaveAccessibleName('Η λέξη παπί για να γράψεις από πάνω. Έχουν γραφτεί: π, α.');
    await expect(goButton(page)).toHaveCount(0);
  });

  test('a line beside the letters changes nothing, and «Σβήσε» gives a clean card', async ({ page }) => {
    const box = await traceCard(page).boundingBox();
    if (!box) throw new Error('no card');
    await page.mouse.move(box.x + 10, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 10, box.y + 14, { steps: 20 });
    await page.mouse.up();
    await expect(written(page)).toHaveCount(0);
    await expect(traceCard(page).locator('polyline')).toHaveCount(1);
    expect(await said(page)).toEqual([]);

    await page.getByRole('button', { name: 'Σβήσε' }).click();
    await expect(traceCard(page).locator('polyline')).toHaveCount(0);

    await trace(page, 0);
    await expect(written(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Σβήσε' }).click();
    await expect(written(page)).toHaveCount(0);
  });

  test('when every letter is written the word is said and the way on appears', async ({ page }) => {
    for (const letter of [0, 1, 2, 3]) await trace(page, letter);
    await expect(written(page)).toHaveCount(4);
    expect(await said(page)).toEqual(['παπί']);
    await expect(goButton(page)).toHaveText('Πάμε στο «Φτιάχνω»');
  });
});

test.describe('the bridge', () => {
  test('shows where the child is, and lets them walk back to a plank they have crossed', async ({ page }) => {
    await open(page);
    await walkTo(page, 'find');
    await expect(bridge(page).locator('li[data-state="crossed"]')).toHaveText(['Βλέπω', 'Ακούω']);
    await expect(here(page)).toContainText('Λύνω');
    await expect(bridge(page).getByRole('button')).toHaveCount(2);

    await bridge(page).getByRole('button', { name: 'Πίσω στο «Βλέπω»' }).click();
    await expect(board(page, 'see')).toBeVisible();
    // Nothing was lost: the word that was touched is still on its card and the way on is open.
    await expect(wordCard(page)).toHaveText('παπί');
    await goButton(page).click();
    await goButton(page).click();
    await expect(board(page, 'find')).toBeVisible();
  });

  test('ends on the far bank with one plain sentence and one button, which puts the lesson away', async ({ page }) => {
    test.slow();
    await open(page);
    await walkTo(page, 'end');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Τέλος για σήμερα.');
    await expect(page.getByText('Γεια σου, Γιάννη.')).toBeVisible();
    await expect(here(page)).toHaveText('Το παπί έφτασε απέναντι');
    await expect(bridge(page).locator('li[data-state="crossed"]')).toHaveCount(8);
    await expect(page.getByRole('main').getByRole('button')).toHaveText(['Άκου ξανά', 'Κλείσε']);

    await page.getByRole('button', { name: 'Κλείσε' }).click();
    await expect(board(page, 'start')).toBeVisible();
    await page.getByRole('button', { name: 'Ξεκινάμε' }).click();
    await expect(goButton(page)).toHaveCount(0);
  });
});

test.describe('leaving and coming back', () => {
  test('the lesson opens where the child left it, with the table as it was', async ({ page }) => {
    await open(page);
    await walkTo(page, 'join');
    await carry(page, card(page, 'πί'), 0);
    await card(page, 'πα').click();
    await expect(page.locator('[data-slot="0"]')).toHaveText('πα');
    await expect.poll(async () => (await kept(page))?.context.progress.solve.join.slots[0]).toBeTruthy();

    await page.reload();
    await expect(board(page, 'join')).toBeVisible();
    await expect(page.locator('[data-slot="0"]')).toHaveText('πα');
    await expect(page.getByRole('group', { name: 'Κάρτες' }).getByRole('button')).toHaveText(['τα', 'πί']);
    await expect(page.getByRole('group', { name: 'Κάρτες' }).locator('[data-state="sunk"]')).toHaveText('πί');
    await expect(bridge(page).locator('li[data-state="crossed"]')).toHaveText(['Βλέπω', 'Ακούω']);
  });

  test('letters already written stay written', async ({ page }) => {
    await open(page);
    await walkTo(page, 'write-trace');
    await trace(page, 0);
    await expect(traceCard(page).locator('g[data-written="yes"]')).toHaveCount(1);
    await expect.poll(async () => JSON.stringify((await kept(page))?.context.progress.write)).toContain('true');
    await page.reload();
    await expect(board(page, 'write-trace')).toBeVisible();
    await expect(traceCard(page).locator('g[data-written="yes"]')).toHaveCount(1);
  });
});

test.describe('the child’s settings in the lesson', () => {
  /** Changes a setting in the parent's pages and opens the lesson from there, as a parent would. */
  async function choose(page: Page, group: string, option: string) {
    await page.goto('/gonios/paidi');
    await page.getByRole('group', { name: group }).getByRole('button', { name: option }).click();
    await page.getByRole('navigation', { name: 'Ενότητες' }).getByRole('link', { name: 'Σημειώσεις' }).click();
    await page.getByRole('button', { name: 'Άνοιξε το μάθημα «παπί»' }).click();
    await expect(board(page, 'start')).toBeVisible();
  }

  test('with «Κάρτες» the word is written with letter cards, two of which do not belong', async ({ page }) => {
    test.slow();
    await choose(page, 'ΠΩΣ ΓΡΑΦΕΙ', 'Κάρτες');
    await page.getByRole('button', { name: 'Ξεκινάμε' }).click();
    await walkTo(page, 'made');
    await goButton(page).click();
    await expect(board(page, 'write-cards')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Γράψε «παπί» με τις κάρτες.');
    const tray = page.getByRole('group', { name: 'Κάρτες' });
    await expect(tray.getByRole('button')).toHaveCount(6);
    await expectAccessible(page);

    await card(page, 'ν').click();
    await expect(tray.locator('[data-state="sunk"]')).toHaveText('ν');
    await carry(page, card(page, 'π'), 0);
    for (const letter of ['α', 'π', 'ί']) await card(page, letter).click();
    await expect(tray.getByRole('button')).toHaveCount(2);
    await expect(tray).toContainText('τ');
    await expect(tray).toContainText('ν');
    await expect(goButton(page)).toHaveText('Πάμε στο «Φτιάχνω»');
  });

  test('with sound on «Χωρίς» the app says nothing at all', async ({ page }) => {
    await choose(page, 'ΗΧΟΣ', 'Χωρίς');
    await walkTo(page, 'find');
    await card(page, 'πίτα').click();
    await page.getByRole('button', { name: 'Άκου ξανά την οδηγία' }).click();
    expect(await said(page)).toEqual([]);
  });

  test('with motion on «Ακίνητα» nothing moves, even right after a touch', async ({ page }) => {
    await choose(page, 'ΚΙΝΗΣΗ', 'Ακίνητα');
    await walkTo(page, 'find');
    await card(page, 'πίτα').click();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await card(page, 'παπί').click();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('the child’s mark is the one the parent chose', async ({ page }) => {
    await choose(page, 'ΤΟ ΣΗΜΑΔΙ ΤΟΥ', 'Κύκλος');
    await expect(page.getByRole('main').locator('circle[fill]').first()).toBeVisible();
  });
});
