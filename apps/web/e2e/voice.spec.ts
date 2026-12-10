import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { ACCOUNT, newAddress, prepare, sendButton, showCode, signIn, typeTabletCode } from './support/family';
import { board, card, hear, heard, listen, open, said, stored, walkTo, PITA } from './support/lesson';
import { expectAccessible, expectFingerSized, expectFitsWidth, expectStillAndPlain, watch } from './support/rules';

/**
 * Milestone 4: the guardian's own voice (board G08). A clip is recorded with
 * the browser's stand-in microphone, kept on the device, heard by the child
 * in the lesson in place of the device's voice, and, with an account, sent
 * to the family's tablet with the lesson.
 */
const VOICE = '/gonios/paidi/foni';
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const row = (page: Page, key: string) => page.locator(`li[data-voice="${key}"]`);
const mic = (page: Page, text: string) => page.getByRole('button', { name: `Ηχογράφηση: ${text}`, exact: true });
const end = (page: Page, text: string) => page.getByRole('button', { name: `Τέλος ηχογράφησης: ${text}`, exact: true });

interface KeptClip {
  clip: { kind: string; text: string; type: string; size: number; clip: string };
  sound?: unknown;
  sent: boolean;
}
const keptClip = async (page: Page, key: string) => (await stored(page, 'voice', key)) as KeptClip | null;

/** Says «text» into the microphone: a press to start, a moment of sound, a press to end. Ends with the clip on the device. */
async function record(page: Page, key: string, text: string): Promise<void> {
  await mic(page, text).click();
  await expect(row(page, key)).toContainText('Γράφω. Πάτα ξανά όταν το πεις.');
  await page.waitForTimeout(400);
  await end(page, text).click();
  await expect(row(page, key)).toContainText('Η φωνή σου');
  await expect.poll(async () => (await keptClip(page, key))?.sound !== undefined).toBe(true);
}

async function otherDevice(browser: Browser, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, hasTouch: true, locale: 'el-GR', timezoneId: 'Europe/Athens' });
  return context.newPage();
}

