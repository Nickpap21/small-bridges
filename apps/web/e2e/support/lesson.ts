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
    __played: string[];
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

/**
 * Notes each recorded clip the page plays, so a test can tell the guardian's
 * voice from the device's. The clip itself is really played. Call before
 * opening the page.
 */
export async function hear(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const played: string[] = [];
    Object.defineProperty(window, '__played', { value: played });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      played.push(this.src.slice(0, 5));
      return play.call(this);
    };
  });
}

/** How many recorded clips were played since the page opened, or since the last time this was asked. */
export async function heard(page: Page): Promise<number> {
  return page.evaluate(() => window.__played.splice(0).length);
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

/**
 * One thing the device has kept, read straight from its storage: `store` is
 * the table and `key` the row. Null when it is not there. The screen changes
 * first and the device writes a moment later, so a test that is about to
 * reload the page polls this first.
 */
export async function stored(page: Page, store: 'settings' | 'packages' | 'preparations' | 'runs' | 'voice', key: string): Promise<unknown> {
  return page.evaluate(
    ([table, row]) =>
      new Promise<unknown>((resolve, reject) => {
        const opening = indexedDB.open('small-bridges');
        opening.onerror = () => reject(opening.error ?? new Error('cannot open'));
        opening.onsuccess = () => {
          const db = opening.result;
          if (!db.objectStoreNames.contains(table)) {
            db.close();
            resolve(null);
            return;
          }
          const reading = db.transaction(table).objectStore(table).get(row);
          reading.onerror = () => reject(reading.error ?? new Error('cannot read'));
          reading.onsuccess = () => {
            db.close();
            resolve(reading.result ?? null);
          };
        };
      }),
    [store, key] as const,
  );
}

/** What the device has kept of the guardian's work on a lesson: what the picture is about, and whether it is approved. */
export async function keptPreparation(page: Page, lessonId: string): Promise<{ interest: string; sentence: string; approved: boolean } | null> {
  const record = (await stored(page, 'preparations', lessonId)) as { preparation: { draft: { interest: string; sentence: string }; approval: unknown } } | null;
  return record ? { interest: record.preparation.draft.interest, sentence: record.preparation.draft.sentence, approved: record.preparation.approval !== null } : null;
}

/** The lesson the device will open on the child's side, by its id. */
export async function keptCurrent(page: Page): Promise<string | null> {
  const record = (await stored(page, 'settings', 'current')) as { value: string } | null;
  return record?.value ?? null;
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

/** Touches a thing in the picture: on its drawing, where a child would. A word that no thing has is the lesson's own object. */
export async function touch(page: Page, word: string): Promise<void> {
  const thing = picture(page).locator(`g[data-word="${word}"] > *`);
  if ((await thing.count()) > 0) {
    await thing.last().click();
    return;
  }
  // On the highest part of its drawing, which also shows when it is hiding behind something.
  const top = await picture(page).locator('g[data-lesson-object]').evaluate((object) => {
    const boxes = [...object.querySelectorAll('*')].map((shape) => shape.getBoundingClientRect()).filter((box) => box.width > 12 && box.height > 12);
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

/** What the walk needs to know about a lesson: its word, how it splits, and the lines read in turns. */
export interface WalkLesson {
  word: string;
  syllables: string[];
  lines: string[];
}

export const PAPI: WalkLesson = { word: 'παπί', syllables: ['πα', 'πί'], lines: ['Πα πα πα', 'Πι πι πι'] };
export const PITA: WalkLesson = { word: 'πίτα', syllables: ['πί', 'τα'], lines: ['Πι πι πι', 'Τα τα τα'] };
export const PATATA: WalkLesson = { word: 'πατάτα', syllables: ['πα', 'τά', 'τα'], lines: ['Πα πα πα', 'Τα τα τα'] };

interface WalkStep {
  board: string;
  finish: (page: Page) => Promise<void>;
}

/** The boards of a lesson in the default order, each with what a child does to finish it. */
function walkOf({ word, syllables, lines }: WalkLesson): WalkStep[] {
  const letters = [...syllables.join('')];
  return [
    { board: 'start', finish: async (page) => page.getByRole('button', { name: 'Ξεκινάμε' }).click() },
    {
      board: 'see',
      finish: async (page) => {
        await touch(page, word);
        await goButton(page).click();
      },
    },
    {
      board: 'listen',
      finish: async (page) => {
        for (const piece of [...syllables, word]) await card(page, piece).click();
        await goButton(page).click();
      },
    },
    {
      board: 'find',
      finish: async (page) => {
        await card(page, word).click();
        await goButton(page).click();
      },
    },
    {
      board: 'join',
      finish: async (page) => {
        for (const syllable of syllables) await card(page, syllable).click();
        await goButton(page).click();
      },
    },
    {
      board: 'letters',
      finish: async (page) => {
        for (const letter of letters) await card(page, letter).click();
      },
    },
    { board: 'made', finish: async (page) => goButton(page).click() },
    {
      board: 'write-trace',
      finish: async (page) => {
        for (const letter of letters.keys()) await trace(page, letter);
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
        for (const line of lines) await turnLine(page).filter({ hasText: line }).click();
        await goButton(page).click();
      },
    },
    {
      board: 'play',
      finish: async (page) => {
        await touch(page, word);
        await goButton(page).click();
      },
    },
    { board: 'show', finish: async (page) => page.getByRole('button', { name: 'Το έδειξα' }).click() },
    { board: 'end', finish: async (page: Page) => page.getByRole('button', { name: 'Κλείσε' }).click() },
  ];
}

export const BOARDS = walkOf(PAPI).map((step) => step.board);

/** Plays the lesson from wherever it is up to a board, the way a child would get there. */
export async function walkTo(page: Page, name: string, onEach?: (board: string) => Promise<void>, lesson: WalkLesson = PAPI): Promise<void> {
  const walk = walkOf(lesson);
  // The page may still be on its way to the lesson: wait until a board is there before asking which one.
  await expect(page.locator('main[data-board]')).toBeVisible();
  const current = await page.getByRole('main').getAttribute('data-board');
  const from = walk.findIndex((step) => step.board === current);
  const to = walk.findIndex((step) => step.board === name);
  if (from === -1 || to === -1) throw new Error(`cannot walk from "${current}" to "${name}"`);
  for (const step of walk.slice(from, to)) {
    await expect(board(page, step.board)).toBeVisible();
    await onEach?.(step.board);
    await step.finish(page);
  }
  await expect(board(page, name)).toBeVisible();
  await onEach?.(name);
}

/**
 * What a guardian does to make a lesson ready and put it on this device:
 * the lesson list, what the child loves, the picture, ready. It ends on the
 * child's side, at the start of that lesson.
 */
export async function prepareAndOpen(page: Page, word: string, interest: string): Promise<void> {
  await page.goto('/gonios/mathimata');
  await page.getByRole('main').getByRole('link', { name: new RegExp(`^${word}`) }).click();
  await page.getByRole('group', { name: 'Αυτά που αγαπά' }).getByRole('button', { name: interest }).click();
  await page.getByRole('button', { name: 'Φτιάξε την εικόνα' }).click();
  await page.getByRole('button', { name: 'Το εγκρίνω' }).click();
  await page.getByRole('button', { name: 'Άνοιξέ το σε αυτή τη συσκευή' }).click();
  await expect(board(page, 'start')).toBeVisible();
}

