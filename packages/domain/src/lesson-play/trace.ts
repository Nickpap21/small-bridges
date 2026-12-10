/** Γράφω with a finger: has the child's line gone over a letter? */
export interface Point {
  x: number;
  y: number;
}

/** How much of a letter must be covered, and how much of the line must lie on letters. */
export const TRACE_RULES = { covered: 0.7, onLetters: 0.6 } as const;

function near(a: Point, points: readonly Point[], tolerance: number): boolean {
  const limit = tolerance * tolerance;
  return points.some((b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= limit);
}

/**
 * `guides` are points along the pen line of each letter; `ink` are the points
 * the finger passed through, in the same coordinates. A letter counts as
 * written when most of its line has ink near it. Order and direction are not
 * judged. Scribbling over everything does not count: most of the ink has to
 * lie on the letters.
 */
export function tracedLetters(guides: readonly (readonly Point[])[], ink: readonly Point[], tolerance: number): boolean[] {
  if (ink.length === 0) return guides.map(() => false);
  const all = guides.flat();
  const onLetters = ink.filter((point) => near(point, all, tolerance)).length / ink.length;
  if (onLetters < TRACE_RULES.onLetters) return guides.map(() => false);
  return guides.map((guide) => guide.length > 0 && guide.filter((point) => near(point, ink, tolerance)).length / guide.length >= TRACE_RULES.covered);
}
