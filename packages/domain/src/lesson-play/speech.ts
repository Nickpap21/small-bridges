/**
 * Something the app says aloud. These four kinds are all there is: the app
 * speaks letters, syllables, words and sentences, and has no other sounds.
 * There is no way to ask for a chime, a buzz or applause.
 */
export interface Utterance {
  kind: 'letter' | 'syllable' | 'word' | 'sentence';
  text: string;
}
