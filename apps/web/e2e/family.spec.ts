import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { ACCOUNT, mailedCode, newAddress, prepare, sendButton, showCode, signIn, typeAddressAndCode, typeTabletCode } from './support/family';
import { board, keptPreparation, stored, walkTo, PITA } from './support/lesson';
import { expectAccessible, expectFingerSized, expectFitsWidth, expectStillAndPlain, watch } from './support/rules';

/**
 * Milestone 2c: an account for the family, pairing the child's tablet, and
 * sending a prepared lesson to it. The tests run against the real API (on a
 * database inside its own process, with mail kept in memory). A second
 * device is a second browser with storage of its own.
 */
const title = (page: Page) => page.getByRole('heading', { level: 1 });

/** Another device: nothing stored, no cookies. */
async function otherDevice(browser: Browser, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, hasTouch: true, locale: 'el-GR', timezoneId: 'Europe/Athens' });
  return context.newPage();
}
const TABLET = { width: 1180, height: 820 };
const PHONE = { width: 390, height: 844 };

test.describe('a device with no account', () => {
  test('never talks to the server, on any page of the notebook or the lesson', async ({ page }) => {
    const calls: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/')) calls.push(request.url());
    });
    for (const path of ['/', '/paidi', '/gonios', '/gonios/mathimata', '/gonios/paidi', ACCOUNT, '/syskevi']) await page.goto(path, { waitUntil: 'networkidle' });
    await prepare(page, 'πίτα', 'Τρένα');
    expect(calls).toEqual([]);
  });

  test('is told what an account is for and what would be kept, before anything is asked', async ({ page }) => {
    await page.goto('/gonios/paidi');
    await page.getByRole('link', { name: /^Λογαριασμός/ }).click();
    await expect(page).toHaveURL(new RegExp(`${ACCOUNT}$`));
    await expect(title(page)).toHaveText('Λογαριασμός οικογένειας');
    await expect(page.getByRole('main')).toContainText('Χωρίς λογαριασμό, όλα μένουν σε αυτή τη συσκευή');
    await expect(page.getByRole('main')).toContainText('κρατάμε το email σου, το μικρό όνομα και τις ρυθμίσεις του παιδιού, τι αγαπά, τα μαθήματα που ετοιμάζεις, τις ηχογραφήσεις της φωνής σου και πότε ζήτησες εικόνες από δικά σου λόγια. Τίποτε άλλο.');
    await expect(page.getByRole('button', { name: 'Στείλε μου κωδικό' })).toBeDisabled();
    await expectAccessible(page);
    await expectFingerSized(page);
    await expectFitsWidth(page);
  });
});