test.describe('«Η φωνή σου»', () => {
  test('lists the letters, the syllables and the word of the lesson, none of them recorded', async ({ page }) => {
    await page.goto('/gonios/paidi');
    await page.getByRole('link', { name: 'Η φωνή σου' }).click();
    await expect(title(page)).toHaveText('Η φωνή σου για το «παπί»');
    const rows = page.getByRole('list', { name: 'Γράμματα, συλλαβές και λέξη' }).getByRole('listitem');
    await expect(rows).toHaveText([/^π\s*Δεν ακούγεται ακόμη$/, /^α\s*Δεν ακούγεται ακόμη$/, /^ί\s*Δεν ακούγεται ακόμη$/, /^πα\s*Φωνή της συσκευής$/, /^πί\s*Φωνή της συσκευής$/, /^παπί\s*Φωνή της συσκευής$/]);
    await expect(page.getByRole('main')).toContainText('Οι ηχογραφήσεις μένουν σε αυτή τη συσκευή.');
    await expect(page.getByRole('button', { name: /^Άκου:/ })).toHaveCount(0);
    await expectAccessible(page);
    await expectStillAndPlain(page);
    await expectFingerSized(page);
    await expectFitsWidth(page);
  });

  test('one press starts a recording, the next keeps it; it can be heard, replaced and removed', async ({ page }) => {
    await hear(page);
    // The microphone is watched: it must be let go when the recording ends.
    await page.addInitScript(() => {
      const tracks: MediaStreamTrack[] = [];
      Object.defineProperty(window, '__tracks', { value: tracks });
      const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (wanted) => {
        const stream = await ask(wanted);
        tracks.push(...stream.getTracks());
        return stream;
      };
    });
    const microphones = () => page.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.map((track) => `${track.kind} ${track.readyState}`));
    await page.goto(VOICE);
    expect(await microphones()).toEqual([]);

    await mic(page, 'πα').click();
    await expect(row(page, 'syllable:πα')).toContainText('Γράφω. Πάτα ξανά όταν το πεις.');
    expect(await microphones()).toEqual(['audio live']);
    // While one thing is being recorded, nothing else can be started.
    await expect(mic(page, 'πί')).toBeDisabled();
    await expectAccessible(page);
    await page.waitForTimeout(400);
    await end(page, 'πα').click();
    await expect(row(page, 'syllable:πα')).toContainText('Η φωνή σου');
    await expect.poll(microphones).toEqual(['audio ended']);

    await expect.poll(async () => (await keptClip(page, 'syllable:πα'))?.sound !== undefined).toBe(true);
    const first = await keptClip(page, 'syllable:πα');
    expect(first).toMatchObject({ sent: false, clip: { kind: 'syllable', text: 'πα' } });
    expect(first?.clip.type).toMatch(/^audio\/(mp4|webm)$/);
    expect(first?.clip.size).toBeGreaterThan(100);
    expect(first?.clip.clip).toMatch(/^[0-9a-f]{64}$/);

    await page.getByRole('button', { name: 'Άκου: πα', exact: true }).click();
    await expect.poll(() => heard(page)).toBe(1);

    // Said again, the new recording takes the place of the old one.
    await page.waitForTimeout(200);
    await record(page, 'syllable:πα', 'πα');
    await expect.poll(async () => (await keptClip(page, 'syllable:πα'))?.clip.clip).not.toBe(first?.clip.clip);
    await expect(page.getByRole('list', { name: 'Γράμματα, συλλαβές και λέξη' }).getByText('Η φωνή σου')).toHaveCount(1);

    await page.getByRole('button', { name: 'Σβήσε την ηχογράφηση: πα', exact: true }).click();
    await expect(row(page, 'syllable:πα')).toContainText('Φωνή της συσκευής');
    await expect.poll(() => keptClip(page, 'syllable:πα')).toBeNull();
    await page.reload();
    await expect(row(page, 'syllable:πα')).toContainText('Φωνή της συσκευής');
  });

  test('says so in a sentence when the microphone is closed to the app, and keeps nothing', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
    });
    await page.goto(VOICE);
    await mic(page, 'παπί').click();
    await expect(page.getByRole('status')).toHaveText('Το μικρόφωνο είναι κλειστό για την εφαρμογή. Άνοιξέ το από τις ρυθμίσεις του browser και πάτα ξανά.');
    await expect(row(page, 'word:παπί')).toContainText('Φωνή της συσκευής');
    await expect(mic(page, 'πα')).toBeEnabled();
    expect(await keptClip(page, 'word:παπί')).toBeNull();
    await expectAccessible(page);
  });

  test('is about one lesson when opened from that lesson, and a letter recorded once serves every lesson', async ({ page }) => {
    await page.goto(VOICE);
    await record(page, 'letter:π', 'π');
    await prepare(page, 'πίτα', 'Τρένα');
    await page.getByRole('link', { name: 'Η φωνή σου για το μάθημα' }).click();
    await expect(title(page)).toHaveText('Η φωνή σου για την «πίτα»');
    await expect(page.getByRole('list', { name: 'Γράμματα, συλλαβές και λέξη' }).getByRole('listitem')).toHaveText([
      /^π\s*Η φωνή σου/,
      /^ί\s*Δεν ακούγεται ακόμη$/,
      /^τ\s*Δεν ακούγεται ακόμη$/,
      /^α\s*Δεν ακούγεται ακόμη$/,
      /^πί\s*Φωνή της συσκευής$/,
      /^τα\s*Φωνή της συσκευής$/,
      /^πίτα\s*Φωνή της συσκευής$/,
    ]);
    await page.getByRole('link', { name: 'Πίσω' }).click();
    await expect(title(page)).toHaveText('Το μάθημα είναι έτοιμο');
  });
});

