import { expect, test, type Page } from '@playwright/test';
import { PALETTE } from '@small-bridges/domain';
import { board, carry, goButton, kept, listen, open, picture, said, touch, turnLine, walkTo } from './support/lesson';
import { watch } from './support/rules';

/**
 * The second half of the lesson «παπί», board by board: Φτιάχνω (choose,
 * colouring, puzzle, song), Διαβάζω (the book, reading in turns, recording),
 * Παίζω and Δείχνω.
 */
const bridge = (page: Page) => page.getByRole('list', { name: 'Η σειρά του μαθήματος' });
const here = (page: Page) => bridge(page).locator('li[aria-current="step"]');
const other = (page: Page) => page.getByRole('button', { name: 'Κάτι άλλο' });
const region = (page: Page, name: string) => page.locator(`[data-region="${name}"]`);
const duck = (page: Page) => picture(page).locator('g[data-lesson-object]');
const pot = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ page }) => {
  await listen(page);
});

test.describe('Φτιάχνω', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await walkTo(page, 'choose');
    await said(page);
  });

  test('offers three things to make, and whichever is picked can be changed for another', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Τι θέλεις να φτιάξεις;');
    await expect(board(page, 'choose').locator('h1 + div').getByRole('button')).toHaveText(['Ζωγραφική', 'Παζλ', 'Τραγούδι']);
    await expect(here(page)).toContainText('Βήμα 1 από 2');
    await expect(goButton(page)).toHaveCount(0);

    await page.getByRole('button', { name: 'Άκου ξανά την οδηγία' }).click();
    expect(await said(page)).toEqual(['Τι θέλεις να φτιάξεις;', 'Ζωγραφική', 'Παζλ', 'Τραγούδι']);

    for (const [choice, name] of [
      ['Παζλ', 'puzzle'],
      ['Τραγούδι', 'song'],
      ['Ζωγραφική', 'colouring'],
    ] as const) {
      await page.getByRole('button', { name: choice }).click();
      await expect(board(page, name)).toBeVisible();
      await expect(here(page)).toContainText('Βήμα 2 από 2');
      await other(page).click();
      await expect(board(page, 'choose')).toBeVisible();
    }
    // Looking at each of them made nothing; the way on is still closed.
    await expect(goButton(page)).toHaveCount(0);
  });

  test('colouring: the pot in hand colours whatever is touched, no colour is wrong, and «Σβήσε» gives a white page', async ({ page }) => {
    await page.getByRole('button', { name: 'Ζωγραφική' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Χρωμάτισε την εικόνα.');
    const pots = page.getByRole('group', { name: 'Χρώματα' }).getByRole('button');
    await expect(pots).toHaveCount(6);
    await expect(pot(page, 'κίτρινο')).toHaveAttribute('aria-pressed', 'true');
    await expect(goButton(page)).toHaveCount(0);

    await region(page, '2-0').click();
    await expect(region(page, '2-0')).toHaveAttribute('fill', PALETTE.yellow);
    await expect(region(page, '2-0')).toHaveAccessibleName('σύννεφο, κίτρινο');
    await expect(goButton(page)).toBeVisible();

    await pot(page, 'μπλε').click();
    await expect(pot(page, 'μπλε')).toHaveAttribute('aria-pressed', 'true');
    await expect(pot(page, 'κίτρινο')).toHaveAttribute('aria-pressed', 'false');
    await region(page, '2-0').click();
    await region(page, 'background').click({ position: { x: 12, y: 12 } });
    await expect(region(page, '2-0')).toHaveAttribute('fill', PALETTE.blue);
    await expect(region(page, 'background')).toHaveAttribute('fill', PALETTE.blue);
    // Colouring says nothing: there is no right colour to confirm and no wrong one to correct.
    expect(await said(page)).toEqual(['Χρωμάτισε την εικόνα.']);

    await page.getByRole('button', { name: 'Σβήσε' }).click();
    await expect(region(page, '2-0')).toHaveAttribute('fill', '#FFFFFF');
    await expect(region(page, 'background')).toHaveAttribute('fill', '#FFFFFF');
    await expect(pot(page, 'μπλε')).toHaveAttribute('aria-pressed', 'true');
    await expect(goButton(page)).toHaveCount(0);
  });

  test('colouring: the lesson object arrives in its own colours; touching it says its word and colours nothing', async ({ page }) => {
    await page.getByRole('button', { name: 'Ζωγραφική' }).click();
    await said(page);
    const before = await duck(page).innerHTML();
    await touch(page, 'παπί');
    expect(await said(page)).toEqual(['παπί']);
    expect(await duck(page).innerHTML()).toBe(before);
    await expect(goButton(page)).toHaveCount(0);
  });

  test('colouring: can be done from a keyboard, and what was coloured is still there after leaving', async ({ page }) => {
    await page.getByRole('button', { name: 'Ζωγραφική' }).click();
    await pot(page, 'πράσινο').click();
    await region(page, '0-0').focus();
    await page.keyboard.press('Enter');
    await expect(region(page, '0-0')).toHaveAttribute('fill', PALETTE.sage);
    await expect.poll(async () => (await kept(page))?.context.progress.make.colouring.fills['0-0']).toBe('sage');

    await page.reload();
    await expect(board(page, 'colouring')).toBeVisible();
    await expect(region(page, '0-0')).toHaveAttribute('fill', PALETTE.sage);
    await expect(pot(page, 'πράσινο')).toHaveAttribute('aria-pressed', 'true');
  });

  test('puzzle: a tapped piece goes to its own place; a piece carried elsewhere lies back in the tray', async ({ page }) => {
    await page.getByRole('button', { name: 'Παζλ' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Φτιάξε την εικόνα.');
    const tray = page.getByRole('group', { name: 'Κομμάτια' });
    await expect(tray.getByRole('button')).toHaveCount(6);
    await expect(page.getByRole('img', { name: 'Κενή θέση' })).toHaveCount(6);
    await said(page);

    await tray.getByRole('button', { name: 'Κομμάτι: πάνω αριστερά' }).click();
    await expect(page.locator('[data-slot="0"][data-piece="0"]')).toBeVisible();
    await expect(tray.getByRole('button')).toHaveCount(5);

    // Carried to a place that is not its own: it lies back, flat and pale. Nothing is said, nothing else changes.
    const middle = tray.getByRole('button', { name: 'Κομμάτι: κάτω στη μέση' });
    await carry(page, middle, 2);
    await expect(middle.locator('[data-state="sunk"]')).toBeVisible();
    await expect(page.locator('[data-slot="2"]')).toHaveAttribute('aria-label', 'Κενή θέση');
    await expect(tray.getByRole('button')).toHaveCount(5);
    expect(await said(page)).toEqual([]);

    // Carried to its own place, once it has come to rest in the tray, it stays there.
    await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
    await carry(page, middle, 4);
    await expect(page.locator('[data-slot="4"][data-piece="4"]')).toBeVisible();
    await expect(goButton(page)).toHaveCount(0);
  });

  test('puzzle: the last piece makes the picture whole, the word is said and the way on appears', async ({ page }) => {
    await page.getByRole('button', { name: 'Παζλ' }).click();
    await said(page);
    const tray = page.getByRole('group', { name: 'Κομμάτια' });
    for (let left = 6; left > 0; left -= 1) {
      await expect(tray.getByRole('button')).toHaveCount(left);
      await tray.getByRole('button').first().click();
    }
    await expect(page.getByRole('img', { name: /^Η εικόνα είναι ολόκληρη/ })).toBeVisible();
    await expect(tray).toHaveCount(0);
    expect(await said(page)).toEqual(['παπί']);
    await expect(goButton(page)).toBeVisible();
  });

  test('song: plays only when asked, says each card in turn and lights it, and stops at the end', async ({ page }) => {
    await page.getByRole('button', { name: 'Τραγούδι' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Το τραγούδι του παπιού.');
    const cards = page.getByRole('group', { name: 'Τα λόγια του τραγουδιού' }).locator('[data-state]');
    await expect(cards).toHaveText(['πα', 'πα', 'πα', 'πί', 'πί', 'πί', 'πί', 'πα', 'πα', 'πί', 'παπί']);
    await expect(cards.locator('xpath=self::*[@data-state="lit"]')).toHaveCount(0);
    expect(await said(page)).toEqual(['Το τραγούδι του παπιού.']);
    await expect(goButton(page)).toHaveCount(0);

    await page.getByRole('button', { name: 'Παίξε το τραγούδι' }).click();
    await expect(page.getByRole('button', { name: 'Παύση' })).toBeVisible();
    // At the end the button is «play» again, no card is lit and the way on is open.
    await expect(page.getByRole('button', { name: 'Παίξε το τραγούδι' })).toBeVisible({ timeout: 15_000 });
    await expect(cards.locator('xpath=self::*[@data-state="lit"]')).toHaveCount(0);
    expect(await said(page)).toEqual(['πα', 'πα', 'πα', 'πί', 'πί', 'πί', 'πί', 'πα', 'πα', 'πί', 'παπί']);
    await expect(goButton(page)).toBeVisible();
  });

  test('song: pause holds it on the card it reached, and «Από την αρχή» starts it over', async ({ page }) => {
    await page.getByRole('button', { name: 'Τραγούδι' }).click();
    const cards = page.getByRole('group', { name: 'Τα λόγια του τραγουδιού' }).locator('[data-state]');
    const litCard = () => cards.evaluateAll((all) => all.findIndex((card) => card.getAttribute('data-state') === 'lit'));
    await page.getByRole('button', { name: 'Παίξε το τραγούδι' }).click();
    await expect.poll(litCard, { intervals: [50] }).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Παύση' }).click();
    await expect(page.getByRole('button', { name: 'Παίξε το τραγούδι' })).toBeVisible();
    const heldOn = await litCard();
    expect(heldOn).toBeGreaterThan(0);
    await said(page);
    // Paused means paused: a moment later it is on the same card and has said nothing more.
    await page.waitForTimeout(600);
    expect(await litCard()).toBe(heldOn);
    expect(await said(page)).toEqual([]);

    await page.getByRole('button', { name: 'Από την αρχή' }).click();
    await expect(cards.nth(0)).toHaveAttribute('data-state', 'lit');
    await expect(page.getByRole('button', { name: 'Παίξε το τραγούδι' })).toBeVisible({ timeout: 15_000 });
    expect((await said(page)).slice(0, 4)).toEqual(['πα', 'πα', 'πα', 'πί']);
  });

  test('once something has been made, the way on is open from the three choices too', async ({ page }) => {
    await page.getByRole('button', { name: 'Ζωγραφική' }).click();
    await region(page, '2-0').click();
    await other(page).click();
    await expect(goButton(page)).toHaveText('Πάμε στο «Διαβάζω»');
    await goButton(page).click();
    await expect(board(page, 'book')).toBeVisible();
  });
});

test.describe('Διαβάζω', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await walkTo(page, 'book');
  });

  test('asks for the child’s own book at its page; the app holds no page of the book', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Άκου το βιβλίο.');
    const book = page.getByRole('group', { name: 'Το βιβλίο του σχολείου' });
    await expect(book.getByText('Άνοιξε το βιβλίο σου')).toHaveCount(2);
    await expect(book.getByText('Γλώσσα Α΄ · σελ. 10')).toBeVisible();
    await expect(book.getByText('Γλώσσα Α΄ · σελ. 11')).toBeVisible();
    await expect(page.locator('main img, main image')).toHaveCount(0);
    await expect(here(page)).toContainText('Βήμα 1 από 2');
    expect((await said(page)).slice(-2)).toEqual(['Άκου το βιβλίο.', 'Άνοιξε το βιβλίο σου στη σελίδα 10.']);
  });

  test('reads the lines when asked, as often as asked, and then the way on appears', async ({ page }) => {
    await said(page);
    await expect(goButton(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Άκου τη σελίδα' }).click();
    await expect(goButton(page)).toBeVisible();
    expect(await said(page)).toEqual(['Πα πα πα', 'Πι πι πι']);
    await expect(page.getByRole('button', { name: 'Άκου τη σελίδα' })).toBeVisible();
    await page.getByRole('button', { name: 'Άκου τη σελίδα' }).click();
    await expect.poll(() => said(page)).toEqual(['Πα πα πα', 'Πι πι πι']);

    await goButton(page).click();
    await expect(board(page, 'together')).toBeVisible();
    await expect(here(page)).toContainText('Βήμα 2 από 2');
  });

  test('reading in turns: the grown-up first, then the child; touching the line passes the turn', async ({ page }) => {
    await walkTo(page, 'together');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Διαβάζουμε μαζί.');
    // Arriving, the app says what to do and leaves the reading to the readers.
    expect((await said(page)).at(-1)).toBe('Διαβάζουμε μαζί.');
    const lines = page.getByRole('list', { name: 'Οι γραμμές, με τη σειρά' }).getByRole('listitem');
    await expect(lines).toHaveText([/Η μαμά\s*Πα πα πα$/, /Εσύ\s*Πι πι πι$/]);
    await expect(lines.nth(0)).toHaveAttribute('data-state', 'current');
    await expect(goButton(page)).toHaveCount(0);

    // Asked again, the app also reads the line whose turn it is.
    await page.getByRole('button', { name: 'Άκου ξανά την οδηγία' }).click();
    expect(await said(page)).toEqual(['Διαβάζουμε μαζί.', 'Πα πα πα']);

    await turnLine(page).click();
    await expect(lines).toHaveText([/Η μαμά\s*Πα πα πα$/, /Σειρά σου\s*Πι πι πι$/]);
    await expect(lines.nth(0)).toHaveAttribute('data-state', 'read');
    await expect(lines.nth(1)).toHaveAttribute('data-state', 'current');
    // The turn passes in silence: nothing judges how the line was read.
    expect(await said(page)).toEqual([]);

    await turnLine(page).click();
    await expect(lines).toHaveText([/Η μαμά\s*Πα πα πα$/, /Εσύ\s*Πι πι πι$/]);
    await expect(page.locator('li[data-line][data-state="current"]')).toHaveCount(0);
    await expect(goButton(page)).toBeVisible();
    await goButton(page).click();
    await expect(board(page, 'play')).toBeVisible();
  });
});

test.describe('«Γράψε τις φωνές σας»', () => {
  const voices = (page: Page) => page.locator('[data-voices]');

  test('records only between two presses, keeps the recording on the tablet, and a parent can delete it', async ({ page, context, baseURL }) => {
    await context.grantPermissions(['microphone']);
    // Counts the microphones the page holds open, so the test can see that none is left open.
    await page.addInitScript(() => {
      const streams: MediaStream[] = [];
      const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        const stream = await ask(constraints);
        streams.push(stream);
        return stream;
      };
      Object.defineProperty(window, '__openMicrophones', { get: () => streams.flatMap((stream) => stream.getTracks()).filter((track) => track.readyState === 'live').length });
    });
    const seen = watch(page, baseURL);
    await open(page);
    await walkTo(page, 'together');
    await expect(voices(page)).toHaveAttribute('data-voices', 'none');
    await expect(voices(page)).toContainText('Γράψε τις φωνές σας');

    await page.getByRole('button', { name: 'Ηχογράφηση' }).click();
    await expect(voices(page)).toHaveAttribute('data-voices', 'recording');
    expect(await page.evaluate(() => (window as unknown as { __openMicrophones: number }).__openMicrophones)).toBe(1);
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Σταμάτα την ηχογράφηση' }).click();
    await expect(voices(page)).toHaveAttribute('data-voices', 'kept');
    await expect(voices(page)).toContainText('Οι φωνές σας γράφτηκαν.');
    await expect(page.getByRole('button', { name: 'Άκου τις φωνές σας' })).toBeVisible();
    // The microphone is closed again.
    expect(await page.evaluate(() => (window as unknown as { __openMicrophones: number }).__openMicrophones)).toBe(0);

    // It is on the device, as sound, and went nowhere else.
    const stored = await page.evaluate(
      () =>
        new Promise<{ type: string; size: number }[]>((resolve, reject) => {
          const opening = indexedDB.open('small-bridges');
          opening.onerror = () => reject(opening.error ?? new Error('cannot open'));
          opening.onsuccess = () => {
            const reading = opening.result.transaction('recordings').objectStore('recordings').getAll();
            reading.onsuccess = () => {
              opening.result.close();
              resolve((reading.result as { sound: Blob }[]).map(({ sound }) => ({ type: sound.type, size: sound.size })));
            };
          };
        }),
    );
    expect(stored).toHaveLength(1);
    expect(stored[0]?.type).toMatch(/^audio\//);
    expect(stored[0]?.size).toBeGreaterThan(0);
    expect(seen.elsewhere).toEqual([]);

    await page.reload();
    await expect(voices(page)).toHaveAttribute('data-voices', 'kept');

    await page.goto('/gonios/paidi');
    await expect(page.getByText(/Υπάρχει μία ηχογράφηση από το «Διαβάζω»/)).toBeVisible();
    await page.getByRole('button', { name: 'Σβήσε την ηχογράφηση' }).click();
    await expect(page.getByText('Δεν υπάρχει ηχογράφηση σε αυτή τη συσκευή.')).toBeVisible();
    await page.goto('/paidi');
    await expect(voices(page)).toHaveAttribute('data-voices', 'none');
    expect(seen.problems).toEqual([]);
  });

  test('when the microphone is refused the board says so plainly and the reading goes on', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
    });
    await open(page);
    await walkTo(page, 'together');
    await page.getByRole('button', { name: 'Ηχογράφηση' }).click();
    await expect(voices(page)).toHaveAttribute('data-voices', 'refused');
    await expect(voices(page)).toContainText('Το μικρόφωνο είναι κλειστό για την εφαρμογή.');
    await turnLine(page).click();
    await turnLine(page).click();
    await expect(goButton(page)).toBeVisible();
  });
});

