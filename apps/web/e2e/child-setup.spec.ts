import { expect, test, type Page } from '@playwright/test';
import { PATATA, board, card, goButton, kept, listen, prepareAndOpen, said, stored, walkTo } from './support/lesson';
import { expectAccessible, expectFingerSized, expectNoScore, expectNothingCutOff, expectStillAndPlain } from './support/rules';

/**
 * Setting the app up for one child: the name and its forms, the order of
 * the steps, and writing with keys. The design draws none of these three;
 * they follow the boards next to them (G07, G03, P04b).
 */
test.beforeEach(async ({ page }) => {
  await listen(page);
});

const tabs = (page: Page) => page.getByRole('navigation', { name: 'Ενότητες' });

test.describe('the child’s name', () => {
  test('opens from «Το παιδί» and shows each form in the sentence it is used in', async ({ page }) => {
    await page.goto('/gonios/paidi');
    await page.getByRole('link', { name: 'Όνομα' }).click();
    await expect(page).toHaveURL(/\/gonios\/paidi\/onoma$/);
    await expect(page.getByLabel('ΤΟ ΟΝΟΜΑ')).toHaveValue('Γιάννης');
    await expect(page.getByRole('group', { name: 'ΜΕ «Ο» Ή ΜΕ «Η»' }).getByRole('button', { pressed: true })).toHaveText('ο Γιάννης');
    await expect(page.getByLabel('ΟΤΑΝ ΤΟ ΦΩΝΑΖΟΥΜΕ')).toHaveValue('Γιάννη');
    await expect(page.getByText('Γεια σου, Γιάννη!')).toBeVisible();
    await expect(page.getByLabel('ΟΤΑΝ ΚΑΤΙ ΕΙΝΑΙ ΔΙΚΟ ΤΟΥ')).toHaveValue('Γιάννη');
    await expect(page.getByText('Το μάθημα του Γιάννη')).toBeVisible();
  });

  test('suggests the forms of a new name as it is typed, and the child is greeted with it once it is kept', async ({ page }) => {
    await page.goto('/gonios/paidi/onoma');
    await page.getByLabel('ΤΟ ΟΝΟΜΑ').fill('Μαρία');
    await expect(page.getByRole('group', { name: 'ΜΕ «Ο» Ή ΜΕ «Η»' }).getByRole('button', { pressed: true })).toHaveText('η Μαρία');
    await expect(page.getByLabel('ΟΤΑΝ ΤΟ ΦΩΝΑΖΟΥΜΕ')).toHaveValue('Μαρία');
    await expect(page.getByLabel('ΟΤΑΝ ΚΑΤΙ ΕΙΝΑΙ ΔΙΚΟ ΤΟΥ')).toHaveValue('Μαρίας');
    await expect(page.getByText('Το μάθημα της Μαρίας')).toBeVisible();

    await page.getByRole('button', { name: 'Κράτησέ το' }).click();
    await expect(page).toHaveURL(/\/gonios\/paidi$/);
    await expect(page.getByRole('banner')).toContainText('Μαρία');
    await expect(page.getByRole('link', { name: 'Όνομα' })).toContainText('Μαρία');

    await tabs(page).getByRole('link', { name: 'Σημειώσεις' }).click();
    await page.getByRole('button', { name: 'Άνοιξε το μάθημα «παπί»' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Γεια σου, Μαρία!');
  });

  test('a form the guardian corrects is the one that is used, and it is still there the next time', async ({ page }) => {
    await page.goto('/gonios/paidi/onoma');
    await page.getByLabel('ΤΟ ΟΝΟΜΑ').fill('Στέλιος');
    await expect(page.getByLabel('ΟΤΑΝ ΤΟ ΦΩΝΑΖΟΥΜΕ')).toHaveValue('Στέλιε');
    await page.getByLabel('ΟΤΑΝ ΤΟ ΦΩΝΑΖΟΥΜΕ').fill('Στέλιο');
    await expect(page.getByText('Γεια σου, Στέλιο!')).toBeVisible();
    await expect(page.getByLabel('ΟΤΑΝ ΚΑΤΙ ΕΙΝΑΙ ΔΙΚΟ ΤΟΥ')).toHaveValue('Στέλιου');
    await page.getByRole('button', { name: 'Κράτησέ το' }).click();
    await expect(page.getByRole('link', { name: 'Όνομα' })).toContainText('Στέλιος');

    await page.goto('/paidi');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Γεια σου, Στέλιο!');
    await page.goto('/gonios/paidi/onoma');
    await expect(page.getByLabel('ΟΤΑΝ ΤΟ ΦΩΝΑΖΟΥΜΕ')).toHaveValue('Στέλιο');
  });

  test('the guardian’s «ο» or «η» wins over the app’s guess', async ({ page }) => {
    await page.goto('/gonios/paidi/onoma');
    await page.getByLabel('ΤΟ ΟΝΟΜΑ').fill('Ίρις');
    const article = page.getByRole('group', { name: 'ΜΕ «Ο» Ή ΜΕ «Η»' });
    await expect(article.getByRole('button', { pressed: true })).toHaveText('ο Ίρις');
    await article.getByRole('button', { name: 'η Ίρις' }).click();
    await expect(page.getByText('Το μάθημα της Ίρις')).toBeVisible();
    await page.getByRole('button', { name: 'Κράτησέ το' }).click();
    await tabs(page).getByRole('link', { name: 'Μαθήματα' }).click();
    await page.getByRole('link', { name: /^πίτα/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Τι αγαπά η Ίρις;');
  });

  test('without a name nothing can be kept, and going back changes nothing', async ({ page }) => {
    await page.goto('/gonios/paidi/onoma');
    await page.getByLabel('ΤΟ ΟΝΟΜΑ').fill('  ');
    await expect(page.getByText('Γράψε το όνομα του παιδιού.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Κράτησέ το' })).toBeDisabled();
    await page.getByLabel('ΤΟ ΟΝΟΜΑ').fill('Άννα');
    await page.getByRole('link', { name: 'Πίσω' }).click();
    await expect(page.getByRole('link', { name: 'Όνομα' })).toContainText('Γιάννης');
    await expect(page.getByRole('banner')).toContainText('Γιάννης');
  });
});

test.describe('the order of the steps', () => {
  const rows = (page: Page) => page.getByRole('listitem');

  test('lists the eight steps; the first cannot go earlier, the seventh cannot go later, and «Δείχνω» does not move', async ({ page }) => {
    await page.goto('/gonios/paidi');
    await page.getByRole('link', { name: 'Η σειρά των βημάτων' }).click();
    await expect(page).toHaveURL(/\/gonios\/paidi\/seira$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Με ποια σειρά περνά τη γέφυρα ο Γιάννης;');
    await expect(rows(page)).toContainText(['Βλέπω', 'Ακούω', 'Λύνω', 'Γράφω', 'Φτιάχνω', 'Διαβάζω', 'Παίζω', 'Δείχνω']);
    await expect(page.getByRole('button', { name: 'Βλέπω: πιο πάνω' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Παίζω: πιο κάτω' })).toBeDisabled();
    await expect(rows(page).last()).toHaveText('8Δείχνωπάντα στο τέλος');
    await expect(rows(page).last().getByRole('button')).toHaveCount(0);
  });

  test('a step moves one place at a time, the same button keeps the focus, and the bridge follows', async ({ page }) => {
    await page.goto('/gonios/paidi/seira');
    const earlier = page.getByRole('button', { name: 'Γράφω: πιο πάνω' });
    await earlier.click();
    await expect(rows(page)).toContainText(['Βλέπω', 'Ακούω', 'Γράφω', 'Λύνω', 'Φτιάχνω', 'Διαβάζω', 'Παίζω', 'Δείχνω']);
    await expect(earlier).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(rows(page)).toContainText(['Γράφω', 'Βλέπω', 'Ακούω', 'Λύνω', 'Φτιάχνω', 'Διαβάζω', 'Παίζω', 'Δείχνω']);
    // At the top the button is switched off, so the focus moves to the other one of the same step.
    await expect(page.getByRole('button', { name: 'Γράφω: πιο κάτω' })).toBeFocused();

    await page.reload();
    await expect(rows(page)).toContainText(['Γράφω', 'Βλέπω', 'Ακούω', 'Λύνω', 'Φτιάχνω', 'Διαβάζω', 'Παίζω', 'Δείχνω']);
    await page.goto('/paidi');
    await page.getByRole('button', { name: 'Ξεκινάμε' }).click();
    await expect(board(page, 'write-trace')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Η σειρά του μαθήματος' }).getByRole('listitem')).toContainText(['Γράφω', 'Βλέπω', 'Ακούω', 'Λύνω', 'Φτιάχνω', 'Διαβάζω', 'Παίζω', 'Δείχνω']);
  });
});

test.describe('Γράφω με τα πλήκτρα', () => {
  const keys = (page: Page) => page.getByRole('group', { name: 'Πλήκτρα' });
  const places = (page: Page) => page.getByRole('group', { name: 'Θέσεις' });
  const empty = (page: Page) => places(page).getByRole('img', { name: 'Κενή θέση' });

  test.beforeEach(async ({ page }) => {
    await page.goto('/gonios/paidi');
    await page.getByRole('group', { name: 'ΠΩΣ ΓΡΑΦΕΙ' }).getByRole('button', { name: 'Πλήκτρα' }).click();
    await tabs(page).getByRole('link', { name: 'Σημειώσεις' }).click();
    await page.getByRole('button', { name: 'Άνοιξε το μάθημα «παπί»' }).click();
    await expect(board(page, 'start')).toBeVisible();
    await walkTo(page, 'made');
    await goButton(page).click();
    await expect(board(page, 'write-keys')).toBeVisible();
    await said(page);
  });

  test('shows the places of the word and the letters of a Greek keyboard in its three rows, and keeps the rules', async ({ page }, testInfo) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Γράψε «παπί» με τα πλήκτρα.');
    await expect(empty(page)).toHaveCount(4);
    await expect(keys(page).getByRole('button')).toHaveCount(25);
    expect(await keys(page).locator('> div').evaluateAll((rows) => rows.map((row) => row.textContent))).toEqual(['ςερτυθιοπ', 'ασδφγηξκλ', 'ζχψωβνμ']);
    await expectAccessible(page);
    await expectStillAndPlain(page);
    await expectNoScore(page);
    await expectNothingCutOff(page);
    if (testInfo.project.name === 'tablet') await expectFingerSized(page);
  });

  // A device voice would say a letter's name, not its sound, so single letters stay silent until they are recorded (Milestone 4).
  test('a key that is not the next letter writes nothing: it lies low, and nothing else happens', async ({ page }) => {
    await card(page, 'τ').click();
    await expect(keys(page).locator('[data-state="sunk"]')).toHaveText('τ');
    await expect(empty(page)).toHaveCount(4);
    expect(await said(page)).toEqual([]);
    await expect(goButton(page)).toHaveCount(0);

    await card(page, 'π').click();
    await expect(keys(page).locator('[data-state="sunk"]')).toHaveCount(0);
    await expect(empty(page)).toHaveCount(3);
    await expectNoScore(page);
  });

  test('the key ι writes the ί of the word, and the last letter says the word', async ({ page }) => {
    for (const key of ['π', 'α', 'π', 'ι']) await card(page, key).click();
    await expect(places(page)).toHaveText('παπί');
    expect(await said(page)).toEqual(['παπί']);
    await expect(goButton(page)).toHaveText('Πάμε στο «Φτιάχνω»');
  });

  test('a real keyboard writes too, by where its keys are, whatever language it is set to', async ({ page }) => {
    await page.keyboard.press('KeyT');
    await expect(keys(page).locator('[data-state="sunk"]')).toHaveText('τ');
    for (const code of ['KeyP', 'KeyA', 'Control+KeyP', 'KeyP', 'KeyI']) await page.keyboard.press(code);
    await expect(places(page)).toHaveText('παπί');
    await goButton(page).click();
    await expect(board(page, 'choose')).toBeVisible();
  });

  test('what is written stays written when the app is closed and opened again', async ({ page }) => {
    for (const key of ['π', 'α']) await card(page, key).click();
    await expect.poll(async () => JSON.stringify((await kept(page))?.context.progress.write)).toContain('"written":2');
    await page.reload();
    await expect(board(page, 'write-keys')).toBeVisible();
    await expect(places(page)).toHaveText('πα');
    await expect(empty(page)).toHaveCount(2);
  });
});

test('a longer word fits the board with keys too', async ({ page }) => {
  test.slow();
  await page.goto('/gonios/paidi');
  await page.getByRole('group', { name: 'ΠΩΣ ΓΡΑΦΕΙ' }).getByRole('button', { name: 'Πλήκτρα' }).click();
  // The page is left by its address next; the device must have kept the choice first.
  await expect.poll(async () => JSON.stringify(await stored(page, 'settings', 'child'))).toContain('"writingMode":"keyboard"');
  await prepareAndOpen(page, 'πατάτα', 'Τρένα');
  await walkTo(page, 'made', undefined, PATATA);
  await goButton(page).click();
  await expect(board(page, 'write-keys')).toBeVisible();
  await expectNothingCutOff(page);
  for (const key of ['π', 'α', 'τ', 'α', 'τ', 'α']) await card(page, key).click();
  await expect(page.getByRole('group', { name: 'Θέσεις' })).toHaveText('πατάτα');
  await expectNothingCutOff(page);
  await expect(goButton(page)).toHaveText('Πάμε στο «Φτιάχνω»');
});
