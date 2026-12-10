import { isRecord } from './shapes';

/**
 * A lesson of the school book: one word, split the way the class splits it,
 * with the material the exercises need. It comes from a table a teacher fills
 * in (ADR 0008), one row per lesson, every cell a string. `parseLessonRow`
 * turns a row into a lesson or says what is wrong with it, cell by cell.
 *
 * Nothing about a child's interest is in here, and nothing here can be
 * changed by it.
 */
export interface CurriculumLesson {
  id: string;
  unit: number;
  order: number;
  word: string;
  article: Article;
  /** «του παπιού», for sentences about the word; null when the row does not give it. */
  genitive: string | null;
  syllables: string[];
  /** The letters of each syllable, derived from `syllables`. */
  letters: string[][];
  /** In the child's words: «Διαβάζω … Τα ενώνω και γράφω …». */
  goal: string;
  newLetters: string[];
  /** Two real words that look like the lesson word, for "find the word". */
  otherWords: string[];
  /** One syllable that does not belong, for "join the syllables". */
  extraSyllable: string;
  /** Letters that do not belong, for the letter exercises. */
  extraLetters: string[];
  /** Lines for reading in turns. */
  readTogether: string[];
  /** Pages of the school book, or null when the row does not name them. */
  pages: { from: number; to: number } | null;
  /** Which drawing of the catalogue is this lesson's object. */
  objectId: string;
}

export const ARTICLES = ['ο', 'η', 'το'] as const;
export type Article = (typeof ARTICLES)[number];

/** The columns of the table. */
export const LESSON_COLUMNS = [
  'id',
  'unit',
  'order',
  'word',
  'article',
  'genitive',
  'syllables',
  'goal',
  'new_letters',
  'other_words',
  'extra_syllable',
  'extra_letters',
  'read_together',
  'pages',
  'object',
] as const;
export type LessonColumn = (typeof LESSON_COLUMNS)[number];
export type LessonRow = Record<LessonColumn, string>;

export type LessonProblemCode =
  | 'not-a-row'
  | 'missing'
  | 'bad-id'
  | 'not-a-number'
  | 'not-greek'
  | 'accent'
  | 'unknown'
  | 'do-not-spell-word'
  | 'need-two'
  | 'same-as-word'
  | 'repeated'
  | 'part-of-word'
  | 'not-a-letter'
  | 'not-a-range'
  | 'not-in-catalogue';

export interface LessonProblem {
  column: LessonColumn;
  code: LessonProblemCode;
}

export type LessonResult = { ok: true; lesson: CurriculumLesson } | { ok: false; problems: LessonProblem[] };

export interface LessonOptions {
  /** The ids of the lesson-object catalogue. */
  objectIds: readonly string[];
}

const SMALL_GREEK = /^[α-ωάέήίόύώϊϋΐΰ]+$/;
const ACCENTED = /[άέήίόύώΐΰ]/g;
const GENITIVE = /^(του|της|των) [α-ωάέήίόύώϊϋΐΰ]{1,24}$/;
const ID = /^[a-z][a-z0-9-]{0,39}$/;
const LIMITS = { word: 24, goal: 200, line: 80, lines: 6, extraLetters: 4 } as const;

function isSmallGreek(text: string): boolean {
  return text.length <= LIMITS.word && SMALL_GREEK.test(text);
}

