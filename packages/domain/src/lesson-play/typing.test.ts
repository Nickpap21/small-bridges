import { describe, expect, it } from 'vitest';
import { KEY_ROWS, keyAt, pressKey, startTyping, typingFinished, type Typing } from './typing';

const press = (typing: Typing, ...keys: string[]) => keys.reduce((state, key) => pressKey(state, key).typing, typing);

describe('writing a word with keys', () => {
  it('has every letter of the Greek keyboard once, in the rows a real one has', () => {
    const keys = KEY_ROWS.flat();
    expect(keys).toHaveLength(25);
    expect(new Set(keys).size).toBe(25);
    expect(KEY_ROWS[0].join('')).toBe('ςερτυθιοπ');
  });

  it('finds a letter by its place on a real keyboard, whatever language that keyboard types in', () => {
    expect(['KeyP', 'KeyA', 'KeyI', 'KeyT', 'KeyW', 'KeyM'].map(keyAt)).toEqual(['π', 'α', 'ι', 'τ', 'ς', 'μ']);
    expect(['KeyQ', 'Semicolon', 'Digit1', 'Space', 'keyp', ''].map(keyAt)).toEqual([null, null, null, null, null, null]);
  });

  it('writes the next letter when its key is pressed, and says it', () => {
    const start = startTyping(['π', 'α', 'π', 'ί']);
    const { typing, say } = pressKey(start, 'π');
    expect(typing.written).toBe(1);
    expect(say).toEqual([{ kind: 'letter', text: 'π' }]);
  });

  it('writes the accent with the letter: the key ι writes the ί of the word', () => {
    const { typing, say } = pressKey(press(startTyping(['π', 'α', 'π', 'ί']), 'π', 'α', 'π'), 'ι');
    expect(typingFinished(typing)).toBe(true);
    expect(say).toEqual([
      { kind: 'letter', text: 'ί' },
      { kind: 'word', text: 'παπί' },
    ]);
  });

  it('takes either sigma for a sigma', () => {
    expect(press(startTyping(['ω', 'ς']), 'ω', 'σ').written).toBe(2);
    expect(press(startTyping(['σ', 'ε']), 'ς').written).toBe(1);
  });

  it('a key that is not the next letter writes nothing: the key lies low and the app says that letter', () => {
    const start = press(startTyping(['π', 'α', 'π', 'ί']), 'π');
    const { typing, say } = pressKey(start, 'τ');
    expect(typing.written).toBe(1);
    expect(typing.sunk).toBe('τ');
    expect(say).toEqual([{ kind: 'letter', text: 'τ' }]);
  });

  it('the low key comes back up with the next key that is pressed', () => {
    const missed = press(startTyping(['π', 'α']), 'τ');
    expect(press(missed, 'π').sunk).toBeNull();
    expect(press(missed, 'ν').sunk).toBe('ν');
  });

  it('keeps nothing about wrong keys beyond the one lying low now', () => {
    const typing = press(startTyping(['π', 'α']), 'τ', 'ν', 'μ');
    expect(Object.keys(typing).sort()).toEqual(['sunk', 'targets', 'written']);
    expect(typing).toEqual({ targets: ['π', 'α'], written: 0, sunk: 'μ' });
  });

  it('ignores anything that is not one of its keys, and everything once the word is written', () => {
    const start = startTyping(['π', 'α']);
    expect(pressKey(start, 'p')).toEqual({ typing: start, say: [] });
    expect(pressKey(start, 'πα')).toEqual({ typing: start, say: [] });
    expect(pressKey(start, '')).toEqual({ typing: start, say: [] });
    const done = press(start, 'π', 'α');
    expect(pressKey(done, 'π')).toEqual({ typing: done, say: [] });
  });
});
