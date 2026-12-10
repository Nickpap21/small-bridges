import { describe, expect, it } from 'vitest';
import { suggestNameForms } from './name';

const forms = (nominative: string, article?: 'ο' | 'η') => {
  const suggested = suggestNameForms(nominative, article);
  return suggested && [suggested.article, suggested.vocative, suggested.genitive];
};

describe('the forms of a name the app suggests', () => {
  it('drops the final ς of a boy’s name in -ης, -ας, -ες and -ους', () => {
    expect(forms('Γιάννης')).toEqual(['ο', 'Γιάννη', 'Γιάννη']);
    expect(forms('Κώστας')).toEqual(['ο', 'Κώστα', 'Κώστα']);
    expect(forms('Παναγής')).toEqual(['ο', 'Παναγή', 'Παναγή']);
    expect(forms('Περικλές')).toEqual(['ο', 'Περικλέ', 'Περικλέ']);
    expect(forms('Ιησούς')).toEqual(['ο', 'Ιησού', 'Ιησού']);
  });

  it('calls a boy in -ος with -ο when the stress is near the end, and with -ε when it is further back', () => {
    expect(forms('Γιώργος')).toEqual(['ο', 'Γιώργο', 'Γιώργου']);
    expect(forms('Νίκος')).toEqual(['ο', 'Νίκο', 'Νίκου']);
    expect(forms('Παύλος')).toEqual(['ο', 'Παύλο', 'Παύλου']);
    expect(forms('Αλέξανδρος')).toEqual(['ο', 'Αλέξανδρε', 'Αλέξανδρου']);
    expect(forms('Νικόλαος')).toEqual(['ο', 'Νικόλαε', 'Νικόλαου']);
    expect(forms('Μάριος')).toEqual(['ο', 'Μάριε', 'Μάριου']);
    expect(forms('Μανολιός')).toEqual(['ο', 'Μανολιό', 'Μανολιού']);
  });

  it('adds ς for whose it is when a girl’s name ends in a vowel', () => {
    expect(forms('Μαρία')).toEqual(['η', 'Μαρία', 'Μαρίας']);
    expect(forms('Ελένη')).toEqual(['η', 'Ελένη', 'Ελένης']);
    expect(forms('Μάρω')).toEqual(['η', 'Μάρω', 'Μάρως']);
    expect(forms('Αργυρώ')).toEqual(['η', 'Αργυρώ', 'Αργυρώς']);
  });

  it('leaves a name it does not know how to bend as it is', () => {
    expect(forms('Άρης', 'η')).toEqual(['η', 'Άρης', 'Άρης']);
    expect(forms('Ίρις')).toEqual(['ο', 'Ίρις', 'Ίρις']);
    expect(forms('Τζον', 'ο')).toEqual(['ο', 'Τζον', 'Τζον']);
    expect(forms('Κάρμεν')).toEqual(['η', 'Κάρμεν', 'Κάρμεν']);
  });

  it('follows the article the guardian chose over its own guess', () => {
    expect(forms('Ίρις', 'η')).toEqual(['η', 'Ίρις', 'Ίρις']);
    expect(forms('Νικολέτα', 'ο')).toEqual(['ο', 'Νικολέτα', 'Νικολέτα']);
  });

  it('cleans the name like any other text from a person', () => {
    expect(suggestNameForms('  Γιάννης<7> ')).toEqual({ article: 'ο', nominative: 'Γιάννης', vocative: 'Γιάννη', genitive: 'Γιάννη' });
    expect(suggestNameForms('')).toBeNull();
    expect(suggestNameForms(42)).toBeNull();
  });
});
