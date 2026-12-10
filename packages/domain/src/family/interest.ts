/**
 * What the child loves, in the guardian's words: «τα τρένα», «το δελτίο
 * καιρού». It decides what the picture is about and nothing else. It is
 * free text from a person, so it is cleaned before it is stored, shown, or
 * put anywhere near a model.
 */
/** Room for a sentence in the guardian's own words, and no more than that. */
export const INTEREST_LENGTH = 120;

/** Letters, digits, spaces and a little punctuation, on one line. Null when nothing is left. */
export function sanitizeInterest(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\s,.'’-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, INTEREST_LENGTH)
    .trim();
  return text === '' ? null : text;
}

const LEADING_ARTICLE = /^(?:ο|η|το|οι|τα|τον|την|τη|τους|τις)\s+(?=\S)/i;

/** The interest as a thing, without its article: «Εικόνα: δελτίο καιρού». */
export function interestName(interest: string): string {
  return interest.replace(LEADING_ARTICLE, '');
}

/** The interest on a chip: «Δελτίο καιρού». */
export function interestLabel(interest: string): string {
  const name = interestName(interest);
  // Not the Greek-locale upper case, which is for whole words in capitals and drops the accent.
  return name.charAt(0).toUpperCase() + name.slice(1);
}
