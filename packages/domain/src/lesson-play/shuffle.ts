/**
 * Mixes a list the same way every time for the same seed. Cards must not move
 * between two visits to the same exercise, so the order is fixed by the
 * lesson, not by chance.
 */
export function shuffled<T>(items: readonly T[], seed: string): T[] {
  let x = 2166136261;
  for (const char of seed) x = Math.imul(x ^ (char.codePointAt(0) ?? 0), 16777619) >>> 0;
  const next = () => {
    x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff;
    return x;
  };
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = next() % (i + 1);
    const a = list[i] as T;
    list[i] = list[j] as T;
    list[j] = a;
  }
  // A "mix" that changed nothing would hand the child the answer; turn it by one.
  if (list.length > 1 && list.every((item, index) => item === items[index])) list.push(list.shift() as T);
  return list;
}