test.describe('signing in', () => {
  test('takes an address and the code mailed to it: no password, no name', async ({ page }) => {
    const email = newAddress();
    await page.goto(ACCOUNT);
    await page.getByLabel('ΤΟ EMAIL ΣΟΥ').fill('δεν είναι διεύθυνση');
    await page.getByRole('button', { name: 'Στείλε μου κωδικό' }).click();
    await expect(page.getByText('Αυτό δεν είναι διεύθυνση email.')).toBeVisible();

    await page.getByLabel('ΤΟ EMAIL ΣΟΥ').fill(`  ${email.toUpperCase()} `);
    await page.getByRole('button', { name: 'Στείλε μου κωδικό' }).click();
    await expect(title(page)).toHaveText('Γράψε τον κωδικό');
    await expect(page.getByRole('main')).toContainText(`Αν το ${email} είναι σωστό`);
    await expect(page.getByRole('textbox')).toHaveCount(1);
    await expectAccessible(page);

    // A wrong code is refused in a sentence, and the right one still works after it.
    const code = await mailedCode(page.request, email);
    await page.getByLabel('ΚΩΔΙΚΟΣ', { exact: true }).fill(code === '000000' ? '111111' : '000000');
    await page.getByRole('button', { name: 'Σύνδεση' }).click();
    await expect(page.getByText('Ο κωδικός δεν είναι σωστός.')).toBeVisible();
    await page.getByLabel('ΚΩΔΙΚΟΣ', { exact: true }).fill(`${code.slice(0, 3)} ${code.slice(3)}`);
    await page.getByRole('button', { name: 'Σύνδεση' }).click();
    await expect(title(page)).toHaveText('Ο λογαριασμός σου');
    await expect(page.getByRole('main')).toContainText(email);
    await expectAccessible(page);
    await expectFingerSized(page);
    await expectFitsWidth(page);
    await expectStillAndPlain(page);

    // The session is a cookie that scripts cannot read; the device remembers only the address.
    expect(await page.evaluate(() => document.cookie)).toBe('');
    const cookies = await page.context().cookies();
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toMatchObject({ name: '__Host-sb', httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
    await page.goto('/gonios/paidi');
    await expect(page.getByRole('link', { name: /^Λογαριασμός/ })).toContainText(email);
  });

  test('a new family takes what is on the device; another device that signs in gets the family’s work', async ({ page, browser }) => {
    const email = newAddress();
    await page.goto('/gonios/paidi');
    await page.getByRole('group', { name: 'ΗΧΟΣ' }).getByRole('button', { name: 'Χαμηλά' }).click();
    // The next step loads a page afresh. A browser drops a write that is not finished when its page is left, and
    // nobody leaves within a millisecond of a tap: the test waits, as a person would, until the device holds it.
    await expect.poll(async () => ((await stored(page, 'settings', 'child')) as { value: { sound: string } } | null)?.value.sound).toBe('low');
    await prepare(page, 'πίτα', 'Τρένα');
    await signIn(page, email);
    // The family holds what was on the device before anyone else signs in.
    expect(((await (await page.request.get('/api/family')).json()) as { child: { sound: string } }).child.sound).toBe('low');

    const second = await otherDevice(browser, PHONE);
    await signIn(second, email);
    await second.goto('/gonios/paidi');
    await expect(second.getByRole('group', { name: 'ΗΧΟΣ' }).getByRole('button', { pressed: true })).toHaveText('Χαμηλά');
    expect(await keptPreparation(second, 'pita')).toMatchObject({ interest: 'τα τρένα', approved: true });
    // The class lesson's picture was only checked by the team. With an account, a guardian approves every picture.
    expect(await keptPreparation(second, 'papi')).toMatchObject({ approved: false });
    await second.goto('/gonios/mathimata');
    await second.getByRole('main').getByRole('link', { name: /^πίτα/ }).click();
    await expect(title(second)).toHaveText('Το μάθημα είναι έτοιμο');
    await second.context().close();
  });

  test('what the guardian changes afterwards reaches the account, also after a while with no connection', async ({ page, context, browser }) => {
    const email = newAddress();
    await signIn(page, email);
    // Once the app is on the device, its pages open with no connection.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await context.setOffline(true);
    await page.goto('/gonios/paidi');
    await page.getByRole('group', { name: 'ΚΙΝΗΣΗ' }).getByRole('button', { name: 'Ακίνητα' }).click();
    await page.getByRole('link', { name: /^Λογαριασμός/ }).click();
    await expect(page.getByText('Οι τελευταίες αλλαγές δεν έχουν φτάσει στον λογαριασμό.')).toBeVisible();
    await expect(page.getByText('Δεν υπάρχει σύνδεση αυτή τη στιγμή, και τα tablet δεν φαίνονται.')).toBeVisible();

    await context.setOffline(false);
    await expect(page.getByText('Οι τελευταίες αλλαγές δεν έχουν φτάσει στον λογαριασμό.')).toBeHidden();
    const second = await otherDevice(browser, PHONE);
    await signIn(second, email);
    await second.goto('/gonios/paidi');
    await expect(second.getByRole('group', { name: 'ΚΙΝΗΣΗ' }).getByRole('button', { pressed: true })).toHaveText('Ακίνητα');
    await second.context().close();
  });

  test('signing out ends the session and leaves the device as it is', async ({ page }) => {
    const email = newAddress();
    await prepare(page, 'πίτα', 'Τρένα');
    await signIn(page, email);
    await page.getByRole('button', { name: 'Αποσύνδεση' }).click();
    await expect(title(page)).toHaveText('Λογαριασμός οικογένειας');
    expect(await page.context().cookies()).toEqual([]);
    expect((await page.request.get('/api/family')).status()).toBe(401);
    expect(await keptPreparation(page, 'pita')).toMatchObject({ interest: 'τα τρένα', approved: true });
  });

  test('the way back from the account page stays inside the notebook, whatever the address says', async ({ page }) => {
    await page.goto(`${ACCOUNT}?epistrofi=${encodeURIComponent('https://example.org/')}`);
    await expect(page.getByRole('link', { name: 'Πίσω' })).toHaveAttribute('href', '/gonios/paidi');
    await page.goto(`${ACCOUNT}?epistrofi=${encodeURIComponent('//example.org')}`);
    await expect(page.getByRole('link', { name: 'Πίσω' })).toHaveAttribute('href', '/gonios/paidi');
    await page.goto(`${ACCOUNT}?epistrofi=${encodeURIComponent('/gonios/mathimata/pita/etoimo')}`);
    await expect(page.getByRole('link', { name: 'Πίσω' })).toHaveAttribute('href', '/gonios/mathimata/pita/etoimo');
  });
});

test.describe('sending a lesson to the child’s tablet', () => {
  test('from «έτοιμο»: sign in, pair the tablet by the code it shows, send; the tablet takes the lesson and plays it with no connection', async ({ page: phone, browser }) => {
    test.slow();
    const email = newAddress();
    await prepare(phone, 'πίτα', 'Τρένα');
    await expect(sendButton(phone)).toHaveText('Στείλε στο tablet του Γιάννη');
    await expect(phone.getByRole('button', { name: 'Άνοιξέ το σε αυτή τη συσκευή' })).toBeVisible();

    // No account yet: the button leads to one, and back.
    await sendButton(phone).click();
    await expect(title(phone)).toHaveText('Λογαριασμός οικογένειας');
    await typeAddressAndCode(phone, email);
    await expect(phone.getByText('Δεν έχεις συνδέσει ακόμη tablet.')).toBeVisible();
    await phone.getByRole('link', { name: 'Πίσω' }).click();
    await expect(title(phone)).toHaveText('Το μάθημα είναι έτοιμο');

    // No tablet yet: the button leads to pairing one.
    await sendButton(phone).click();
    await expect(title(phone)).toHaveText('Σύνδεσε το tablet');
    await expectAccessible(phone);

    const tablet = await otherDevice(browser, TABLET);
    const seen = watch(tablet, 'http://localhost:4173');
    const code = await showCode(tablet);
    await expectAccessible(tablet);
    await expectStillAndPlain(tablet);
    await typeTabletCode(phone, code);
    await expect(title(phone)).toHaveText('Το μάθημα είναι έτοιμο');
    // The tablet notices by itself. Nothing was sent to it yet, and it says so.
    await expect(tablet.getByRole('status')).toHaveText(/^Δεν έχει σταλεί ακόμη μάθημα\./);

    await sendButton(phone).click();
    await expect(phone.getByRole('status')).toHaveText('Στάλθηκε. Το tablet θα το πάρει την επόμενη φορά που θα ανοίξει με σύνδεση.');

    // The tablet is opened: it asks once, takes the lesson, and from then on needs no connection.
    await tablet.goto('/paidi');
    await expect(board(tablet, 'start')).toBeVisible();
    await expect(tablet.getByRole('main')).toContainText('πίτα');
    await tablet.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    expect((await stored(tablet, 'packages', 'pita')) as { package: { approval: { by: string }; draft: { interest: string } } }).toMatchObject({
      package: { approval: { by: 'guardian' }, draft: { interest: 'τα τρένα' } },
    });
    await tablet.context().setOffline(true);
    await tablet.reload();
    await expect(board(tablet, 'start')).toBeVisible();
    await walkTo(tablet, 'join', undefined, PITA);
    expect(seen.elsewhere).toEqual([]);
    await tablet.context().setOffline(false);

    // The phone can see that the lesson is on the tablet.
    await phone.goto(ACCOUNT);
    await expect(phone.getByRole('main').getByRole('listitem')).toHaveText(/Tablet 1\s*έχει το μάθημα «πίτα»/);
    await tablet.context().close();
  });

  test('a tablet the guardian removes is emptied the next time it opens', async ({ page: phone, browser }) => {
    const email = newAddress();
    await changeName(phone, 'Άννα');
    await prepare(phone, 'πίτα', 'Τρένα');
    await signIn(phone, email);
    const tablet = await otherDevice(browser, TABLET);
    const code = await showCode(tablet);
    await phone.getByRole('link', { name: 'Πρόσθεσε tablet' }).click();
    await typeTabletCode(phone, code);
    await expect(phone.getByRole('main').getByRole('listitem')).toHaveText(/Tablet 1\s*δεν του έχει σταλεί μάθημα/);
    await phone.goto('/gonios/mathimata/pita/etoimo');
    await sendButton(phone).click();
    await expect(phone.getByRole('status')).toHaveText(/^Στάλθηκε\./);

    await tablet.goto('/paidi');
    await expect(tablet.getByRole('main')).toContainText('Άννα');
    await expect(tablet.getByRole('main')).toContainText('πίτα');

    await phone.goto(ACCOUNT);
    await phone.getByRole('button', { name: 'Αφαίρεση: Tablet 1' }).click();
    await expect(phone.getByText('Δεν έχεις συνδέσει ακόμη tablet.')).toBeVisible();

    await tablet.goto('/paidi');
    await expect(board(tablet, 'start')).toBeVisible();
    await expect(tablet.getByRole('main')).not.toContainText('Άννα');
    await expect(tablet.getByRole('main')).toContainText('παπί');
    expect(await stored(tablet, 'packages', 'pita')).toBeNull();
    expect(await stored(tablet, 'settings', 'link')).toBeNull();
    await tablet.goto('/syskevi');
    await expect(tablet.getByRole('button', { name: 'Δείξε κωδικό' })).toBeVisible();
    await tablet.context().close();
  });

  test('a code that belongs to no tablet is refused in a sentence', async ({ page }) => {
    await signIn(page, newAddress());
    await page.getByRole('link', { name: 'Πρόσθεσε tablet' }).click();
    await typeTabletCode(page, '000 000');
    await expect(page.getByText('Δεν βρέθηκε tablet με αυτόν τον κωδικό.')).toBeVisible();
    await expectAccessible(page);
  });
});

/** The guardian gives the child another name, on the page for it. */
async function changeName(page: Page, name: string): Promise<void> {
  await page.goto('/gonios/paidi/onoma');
  await page.getByLabel('ΤΟ ΟΝΟΜΑ').fill(name);
  await page.getByRole('button', { name: /^Κράτησέ/ }).click();
  await expect(page).toHaveURL(/\/gonios\/paidi$/);
}

test.describe('leaving', () => {
  test('with everything: one file holds all the family keeps', async ({ page }) => {
    const email = newAddress();
    await prepare(page, 'πίτα', 'Τρένα');
    await signIn(page, email);
    const downloading = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Κατέβασε ό,τι κρατάμε' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('mikres-gefyres.json');
    const file = JSON.parse(readFileSync(await download.path(), 'utf8')) as { guardians: unknown; child: { name: { nominative: string } }; preparations: { lessonId: string }[] };
    expect(file.guardians).toEqual([{ email }]);
    expect(file.child.name.nominative).toBe('Γιάννης');
    expect(file.preparations.map((preparation) => preparation.lessonId).sort()).toEqual(['papi', 'pita']);
  });

  test('leaving nothing behind: the account is deleted after one clear question', async ({ page }) => {
    const email = newAddress();
    await signIn(page, email);
    await page.getByRole('button', { name: 'Σβήσε τον λογαριασμό' }).click();
    await expect(title(page)).toHaveText('Να σβηστεί ο λογαριασμός;');
    await expect(page.getByRole('main')).toContainText('Δεν αναιρείται.');
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Όχι, κράτησέ τον' }).click();
    await expect(title(page)).toHaveText('Ο λογαριασμός σου');

    await page.getByRole('button', { name: 'Σβήσε τον λογαριασμό' }).click();
    await page.getByRole('button', { name: 'Ναι, σβήσε τον' }).click();
    await expect(title(page)).toHaveText('Λογαριασμός οικογένειας');
    expect((await page.request.get('/api/family')).status()).toBe(401);
    // The same address starts again from nothing: a new, empty family.
    await typeAddressAndCode(page, email);
    await expect(page.getByText('Δεν έχεις συνδέσει ακόμη tablet.')).toBeVisible();
  });

  test('this device can be emptied: what it kept is gone and it starts as new', async ({ page }) => {
    await changeName(page, 'Άννα');
    await prepare(page, 'πίτα', 'Τρένα');
    await page.goto('/');
    await page.getByRole('link', { name: /^Αυτή η συσκευή/ }).click();
    await expect(title(page)).toHaveText('Αυτή η συσκευή');
    await expectAccessible(page);
    await expectFingerSized(page);
    await page.getByRole('button', { name: 'Σβήσε ό,τι υπάρχει εδώ' }).click();
    await expect(page.getByRole('main')).toContainText('Δεν αναιρείται.');
    await page.getByRole('button', { name: 'Ναι, σβήσε τα' }).click();
    await expect(page.getByRole('status')).toHaveText('Η συσκευή άδειασε.');
    expect(await keptPreparation(page, 'pita')).toBeNull();
    await page.goto('/paidi');
    await expect(page.getByRole('main')).toContainText('Γιάννη');
  });
});
