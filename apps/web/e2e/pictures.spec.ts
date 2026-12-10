import { expect, test, type Page } from '@playwright/test';
import { ACCOUNT, newAddress, signIn, typeAddressAndCode } from './support/family';
import { keptPreparation } from './support/lesson';
import { expectAccessible, expectFingerSized, expectFitsWidth, expectStillAndPlain } from './support/rules';

/**
 * Milestone 3: a picture about what the child loves, in the guardian's own
 * words (boards G03 and G04). The tests run against the real API with a
 * stand-in for the model: it reaches nobody, draws a hill, a tree, a house
 * and the sun in three arrangements, and misbehaves on purpose for a few
 * words (apps/api/src/e2e-server.ts). A family there may ask for three
 * pictures a day.
 */
const PICTURES = '/gonios/logariasmos/eikones';
const INTEREST = '/gonios/mathimata/papi/endiaferon';
const PREVIEW = '/gonios/mathimata/papi/proepiskopisi';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const chips = (page: Page) => page.getByRole('group', { name: 'Αυτά που αγαπά' });
const own = (page: Page) => page.getByLabel('Ή γράψε το με δικά σου λόγια');
const make = (page: Page) => page.getByRole('button', { name: 'Φτιάξε την εικόνα' });
const another = (page: Page) => page.getByRole('button', { name: 'Άλλη εκδοχή' });
const approve = (page: Page) => page.getByRole('button', { name: 'Το εγκρίνω' });
const stop = (page: Page) => page.getByRole('button', { name: 'Σταμάτα' });
const sentence = (page: Page) => page.getByLabel('Η ΠΡΟΤΑΣΗ ΚΑΤΩ ΑΠΟ ΤΗΝ ΕΙΚΟΝΑ');
const preview = (page: Page) => page.getByRole('main').getByRole('img');

/** Words nobody else asks about, so the stand-in starts with its first arrangement. Digits are allowed in an interest. */
const words = (about: string) => `${about} ${Math.floor(Math.random() * 1e9)}`;

/** A guardian with a family of their own, on the page that asks what the child loves. */
async function signedIn(page: Page, path = INTEREST): Promise<void> {
  await signIn(page, newAddress());
  await page.goto(path);
  // The app shows nothing until it has brought the device and the account together; only then is the device's storage settled.
  await expect(title(page)).toBeVisible();
}

/** From the interest page: own words, and the picture made from them. */
async function ask(page: Page, about: string): Promise<void> {
  await own(page).fill(about);
  await make(page).click();
}

/** What the server holds for this family's lesson. */
async function onServer(page: Page): Promise<{ interest: string; approved: boolean } | null> {
  const family = (await (await page.request.get('/api/family')).json()) as { preparations: { lessonId: string; draft: { interest: string }; approval: unknown }[] };
  const mine = family.preparations.find((one) => one.lessonId === 'papi');
  return mine ? { interest: mine.draft.interest, approved: mine.approval !== null } : null;
}

test.describe('what the guardian is told', () => {
  test('before writing anything: where the words go, and that names should stay out', async ({ page }) => {
    const calls: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/')) calls.push(request.url());
    });
    await page.goto(INTEREST);
    await expect(own(page)).toHaveValue('');
    await expect(page.getByRole('main')).toContainText('Ό,τι γράψεις εδώ πηγαίνει σε υπηρεσία τεχνητής νοημοσύνης, μαζί με τη λέξη του μαθήματος');
    await expect(page.getByRole('main')).toContainText('Το όνομα του παιδιού δεν πηγαίνει. Μη γράψεις ονόματα.');
    await expectAccessible(page);
    await expectFingerSized(page);
    await expectFitsWidth(page);

    await page.getByRole('link', { name: 'Τι στέλνεται' }).click();
    await expect(page).toHaveURL(new RegExp(`${PICTURES}\\?`));
    await expect(title(page)).toHaveText('Εικόνες από δικά σου λόγια');
    const main = page.getByRole('main');
    await expect(main).toContainText('Το παιδί δεν βλέπει τίποτα πριν το εγκρίνεις.');
    await expect(main).toContainText('Το αντικείμενο του μαθήματος το ζωγραφίζει πάντα η εφαρμογή.');
    await expect(main).toContainText('Στέλνονται μόνο η λέξη του μαθήματος και αυτό που έγραψες');
    await expect(main).toContainText('Δεν στέλνονται το όνομα του παιδιού, το email σου');
    await expect(main).toContainText('Η υπηρεσία μπορεί να βρίσκεται έξω από την Ευρωπαϊκή Ένωση.');
    await expect(main).toContainText('χρειάζεται λογαριασμός οικογένειας');
    await expectAccessible(page);
    await expectFingerSized(page);
    await expectFitsWidth(page);
    await expectStillAndPlain(page);

    // Reading about it asked the server nothing, and the way back is to where the guardian was.
    expect(calls).toEqual([]);
    await page.getByRole('link', { name: 'Πίσω' }).click();
    await expect(page).toHaveURL(new RegExp(`${INTEREST}$`));
  });

  test('signed in: who is asked, and how many pictures are left today', async ({ page }) => {
    await signedIn(page, PICTURES);
    const main = page.getByRole('main');
    await expect(main).toContainText('Τις εικόνες τις προτείνει: δοκιμαστική γεννήτρια, χωρίς τεχνητή νοημοσύνη.');
    await expect(main).toContainText('Μπορείς να ζητήσεις ακόμα 3 εικόνες, από τις 3 της ημέρας.');
    await expectAccessible(page);
    await expectFingerSized(page);
    await expectFitsWidth(page);

    await page.goto(ACCOUNT);
    await page.getByRole('link', { name: 'Εικόνες από δικά σου λόγια' }).click();
    await expect(title(page)).toHaveText('Εικόνες από δικά σου λόγια');
  });
});

