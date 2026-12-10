import { expect, type APIRequestContext, type Page } from '@playwright/test';

/** An address no other test uses, so each test has a family of its own on the shared test server. */
export function newAddress(): string {
  return `goneas-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}@example.gr`;
}

/** The code in the mail a guardian would find. The test server keeps its mail in memory and lets a test read it. */
export async function mailedCode(request: APIRequestContext, email: string): Promise<string> {
  const response = await request.get(`/api/__test/code?email=${encodeURIComponent(email)}`);
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { code: string }).code;
}

export const ACCOUNT = '/gonios/logariasmos';

/** On the account page: the address, then the code from the mail. Ends signed in. */
export async function typeAddressAndCode(page: Page, email: string): Promise<void> {
  await page.getByLabel('ΤΟ EMAIL ΣΟΥ').fill(email);
  await page.getByRole('button', { name: 'Στείλε μου κωδικό' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Γράψε τον κωδικό');
  await page.getByLabel('ΚΩΔΙΚΟΣ', { exact: true }).fill(await mailedCode(page.request, email));
  await page.getByRole('button', { name: 'Σύνδεση' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ο λογαριασμός σου');
}

export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto(ACCOUNT);
  await typeAddressAndCode(page, email);
}

/** On the tablet: asks for a pairing code and reads it off the screen. */
export async function showCode(tablet: Page): Promise<string> {
  await tablet.goto('/syskevi');
  await tablet.getByRole('button', { name: 'Δείξε κωδικό' }).click();
  const shown = tablet.getByLabel('Ο κωδικός αυτού του tablet');
  await expect(shown).toHaveText(/^\d{6}$/);
  return (await shown.innerText()).replace(/\D/g, '');
}

/** On the phone, signed in: types the tablet's code. */
export async function typeTabletCode(phone: Page, code: string): Promise<void> {
  await phone.getByLabel('ΚΩΔΙΚΟΣ ΤΟΥ TABLET').fill(code);
  await phone.getByRole('button', { name: 'Σύνδεσε το tablet' }).click();
}

/** Makes «word» ready with a picture about «interest» and stops on the page that offers to send it. */
export async function prepare(page: Page, word: string, interest: string): Promise<void> {
  await page.goto('/gonios/mathimata');
  await page.getByRole('main').getByRole('link', { name: new RegExp(`^${word}`) }).click();
  await page.getByRole('group', { name: 'Αυτά που αγαπά' }).getByRole('button', { name: interest }).click();
  await page.getByRole('button', { name: 'Φτιάξε την εικόνα' }).click();
  await page.getByRole('button', { name: 'Το εγκρίνω' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Το μάθημα είναι έτοιμο');
}

export const sendButton = (page: Page) => page.getByRole('button', { name: /^Στείλε στο tablet/ });
