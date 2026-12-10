/**
 * A short fingerprint of a piece of content. Two values with the same content
 * have the same fingerprint, whatever order their fields were written in.
 *
 * It answers "is this exactly what was approved?" and "has this package
 * changed?". It is not a security measure: nothing secret is protected by it.
 */
export function contentHash(value: unknown): string {
  const text = canonical(value);
  return fnv(text, 2166136261) + fnv(text, 3339675911);
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function fnv(text: string, seed: number): string {
  let hash = seed;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