test.describe('the guardian’s voice in the lesson', () => {
  test('the child hears the recording where there is one and the device everywhere else, also with no connection', async ({ page, context }) => {
    test.slow();
    await listen(page);
    await hear(page);
    await page.goto(VOICE);
    await record(page, 'syllable:πα', 'πα');
    await record(page, 'letter:π', 'π');

    await open(page);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await context.setOffline(true);
    await page.reload();
    await expect(board(page, 'start')).toBeVisible();
    await walkTo(page, 'listen');
    await said(page);
    await heard(page);

    await card(page, 'πα').click();
    await expect(card(page, 'πα')).toHaveAttribute('data-state', 'lit');
    await expect.poll(() => heard(page)).toBe(1);
    await card(page, 'πί').click();
    await expect.poll(() => said(page)).toEqual(['πί']);
    // A letter is silent until a person records it; this one was recorded.
    await card(page, 'π').click();
    await expect.poll(() => heard(page)).toBe(1);
    await card(page, 'α').click();
    await expect(card(page, 'α')).toHaveAttribute('data-state', 'lit');
    expect(await heard(page)).toBe(0);
    expect(await said(page)).toEqual([]);
  });

  test('with sound on «Χωρίς» no recording is played either', async ({ page }) => {
    await listen(page);
    await hear(page);
    await page.goto(VOICE);
    await record(page, 'syllable:πα', 'πα');
    await page.goto('/gonios/paidi');
    await page.getByRole('group', { name: 'ΗΧΟΣ' }).getByRole('button', { name: 'Χωρίς' }).click();
    await expect.poll(async () => JSON.stringify(await stored(page, 'settings', 'child'))).toContain('"sound":"off"');
    await open(page);
    await walkTo(page, 'listen');
    await heard(page);
    await card(page, 'πα').click();
    await expect(card(page, 'πα')).toHaveAttribute('data-state', 'lit');
    await page.waitForTimeout(300);
    expect(await heard(page)).toBe(0);
    expect(await said(page)).toEqual([]);
  });
});