test.describe('Παίζω', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await walkTo(page, 'see');
  });

  test('the lesson object has hidden in its own picture: half out of sight, with no ring around it', async ({ page }) => {
    const inPicture = await duck(page).getAttribute('transform');
    await walkTo(page, 'play');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Πού κρύφτηκε το παπί;');
    expect(await duck(page).getAttribute('transform')).not.toBe(inPicture);
    // It is drawn beneath the hill, so the hill covers its lower half.
    expect(await duck(page).evaluate((object) => object.parentElement?.nextElementSibling?.tagName)).toBe('g');
    const rings = await board(page, 'play')
      .getByRole('button', { name: 'παπί', exact: true })
      .evaluate((ring) => getComputedStyle(ring).borderTopColor);
    expect(rings).toBe('rgba(0, 0, 0, 0)');
    await expect(page.getByRole('img', { name: 'Εδώ θα φανεί η λέξη' })).toBeVisible();
    await expect(goButton(page)).toHaveCount(0);
  });

  test('looking is never wrong: a thing lifts and says its word, and settles when touched again', async ({ page }) => {
    await walkTo(page, 'play');
    await said(page);
    const cloud = board(page, 'play').locator('g[data-word="σύννεφο"]');
    const settled = await cloud.boundingBox();

    await touch(page, 'σύννεφο');
    await expect(board(page, 'play').locator('button[data-state]')).toHaveText('σύννεφο');
    await expect.poll(async () => (await cloud.boundingBox())?.x).not.toBe(settled?.x);
    expect(await said(page)).toEqual(['σύννεφο']);
    await expect(board(page, 'play').locator('[data-state="sunk"]')).toHaveCount(0);
    await expect(goButton(page)).toHaveCount(0);

    await board(page, 'play').getByRole('button', { name: 'σύννεφο', exact: true }).first().press('Enter');
    await expect.poll(async () => Math.round((await cloud.boundingBox())?.x ?? 0)).toBe(Math.round(settled?.x ?? -1));
    await expect(page.getByRole('img', { name: 'Εδώ θα φανεί η λέξη' })).toBeVisible();
  });

  test('touching the lesson object finds it: its word is said and shown, and the way on appears', async ({ page }) => {
    await walkTo(page, 'play');
    await said(page);
    await touch(page, 'παπί');
    expect(await said(page)).toEqual(['παπί']);
    await expect(board(page, 'play').locator('button[data-state]')).toHaveText('παπί');
    await expect(goButton(page)).toHaveText('Πάμε στο «Δείχνω»');
    // Found, it stands in front of the hill with a ring like the other things.
    expect(await duck(page).evaluate((object) => object.parentElement?.nextElementSibling)).toBeNull();
  });

  test('can be played from a keyboard', async ({ page }) => {
    await walkTo(page, 'play');
    await board(page, 'play').getByRole('button', { name: 'παπί', exact: true }).press('Enter');
    await expect(goButton(page)).toBeVisible();
  });
});

