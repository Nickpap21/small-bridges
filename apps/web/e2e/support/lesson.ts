import { expect, type Locator, type Page } from '@playwright/test';
import type { Progress } from '@small-bridges/domain';

/**
 * What a child does in the lesson, as steps the tests can take. They use the
 * screen the way a child's finger does: touching the drawing, tapping cards,
 * carrying them, and writing over letters.
 */

declare global {
  interface Window {
    __said: string[];
  }
}

/**
 * Replaces the tablet's voice with a list, so a test can read what was said.
 * Like a real voice it says one thing after another and reports the end of
 * each, only much faster. Call before opening the page.
 */
export async function listen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const said: string[] = [];
    Object.defineProperty(window, '__said', { value: said });
    const waiting: SpeechSynthesisUtterance[] = [];
    let saying: ReturnType<typeof setTimeout> | undefined;
    const sayNext = () => {
      if (saying !== undefined || waiting.length === 0) return;
      saying = setTimeout(() => {
        saying = undefined;
        const utterance = waiting.shift();
        utterance?.onend?.call(utterance, new Event('end') as SpeechSynthesisEvent);
        sayNext();
      }, 40);
    };
    const voice = {
      speak: (utterance: SpeechSynthesisUtterance) => {
        said.push(utterance.text);
        waiting.push(utterance);
        sayNext();
      },
      cancel: () => {
        waiting.length = 0;
        clearTimeout(saying);
        saying = undefined;
      },
      getVoices: () => [],
    };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: voice });
  });
}

/** Everything said since the page opened, or since the last time this was asked. */
export async function said(page: Page): Promise<string[]> {
  return page.evaluate(() => window.__said.splice(0));
}

interface KeptPlace {
  /** The board: a stage's name, or a stage with the step inside it. */
  value: unknown;
  context: { progress: Progress };
}

/**
 * The child's place as the device has kept it, or null when it has kept none.
 * The screen changes first and the device keeps the place a moment later, so
 * a test that closes the page straight after a move waits for this, the way
 * `expect.poll(() => kept(page))` does. Call it only once the app is open.
 */
export async function kept(page: Page): Promise<KeptPlace | null> {
  return page.evaluate(
    () =>
      new Promise<KeptPlace | null>((resolve, reject) => {
        const opening = indexedDB.open('small-bridges');
        opening.onerror = () => reject(opening.error ?? new Error('cannot open'));
        opening.onsuccess = () => {
          const db = opening.result;
          const reading = db.transaction('runs').objectStore('runs').getAll();
          reading.onerror = () => reject(reading.error ?? new Error('cannot read'));
          reading.onsuccess = () => {
            db.close();
            resolve((reading.result[0] as { snapshot: KeptPlace } | undefined)?.snapshot ?? null);
          };
        };
      }),
  );
}

export const board = (page: Page, name: string): Locator => page.locator(`main[data-board="${name}"]`);

export const goButton = (page: Page): Locator => page.getByRole('button', { name: /^Πάμε/ });

export async function open(page: Page): Promise<void> {
  await page.goto('/paidi');
  await expect(page.getByRole('main')).toBeVisible();
}

/** A card with exactly this text. `nth` picks among cards with the same letter. */
export const card = (page: Page, text: string, nth = 0): Locator => page.getByRole('main').getByRole('button', { name: text, exact: true }).nth(nth);

/** The lesson's picture on the board: as a picture, or as the colouring page. */
export const picture = (page: Page): Locator => page.getByRole('main').locator('svg[role="img"], svg[role="group"]').first();

/** Touches a thing in the picture: on its drawing, where a child would. */
export async function touch(page: Page, word: string): Promise<void> {
  if (word !== 'παπί') {
    await picture(page).locator(`g[data-word="${word}"] > *`).last().click();
    return;
  }
  // On the highest part of its drawing, which also shows when it is hiding behind something.
  const top = await picture(page).locator('g[data-lesson-object]').evaluate((duck) => {
    const boxes = [...duck.querySelectorAll('*')].map((shape) => shape.getBoundingClientRect()).filter((box) => box.width > 12 && box.height > 12);
    const highest = boxes.sort((one, other) => one.top + one.height / 2 - (other.top + other.height / 2))[0];
    return highest ? { x: highest.left + highest.width / 2, y: highest.top + highest.height / 2 } : null;
  });
  if (!top) throw new Error('the lesson object is not on screen');
  await page.mouse.click(top.x, top.y);
}

/** The line whose turn it is in «Διαβάζουμε μαζί». */
export const turnLine = (page: Page): Locator => page.locator('li[data-line][data-state="current"]').getByRole('button');

