import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/**
 * The rules that hold on every screen of the app, whatever is on it. Each
 * check is used by the tests of the plain pages and again on every board of
 * the lesson.
 */

/** Greek, one main heading, and nothing an accessibility checker objects to. */
export async function expectAccessible(page: Page): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('lang', 'el');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

/** Nothing is moving, nothing ever loops, and nothing has a bar down its left side. */
export async function expectStillAndPlain(page: Page): Promise<void> {
  // Whatever the last touch set in motion has come to rest.
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
  const found = await page.evaluate(() => {
    const looping: string[] = [];
    const bars: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>('body *')) {
      const style = getComputedStyle(element);
      if (style.animationIterationCount.includes('infinite')) looping.push(element.className);
      const left = parseFloat(style.borderLeftWidth);
      const right = parseFloat(style.borderRightWidth);
      if (left > 0 && left !== right) bars.push(element.className);
      if (/inset\s+[1-9]\d*px\s+0px\s+0px/.test(style.boxShadow)) bars.push(element.className);
    }
    return { looping, bars };
  });
  expect(found).toEqual({ looping: [], bars: [] });
}

export async function expectFitsWidth(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Every button and link is big enough for a finger. */
export async function expectFingerSized(page: Page): Promise<void> {
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, a[href]')]
      .map((element) => ({ name: element.innerText.trim() || element.getAttribute('aria-label'), box: element.getBoundingClientRect() }))
      .filter(({ box }) => box.width < 44 || box.height < 44)
      .map(({ name, box }) => `${name} ${Math.round(box.width)}×${Math.round(box.height)}`),
  );
  expect(small).toEqual([]);
}

/**
 * Nothing runs off the board or out of its card: every card and place is on
 * the board, every word is inside its card, and every letter to write over
 * is on the writing card. A lesson with a longer word must still pass this.
 */
export async function expectNothingCutOff(page: Page): Promise<void> {
  const cut = await page.evaluate(() => {
    const out: string[] = [];
    const inside = (inner: DOMRect, outer: DOMRect) => inner.left >= outer.left - 1 && inner.right <= outer.right + 1 && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
    const main = document.querySelector('main');
    if (!main) return ['no board'];
    const boardBox = main.getBoundingClientRect();
    for (const element of main.querySelectorAll<HTMLElement>('[data-card], [data-slot], button')) {
      if (!inside(element.getBoundingClientRect(), boardBox)) out.push(`off the board: ${element.innerText.trim() || element.getAttribute('aria-label') || element.tagName}`);
    }
    for (const card of main.querySelectorAll<HTMLElement>('[data-card]')) {
      // The drawn letters themselves; the drawing also keeps empty room above and below them for accents and tails.
      const letters = [...card.querySelectorAll('[data-school-letters] > g')];
      if (letters.some((letter) => !inside(letter.getBoundingClientRect(), card.getBoundingClientRect()))) out.push(`out of its card: ${card.innerText.trim()}`);
    }
    for (const letter of main.querySelectorAll<SVGGElement>('svg g[data-letter]')) {
      const surface = letter.ownerSVGElement;
      if (surface && !inside(letter.getBoundingClientRect(), surface.getBoundingClientRect())) out.push(`off the writing card: letter ${letter.dataset.letter}`);
    }
    return out;
  });
  expect(cut).toEqual([]);
}

/** No clock, no bar that fills, and no number on screen: nothing that could be a score or a count. */
export async function expectNoScore(page: Page): Promise<void> {
  await expect(page.getByRole('timer')).toHaveCount(0);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  const seen = await page.evaluate(() => {
    const main = document.querySelector('main')?.cloneNode(true) as HTMLElement | undefined;
    // Where the child is inside a plank is told to screen readers as «Βήμα 2 από 3»; that is a place, not a score.
    // The page of the school book to open is a number too, and also a place.
    main?.querySelectorAll('.visually-hidden, [data-page-number]').forEach((hidden) => hidden.remove());
    return main?.textContent ?? '';
  });
  expect(seen).not.toMatch(/\d/);
}

/** Collects what a page asks of the network and what it complains about, from now on. */
export function watch(page: Page, baseURL: string | undefined) {
  const elsewhere: string[] = [];
  const problems: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(`${baseURL}/`) && !url.startsWith('data:') && !url.startsWith('blob:')) elsewhere.push(url);
  });
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text().slice(0, 200));
  });
  page.on('pageerror', (error) => problems.push(String(error)));
  return { elsewhere, problems };
}

/** The shapes of every drawing of the lesson object on screen, without colours, so two drawings can be compared. */
export function lessonObjectDrawings(page: Page, object = 'duck'): Promise<string[]> {
  return page.evaluate(
    (id) =>
      [...document.querySelectorAll(`[data-lesson-object="${id}"]`)].map((group) =>
        [...group.children]
          .map((shape) => [shape.tagName, ...['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height'].map((name) => shape.getAttribute(name) ?? '')].join(' '))
          .join('|'),
      ),
    object,
  );
}