test.describe('Δείχνω', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await walkTo(page, 'show');
    await said(page);
  });

  test('shows the picture as a small stage with its caption and the child as presenter', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Δείξε το σε κάποιον.');
    await expect(page.getByRole('img', { name: /^Η εικόνα σαν μικρή σκηνή/ })).toBeVisible();
    await expect(board(page, 'show').getByText('ΚΑΙΡΟΣ', { exact: true })).toBeVisible();
    await expect(board(page, 'show').getByText('Σήμερα στη λίμνη: βροχή και ένα παπί!')).toBeVisible();
    await expect(board(page, 'show').getByText('Παρουσιάζει ο Γιάννης')).toBeVisible();
    await expect(goButton(page)).toHaveCount(0);
  });

  test('«Το λέω δυνατά» has the app say the caption; «Το έδειξα» ends the lesson', async ({ page }) => {
    await page.getByRole('button', { name: 'Το λέω δυνατά' }).click();
    expect(await said(page)).toEqual(['Σήμερα στη λίμνη: βροχή και ένα παπί!']);
    await expect(board(page, 'show')).toBeVisible();
    await page.getByRole('button', { name: 'Το έδειξα' }).click();
    await expect(board(page, 'end')).toBeVisible();
    await expect(bridge(page).locator('li[data-state="crossed"]')).toHaveCount(8);
  });
});