test.describe('own words or a saved interest', () => {
  test('writing lets go of the chip, and choosing a chip clears the words', async ({ page }) => {
    await page.goto('/gonios/mathimata/pita/endiaferon');
    await expect(chips(page).getByRole('button', { pressed: true })).toHaveText('Δελτίο καιρού');
    await own(page).fill('Του αρέσουν τα αεροπλάνα.');
    await expect(chips(page).getByRole('button', { pressed: true })).toHaveCount(0);
    await expect(make(page)).toBeEnabled();

    await chips(page).getByRole('button', { name: 'Τρένα' }).click();
    await expect(own(page)).toHaveValue('');
    await expect(chips(page).getByRole('button', { pressed: true })).toHaveText('Τρένα');

    // Words that say nothing are no interest, and with no chip there is nothing to make a picture about.
    await own(page).fill('!!!');
    await expect(make(page)).toBeDisabled();
    // No more room than a sentence.
    await own(page).fill('α'.repeat(300));
    expect((await own(page).inputValue()).length).toBe(120);
  });

  test('without an account, own words lead to signing in and wait there for the way back', async ({ page }) => {
    const about = words('τα αεροπλάνα');
    await page.goto(INTEREST);
    await ask(page, about);
    await expect(page).toHaveURL(new RegExp(`${ACCOUNT}\\?`));
    await expect(page.getByRole('main')).toContainText('για εικόνες από δικά σου λόγια');

    await typeAddressAndCode(page, newAddress());
    await page.getByRole('link', { name: 'Πίσω' }).click();
    await expect(page).toHaveURL(new RegExp(`${INTEREST}$`));
    await expect(own(page)).toHaveValue(about);
    await make(page).click();
    await expect(page).toHaveURL(new RegExp(`${PREVIEW}$`));
    await expect(sentence(page)).toHaveValue('Το παπί είναι κοντά στο δέντρο.');
  });
});