function list(cell: string, separator: string | RegExp): string[] {
  return cell
    .split(separator)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function wholeNumber(cell: string): number | null {
  return /^[1-9]\d{0,3}$/.test(cell) ? Number(cell) : null;
}

export function parseLessonRow(raw: unknown, options: LessonOptions): LessonResult {
  if (!isRecord(raw)) return { ok: false, problems: [{ column: 'id', code: 'not-a-row' }] };

  const problems: LessonProblem[] = [];
  const cell = (column: LessonColumn): string => {
    const value = raw[column];
    return typeof value === 'string' ? value.normalize('NFC').trim() : '';
  };
  const fail = (column: LessonColumn, code: LessonProblemCode) => {
    if (!problems.some((problem) => problem.column === column)) problems.push({ column, code });
  };
  /** Reads a cell that must not be empty. */
  const need = (column: LessonColumn) => {
    if (cell(column) === '') fail(column, 'missing');
    return cell(column);
  };

  const id = cell('id');
  if (!ID.test(id)) fail('id', 'bad-id');

  const unit = wholeNumber(cell('unit'));
  if (unit === null) fail('unit', 'not-a-number');
  const order = wholeNumber(cell('order'));
  if (order === null) fail('order', 'not-a-number');

  const word = need('word');
  if (word && !isSmallGreek(word)) fail('word', 'not-greek');

  const article = need('article');
  if (article && !(ARTICLES as readonly string[]).includes(article)) fail('article', 'unknown');

  const genitive = cell('genitive');
  if (genitive && !GENITIVE.test(genitive)) fail('genitive', 'not-greek');

  const syllables = list(need('syllables'), '-');
  if (word && syllables.length > 0) {
    if (syllables.join('') !== word) {
      fail('syllables', 'do-not-spell-word');
    } else {
      // One accent on a word of two or more syllables, none on a word of one.
      const accents = word.match(ACCENTED)?.length ?? 0;
      if (isSmallGreek(word) && accents !== (syllables.length > 1 ? 1 : 0)) fail('word', 'accent');
    }
  }

  const goal = need('goal').slice(0, LIMITS.goal);

  const newLetters = list(cell('new_letters'), /\s+/);
  if (!newLetters.every((letter) => [...letter].length === 1 && SMALL_GREEK.test(letter))) fail('new_letters', 'not-a-letter');

  const otherWords = list(need('other_words'), ',');
  if (cell('other_words')) {
    if (!otherWords.every(isSmallGreek)) fail('other_words', 'not-greek');
    else if (otherWords.length !== 2) fail('other_words', 'need-two');
    else if (otherWords.includes(word)) fail('other_words', 'same-as-word');
    else if (otherWords[0] === otherWords[1]) fail('other_words', 'repeated');
  }

  const extraSyllable = need('extra_syllable');
  if (extraSyllable) {
    if (!isSmallGreek(extraSyllable)) fail('extra_syllable', 'not-greek');
    else if (syllables.includes(extraSyllable)) fail('extra_syllable', 'part-of-word');
  }

  const extraLetters = list(need('extra_letters'), /\s+/);
  if (cell('extra_letters')) {
    const single = extraLetters.every((letter) => [...letter].length === 1 && SMALL_GREEK.test(letter));
    if (!single || extraLetters.length > LIMITS.extraLetters) fail('extra_letters', 'not-a-letter');
  }

  const readTogether = list(cell('read_together'), '/')
    .slice(0, LIMITS.lines)
    .map((line) => line.slice(0, LIMITS.line));

  let pages: CurriculumLesson['pages'] = null;
  if (cell('pages')) {
    const [from, to, ...rest] = cell('pages')
      .split('-')
      .map((part) => wholeNumber(part.trim()));
    const first = from ?? null;
    const last = to === undefined ? first : to;
    if (first === null || last === null || rest.length > 0 || last < first) fail('pages', 'not-a-range');
    else pages = { from: first, to: last };
  }

  const objectId = need('object');
  if (objectId && !options.objectIds.includes(objectId)) fail('object', 'not-in-catalogue');

  if (problems.length > 0 || unit === null || order === null) return { ok: false, problems };

  return {
    ok: true,
    lesson: {
      id,
      unit,
      order,
      word,
      article: article as Article,
      genitive: genitive || null,
      syllables,
      letters: syllables.map((syllable) => [...syllable]),
      goal,
      newLetters,
      otherWords,
      extraSyllable,
      extraLetters,
      readTogether,
      pages,
      objectId,
    },
  };
}

/** The word with its article, as a sentence starts: «Το παπί». */
export function nameWithArticle(lesson: Pick<CurriculumLesson, 'article' | 'word'>): string {
  return `${lesson.article.charAt(0).toLocaleUpperCase('el')}${lesson.article.slice(1)} ${lesson.word}`;
}