const middle = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('not on screen');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Presses on a card, carries it to a place and lets go. */
export async function carry(page: Page, from: Locator, slot: number): Promise<void> {
  const start = await middle(from);
  const end = await middle(page.locator(`[data-slot="${slot}"]`));
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.mouse.up();
}

export const traceCard = (page: Page): Locator => page.getByRole('img', { name: /^Η λέξη/ });

/** Writes over one letter of the word with a "finger", along the pen line the letter was drawn with. */
export async function trace(page: Page, letter: number): Promise<void> {
  const strokes = await traceCard(page).evaluate((svg, index) => {
    const group = svg.querySelector(`g[data-letter="${index}"]`);
    return [...(group?.querySelectorAll('path') ?? [])].map((path) => {
      const length = path.getTotalLength();
      const onScreen = path.getScreenCTM();
      if (!onScreen) return [];
      return Array.from({ length: 21 }, (_, i) => {
        const point = path.getPointAtLength((length * i) / 20);
        return { x: point.x * onScreen.a + point.y * onScreen.c + onScreen.e, y: point.x * onScreen.b + point.y * onScreen.d + onScreen.f };
      });
    });
  }, letter);
  for (const stroke of strokes) {
    const [first, ...rest] = stroke;
    if (!first) continue;
    await page.mouse.move(first.x, first.y);
    await page.mouse.down();
    for (const point of rest) await page.mouse.move(point.x, point.y);
    await page.mouse.up();
  }
}

/** The boards of the lesson in the default order, each with what a child does to finish it. */
const WALK: { board: string; finish: (page: Page) => Promise<void> }[] = [
  { board: 'start', finish: async (page) => page.getByRole('button', { name: 'Ξεκινάμε' }).click() },
  {
    board: 'see',
    finish: async (page) => {
      await touch(page, 'παπί');
      await goButton(page).click();
    },
  },
  {
    board: 'listen',
    finish: async (page) => {
      for (const piece of ['πα', 'πί', 'παπί']) await card(page, piece).click();
      await goButton(page).click();
    },
  },
  {
    board: 'find',
    finish: async (page) => {
      await card(page, 'παπί').click();
      await goButton(page).click();
    },
  },
  {
    board: 'join',
    finish: async (page) => {
      for (const syllable of ['πα', 'πί']) await card(page, syllable).click();
      await goButton(page).click();
    },
  },
  {
    board: 'letters',
    finish: async (page) => {
      for (const letter of ['π', 'α', 'π', 'ί']) await card(page, letter).click();
    },
  },
  { board: 'made', finish: async (page) => goButton(page).click() },
  {
    board: 'write-trace',
    finish: async (page) => {
      for (const letter of [0, 1, 2, 3]) await trace(page, letter);
      await goButton(page).click();
    },
  },
  { board: 'choose', finish: async (page) => page.getByRole('button', { name: 'Ζωγραφική' }).click() },
  {
    board: 'colouring',
    finish: async (page) => {
      await page.locator('[data-region="background"]').click({ position: { x: 12, y: 12 } });
      await goButton(page).click();
    },
  },
  {
    board: 'book',
    finish: async (page) => {
      await page.getByRole('button', { name: 'Άκου τη σελίδα' }).click();
      await goButton(page).click();
    },
  },
  {
    board: 'together',
    finish: async (page) => {
      for (const line of ['Πα πα πα', 'Πι πι πι']) await turnLine(page).filter({ hasText: line }).click();
      await goButton(page).click();
    },
  },
  {
    board: 'play',
    finish: async (page) => {
      await touch(page, 'παπί');
      await goButton(page).click();
    },
  },
  { board: 'show', finish: async (page) => page.getByRole('button', { name: 'Το έδειξα' }).click() },
  { board: 'end', finish: async (page: Page) => page.getByRole('button', { name: 'Κλείσε' }).click() },
];

export const BOARDS = WALK.map((step) => step.board);

/** Plays the lesson from wherever it is up to a board, the way a child would get there. */
export async function walkTo(page: Page, name: string, onEach?: (board: string) => Promise<void>): Promise<void> {
  const current = await page.getByRole('main').getAttribute('data-board');
  const from = WALK.findIndex((step) => step.board === current);
  const to = WALK.findIndex((step) => step.board === name);
  if (from === -1 || to === -1) throw new Error(`cannot walk from "${current}" to "${name}"`);
  for (const step of WALK.slice(from, to)) {
    await expect(board(page, step.board)).toBeVisible();
    await onEach?.(step.board);
    await step.finish(page);
  }
  await expect(board(page, name)).toBeVisible();
  await onEach?.(name);
}