test.describe('a picture in the guardian’s own words', () => {
  test('comes back for the guardian to look at, with the lesson’s object drawn by the app, and reaches the child only once approved', async ({ page }) => {
    const about = words('τα αεροπλάνα');
    await signedIn(page);
    await ask(page, `  ${about}  `);
    await expect(page).toHaveURL(new RegExp(`${PREVIEW}$`));
    await expect(title(page)).toHaveText('Δες το πριν το δει ο Γιάννης');
    await expect(preview(page)).toHaveAccessibleName('Ένας λόφος με ένα δέντρο και ένα σπίτι. Ψηλά είναι ο ήλιος.');
    await expect(page.locator('[data-lesson-object="duck"]')).toHaveCount(1);
    await expect(sentence(page)).toHaveValue('Το παπί είναι κοντά στο δέντρο.');
    await expect(sentence(page)).toHaveAccessibleDescription('Η λέξη «παπί» είναι μέσα στην πρόταση.');
    await expectAccessible(page);
    await expectFingerSized(page);
    await expectFitsWidth(page);
    await expectStillAndPlain(page);

    // Nobody has approved it, here or on the server, and it cannot be opened for the child.
    await expect.poll(() => keptPreparation(page, 'papi')).toEqual({ interest: about, sentence: 'Το παπί είναι κοντά στο δέντρο.', approved: false });
    expect(await onServer(page)).toEqual({ interest: about, approved: false });
    await page.goto('/gonios/mathimata/papi/etoimo');
    await expect(page).toHaveURL(new RegExp(`${PREVIEW}$`));

    // The guardian's own words on it, and their approval.
    await sentence(page).fill('Το παπί κάθεται κοντά στο δέντρο.');
    await approve(page).click();
    await expect(title(page)).toHaveText('Το μάθημα είναι έτοιμο');
    await expect(page.getByRole('definition').nth(1)).toHaveText(about.replace(/^τα /, ''));
    await expect.poll(() => onServer(page)).toEqual({ interest: about, approved: true });

    await page.getByRole('button', { name: 'Άνοιξέ το σε αυτή τη συσκευή' }).click();
    await expect(page).toHaveURL(/\/paidi$/);
  });

  test('is still there in the guardian’s words when they come back to the first page, and is not asked for twice', async ({ page }) => {
    const about = words('οι γάτες');
    await signedIn(page);
    await ask(page, about);
    await expect(sentence(page)).toHaveValue('Το παπί είναι κοντά στο δέντρο.');
    await page.reload();
    await page.getByRole('link', { name: 'Πίσω' }).click();
    await expect(own(page)).toHaveValue(about);
    await expect(chips(page).getByRole('button', { pressed: true })).toHaveCount(0);
    await make(page).click();
    // The same picture: another one is asked for with «Άλλη εκδοχή», not by coming back.
    await expect(sentence(page)).toHaveValue('Το παπί είναι κοντά στο δέντρο.');
    await page.goto(PICTURES);
    await expect(page.getByRole('main')).toContainText('ακόμα 2 εικόνες');

    // What the child loves is the child's, not one lesson's: the next lesson starts from the same words.
    await page.goto('/gonios/mathimata/pita/endiaferon');
    await expect(own(page)).toHaveValue(about);
    await expect(chips(page).getByRole('button', { pressed: true })).toHaveCount(0);
  });

  test('«Άλλη εκδοχή» brings another picture about the same thing, with its own words, unapproved', async ({ page }) => {
    const about = words('τα καράβια');
    await signedIn(page);
    await ask(page, about);
    await sentence(page).fill('Το παπί μου.');
    await another(page).click();
    await expect(preview(page)).toHaveAccessibleName('Ένα σπίτι και ένα δέντρο πάνω σε έναν λόφο. Ο ήλιος είναι ψηλά.');
    await expect(sentence(page)).toHaveValue('Το παπί είναι δίπλα στο σπίτι.');
    await expect(page.locator('[data-lesson-object="duck"]')).toHaveCount(1);
    await expect.poll(() => keptPreparation(page, 'papi')).toEqual({ interest: about, sentence: 'Το παπί είναι δίπλα στο σπίτι.', approved: false });
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('«Άλλη εκδοχή» of a picture the team checked asks for one about the same interest, and takes the approval away', async ({ page }) => {
    await signedIn(page, PREVIEW);
    await expect(sentence(page)).toHaveValue('Το παπί κρατά μια ομπρέλα.');
    await another(page).click();
    await expect(sentence(page)).toHaveValue(/^Το παπί είναι /);
    await expect.poll(async () => (await keptPreparation(page, 'papi'))?.sentence).toMatch(/^Το παπί είναι /);
    expect(await keptPreparation(page, 'papi')).toMatchObject({ interest: 'το δελτίο καιρού', approved: false });
    // Choosing the saved interest again is the work done so far, not the team's picture.
    await page.getByRole('link', { name: 'Πίσω' }).click();
    await expect(chips(page).getByRole('button', { pressed: true })).toHaveText('Δελτίο καιρού');
  });

  test('«Άλλη εκδοχή» without an account leads to signing in, and back to the picture', async ({ page }) => {
    await page.goto(PREVIEW);
    await another(page).click();
    await expect(page).toHaveURL(new RegExp(`${ACCOUNT}\\?`));
    await page.getByRole('link', { name: 'Πίσω' }).click();
    await expect(page).toHaveURL(new RegExp(`${PREVIEW}$`));
    await expect(sentence(page)).toHaveValue('Το παπί κρατά μια ομπρέλα.');
  });
});

test.describe('while a picture is being made', () => {
  test('the page says so in a sentence, nothing moves, and the guardian can stop it', async ({ page }) => {
    await signedIn(page);
    await ask(page, words('κάτι που έρχεται αργά'));
    await expect(page.getByRole('status')).toHaveText('Ετοιμάζω ιστορία και εικόνα. Παίρνει έως ένα λεπτό.');
    await expect(own(page)).toBeDisabled();
    await expect(make(page)).toHaveCount(0);
    await expectStillAndPlain(page);
    await expectAccessible(page);
    await expectFingerSized(page);
    await expectFitsWidth(page);

    await stop(page).click();
    await expect(page.getByRole('alert')).toHaveText('Σταμάτησε. Δεν έγινε καινούρια εικόνα.');
    await expect(page).toHaveURL(new RegExp(`${INTEREST}$`));
    await expect(own(page)).toBeEnabled();

    // The server stopped too: the next one is not turned away as a second at once.
    await ask(page, words('τα αεροπλάνα'));
    await expect(page).toHaveURL(new RegExp(`${PREVIEW}$`));
  });

  test('leaving the page stops it', async ({ page }) => {
    await signedIn(page);
    await ask(page, words('κάτι που έρχεται αργά'));
    await expect(stop(page)).toBeVisible();
    await page.getByRole('link', { name: 'Πίσω' }).click();
    await expect(page).toHaveURL(/\/gonios\/mathimata$/);
    await page.goto(INTEREST);
    await ask(page, words('τα αεροπλάνα'));
    await expect(page).toHaveURL(new RegExp(`${PREVIEW}$`));
  });
});

test.describe('when no picture comes', () => {
  const CASES = [
    { name: 'an interest that cannot become a lesson', about: 'τα ηφαίστεια', says: 'Αυτό το ενδιαφέρον δεν μπόρεσε να γίνει μάθημα. Γράψε το αλλιώς.' },
    { name: 'an answer that is not a picture', about: 'τα χαλασμένα', says: 'Η απάντηση δεν ήρθε σωστά. Δοκίμασε ξανά.' },
    { name: 'a service that does not answer', about: 'μια βλάβη', says: 'Η υπηρεσία που φτιάχνει τις εικόνες δεν απαντά τώρα. Δοκίμασε σε λίγο.' },
  ];
  for (const { name, about, says } of CASES) {
    test(`${name}: the page says why in a sentence, and what was there stays as it was`, async ({ page }) => {
      await signedIn(page);
      const before = await keptPreparation(page, 'papi');
      const there = await onServer(page);
      await ask(page, about);
      await expect(page.getByRole('alert')).toHaveText(says);
      await expect(page).toHaveURL(new RegExp(`${INTEREST}$`));
      await expect(own(page)).toHaveValue(about);
      await expect(make(page)).toBeEnabled();
      expect(await keptPreparation(page, 'papi')).toEqual(before);
      expect(await onServer(page)).toEqual(there);
      await expectAccessible(page);
      await expectFitsWidth(page);
      await expectStillAndPlain(page);
    });
  }

  test('a service that did not answer takes nothing from the day’s pictures', async ({ page }) => {
    await signedIn(page);
    await ask(page, 'μια βλάβη');
    await expect(page.getByRole('alert')).toBeVisible();
    await page.goto(PICTURES);
    await expect(page.getByRole('main')).toContainText('ακόμα 3 εικόνες');
  });

  test('after the day’s pictures, the page says when the next one can be made', async ({ page }) => {
    const about = words('τα καράβια');
    await signedIn(page);
    await ask(page, about);
    await expect(sentence(page)).toHaveValue('Το παπί είναι κοντά στο δέντρο.');
    await another(page).click();
    await expect(sentence(page)).toHaveValue('Το παπί είναι δίπλα στο σπίτι.');
    await another(page).click();
    await expect(sentence(page)).toHaveValue('Το παπί είναι κάτω από τον ήλιο.');

    await another(page).click();
    await expect(page.getByRole('alert')).toContainText(/^Για σήμερα έγιναν όλες οι εικόνες που μπορούν να γίνουν\. Η επόμενη μπορεί να γίνει: \S+ \d{2}:\d{2}\./);
    // The picture that was there is still there, and can be approved.
    await expect(sentence(page)).toHaveValue('Το παπί είναι κάτω από τον ήλιο.');
    await expect(approve(page)).toBeEnabled();
    await expectAccessible(page);
    await expectFingerSized(page);
    await expectFitsWidth(page);

    await page.getByRole('alert').getByRole('link', { name: 'Ρυθμίσεις για τις εικόνες' }).click();
    await expect(page.getByRole('main')).toContainText(/Μπορείς να ζητήσεις ακόμα 0 εικόνες, από τις 3 της ημέρας\. Η επόμενη μπορεί να γίνει: \S+ \d{2}:\d{2}\./);
    await page.getByRole('link', { name: 'Πίσω' }).click();
    await expect(page).toHaveURL(new RegExp(`${PREVIEW}$`));
  });
});

test.describe('the family’s own key', () => {
  const KEY = 'sk-test-0123456789abcdefghijklmnopwxyz';
  const key = (page: Page) => page.getByLabel('ΤΟ ΚΛΕΙΔΙ');
  const keep = (page: Page) => page.getByRole('button', { name: 'Φύλαξε το κλειδί' });
  const services = (page: Page) => page.getByRole('group', { name: 'Υπηρεσία' });

  test('goes in once and is never shown again: only whose it is and how it ends', async ({ page }) => {
    await signedIn(page, PICTURES);
    await expect(services(page).getByRole('button')).toHaveText(['Claude (Anthropic)', 'OpenAI', 'Gemini (Google)']);
    await expect(key(page)).toHaveAttribute('type', 'password');
    await expect(keep(page)).toBeDisabled();

    await key(page).fill('δεν είναι κλειδί');
    await keep(page).click();
    await expect(key(page)).toHaveAccessibleDescription('Αυτό δεν μοιάζει με κλειδί. Αντίγραψέ το ολόκληρο, χωρίς κενά.');

    await services(page).getByRole('button', { name: 'OpenAI' }).click();
    await key(page).fill(`  ${KEY} `);
    await keep(page).click();
    await expect(page.getByRole('definition')).toHaveText(['OpenAI', 'τελειώνει σε wxyz']);
    await expect(key(page)).toHaveCount(0);
    const main = page.getByRole('main');
    await expect(main).toContainText('Τις εικόνες τις προτείνει: OpenAI.');
    // With its own key a family has no day's count.
    await expect(main).not.toContainText('της ημέρας');
    await expectAccessible(page);
    await expectFingerSized(page);
    await expectFitsWidth(page);

    // Not on the page, not on the device, not in anything the server gives back.
    await page.reload();
    await expect(page.getByRole('definition')).toHaveText(['OpenAI', 'τελειώνει σε wxyz']);
    expect(await page.content()).not.toContain(KEY);
    const held = await page.evaluate(async () => {
      const names = (await indexedDB.databases()).map((one) => one.name ?? '');
      const dumps = await Promise.all(
        names.map(
          (name) =>
            new Promise<string>((resolve) => {
              const open = indexedDB.open(name);
              open.onsuccess = () => {
                const db = open.result;
                const stores = [...db.objectStoreNames];
                if (stores.length === 0) return resolve('');
                const tx = db.transaction(stores);
                const parts: string[] = [];
                for (const store of stores) tx.objectStore(store).getAll().onsuccess = (event) => parts.push(JSON.stringify((event.target as IDBRequest).result));
                tx.oncomplete = () => resolve(parts.join());
              };
            }),
        ),
      );
      return dumps.join() + JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    });
    expect(held).not.toContain(KEY);
    for (const path of ['/api/family', '/api/family/ai', '/api/family/export']) expect(await (await page.request.get(path)).text()).not.toContain(KEY);

    // Pictures are made with it.
    await page.goto(INTEREST);
    await ask(page, words('τα αεροπλάνα'));
    await expect(page).toHaveURL(new RegExp(`${PREVIEW}$`));

    // And it can be taken away again.
    await page.goto(PICTURES);
    await page.getByRole('button', { name: 'Αφαίρεσε το κλειδί' }).click();
    await expect(key(page)).toBeVisible();
    await expect(page.getByRole('main')).toContainText('ακόμα 3 εικόνες');
  });

  test('a key the service does not take is said in a sentence, with the way to where it is changed', async ({ page }) => {
    await signedIn(page, PICTURES);
    await key(page).fill('sk-test-0123456789abcdefghij-wrong');
    await keep(page).click();
    await expect(page.getByRole('definition').last()).toHaveText('τελειώνει σε rong');

    await page.goto(INTEREST);
    await ask(page, words('τα αεροπλάνα'));
    await expect(page.getByRole('alert')).toContainText('Το δικό σου κλειδί δεν έγινε δεκτό από την υπηρεσία. Δες το στις ρυθμίσεις.');
    await page.getByRole('alert').getByRole('link', { name: 'Ρυθμίσεις για τις εικόνες' }).click();
    await expect(title(page)).toHaveText('Εικόνες από δικά σου λόγια');
    await page.getByRole('button', { name: 'Αφαίρεσε το κλειδί' }).click();
    await page.getByRole('link', { name: 'Πίσω' }).click();
    await expect(page).toHaveURL(new RegExp(`${INTEREST}$`));
  });
});