test.describe('the guardian’s voice and the family’s account', () => {
  test('recorded on the phone, it travels with the lesson: the tablet plays it with no connection', async ({ page: phone, browser }) => {
    test.slow();
    const email = newAddress();
    await phone.goto(VOICE);
    await record(phone, 'letter:π', 'π');
    await signIn(phone, email);
    // What was recorded before there was an account goes to it.
    await expect.poll(async () => (await keptClip(phone, 'letter:π'))?.sent).toBe(true);

    await prepare(phone, 'πίτα', 'Τρένα');
    await phone.getByRole('link', { name: 'Η φωνή σου για το μάθημα' }).click();
    await expect(phone.getByRole('main')).toContainText('Οι ηχογραφήσεις κρατιούνται κρυπτογραφημένες στον λογαριασμό της οικογένειας');
    await record(phone, 'syllable:τα', 'τα');
    await expect.poll(async () => (await keptClip(phone, 'syllable:τα'))?.sent).toBe(true);
    const family = (await (await phone.request.get('/api/family')).json()) as { voice: { key: string; clip: string }[] };
    expect(family.voice.map((clip) => clip.key)).toEqual(['letter:π', 'syllable:τα']);
    await phone.getByRole('link', { name: 'Πίσω' }).click();

    const tablet = await otherDevice(browser, { width: 1180, height: 820 });
    await listen(tablet);
    await hear(tablet);
    const seen = watch(tablet, 'http://localhost:4173');
    const code = await showCode(tablet);
    await sendButton(phone).click();
    await typeTabletCode(phone, code);
    await expect(title(phone)).toHaveText('Το μάθημα είναι έτοιμο');
    await sendButton(phone).click();
    await expect(phone.getByRole('status')).toHaveText(/^Στάλθηκε\./);

    await tablet.goto('/paidi');
    await expect(board(tablet, 'start')).toBeVisible();
    await expect(tablet.getByRole('main')).toContainText('πίτα');
    // The lesson names the two clips and the tablet holds the sound of both, checked against what the lesson names.
    const pkg = (await stored(tablet, 'packages', 'pita')) as { package: { voice: { key: string; clip: string }[] } };
    expect(pkg.package.voice).toEqual(family.voice);
    for (const clip of family.voice) expect(await keptClip(tablet, clip.key)).toMatchObject({ clip: { clip: clip.clip }, sound: {} });
    await tablet.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await tablet.context().setOffline(true);
    await tablet.reload();
    await walkTo(tablet, 'listen', undefined, PITA);
    await said(tablet);
    await heard(tablet);
    await card(tablet, 'τα').click();
    await expect.poll(() => heard(tablet)).toBe(1);
    await card(tablet, 'πί').click();
    await expect.poll(() => said(tablet)).toEqual(['πί']);
    expect(seen.elsewhere).toEqual([]);
    await tablet.context().setOffline(false);

    // Removed on the phone, a clip leaves the account, and the lesson on the tablet the next time it opens.
    await phone.getByRole('link', { name: 'Η φωνή σου για το μάθημα' }).click();
    await phone.getByRole('button', { name: 'Σβήσε την ηχογράφηση: τα', exact: true }).click();
    await expect.poll(async () => ((await (await phone.request.get('/api/family')).json()) as { voice: { key: string }[] }).voice.map((clip) => clip.key)).toEqual(['letter:π']);
    expect((await phone.request.get(`/api/family/voice/${family.voice[1]?.clip}`)).status()).toBe(404);
    // The child's place in the lesson is kept; only the voice of that syllable is the device's again.
    await tablet.goto('/paidi');
    await expect(board(tablet, 'listen')).toBeVisible();
    await expect.poll(() => keptClip(tablet, 'syllable:τα')).toBeNull();
    await tablet.reload();
    await expect(board(tablet, 'listen')).toBeVisible();
    await said(tablet);
    await heard(tablet);
    await card(tablet, 'τα').click();
    await expect.poll(() => said(tablet)).toEqual(['τα']);
    expect(await heard(tablet)).toBe(0);
    await tablet.context().close();
  });

  test('the family’s file holds the recordings as sound, and deleting the account deletes them', async ({ page }) => {
    const email = newAddress();
    await signIn(page, email);
    await page.goto(VOICE);
    await record(page, 'word:παπί', 'παπί');
    await expect.poll(async () => (await keptClip(page, 'word:παπί'))?.sent).toBe(true);
    const fingerprint = (await keptClip(page, 'word:παπί'))?.clip.clip;
    expect((await page.request.get(`/api/family/voice/${fingerprint}`)).status()).toBe(200);

    await page.goto(ACCOUNT);
    const downloading = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Κατέβασε ό,τι κρατάμε' }).click();
    const file = JSON.parse(readFileSync(await (await downloading).path(), 'utf8')) as { voice: { kind: string; text: string; type: string; sound: string }[] };
    expect(file.voice).toHaveLength(1);
    expect(file.voice[0]).toMatchObject({ kind: 'word', text: 'παπί' });
    expect(file.voice[0]?.type).toMatch(/^audio\/(mp4|webm)$/);
    expect(Buffer.from(file.voice[0]?.sound ?? '', 'base64').length).toBe((await keptClip(page, 'word:παπί'))?.clip.size);

    await page.getByRole('button', { name: 'Σβήσε τον λογαριασμό' }).click();
    await expect(page.getByRole('main')).toContainText('οι ηχογραφήσεις της φωνής σου');
    await page.getByRole('button', { name: 'Ναι, σβήσε τον' }).click();
    await expect(title(page)).toHaveText('Λογαριασμός οικογένειας');
    expect((await page.request.get(`/api/family/voice/${fingerprint}`)).status()).toBe(401);
    // What is on this device stays on it, as the page said.
    expect(await keptClip(page, 'word:παπί')).toMatchObject({ clip: { text: 'παπί' } });
  });
});
