import { guessArticle, nameForm, type NameArticle, type NameForms } from './child';

/**
 * The forms of a child's name as the app would guess them: how the child is
 * called («Γεια σου, Γιάννη!») and whose something is («του Γιάννη»). It is
 * a suggestion and nothing more; names do not follow rules reliably
 * («Στέλιο» but «Μάριε»), so the guardian sees the forms and can correct them.
 */

const ACCENTED = 'άέήίόύώΐΰ';
const VOWELS = 'αεηιουωάέήίόύώϊϋΐΰ';
/** Two letters that sound as one, so they count as one syllable. */
const PAIRS = ['αι', 'ει', 'οι', 'ου', 'υι', 'αυ', 'ευ', 'ηυ'];

/** How many syllables follow the stressed one; null when the name carries no accent mark. */
function syllablesAfterStress(name: string): number | null {
  const lower = name.toLowerCase();
  const stress = lower.search(new RegExp(`[${ACCENTED}]`));
  if (stress === -1) return null;
  const tail = lower.slice(stress + 1);
  let count = 0;
  for (let at = 0; at < tail.length; at += 1) {
    if (!VOWELS.includes(tail.charAt(at))) continue;
    count += 1;
    if (PAIRS.includes(tail.slice(at, at + 2))) at += 1;
  }
  return count;
}

function bend(nominative: string, article: NameArticle): { vocative: string; genitive: string } {
  const same = { vocative: nominative, genitive: nominative };
  const stem = nominative.slice(0, -2);
  if (article === 'η') return /[αάηήωώ]$/.test(nominative) ? { vocative: nominative, genitive: `${nominative}ς` } : same;
  if (nominative.endsWith('ός')) return { vocative: `${stem}ό`, genitive: `${stem}ού` };
  if (nominative.endsWith('ος')) {
    const after = syllablesAfterStress(nominative);
    return { vocative: `${stem}${after !== null && after >= 2 ? 'ε' : 'ο'}`, genitive: `${stem}ου` };
  }
  if (/(ης|ής|ας|άς|ες|ές|ους|ούς)$/.test(nominative)) {
    const without = nominative.slice(0, -1);
    return { vocative: without, genitive: without };
  }
  return same;
}

/** Null when what was typed holds no name. */
export function suggestNameForms(typed: unknown, chosen?: NameArticle): NameForms | null {
  const nominative = nameForm(typed);
  if (nominative === '') return null;
  const article = chosen ?? guessArticle(nominative);
  return { article, nominative, ...bend(nominative, article) };
}
