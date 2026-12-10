import { describe, expect, it } from 'vitest';
import { CODE_MINUTES, CODE_TRIES, SENDS_PER_WINDOW, SEND_WINDOW_MINUTES, codeFrom, issueCode, judgeCode, maySendCode, readCode, readEmail } from './sign-in';

const MINUTE = 60_000;
const NOW = Date.UTC(2026, 11, 10, 9, 0);

describe('an email address typed by a guardian', () => {
  it('is kept trimmed and in small letters', () => {
    expect(readEmail('  Maria.P@Example.GR ')).toBe('maria.p@example.gr');
  });

  it('is refused when it is not one address of a plain shape', () => {
    for (const typed of ['', 'maria', 'maria@', '@example.gr', 'maria@example', 'ma ria@example.gr', 'a@b.gr, c@d.gr', 'maria@exa mple.gr', 'maria@example..gr', 'maria@@example.gr', 42, null]) {
      expect(readEmail(typed)).toBeNull();
    }
  });

  it('is refused when it could carry something else into a message', () => {
    expect(readEmail('maria@example.gr\nBcc: all@example.gr')).toBeNull();
    expect(readEmail('maria@example.gr\r\n')).toBe('maria@example.gr');
    expect(readEmail('<maria@example.gr>')).toBeNull();
    expect(readEmail(`${'a'.repeat(250)}@example.gr`)).toBeNull();
  });
});

describe('a one-time code', () => {
  it('is six digits, with its leading zeros', () => {
    expect(codeFrom(0)).toBe('000000');
    expect(codeFrom(42)).toBe('000042');
    expect(codeFrom(999_999)).toBe('999999');
    expect(() => codeFrom(1_000_000)).toThrow();
    expect(() => codeFrom(-1)).toThrow();
    expect(() => codeFrom(1.5)).toThrow();
  });

  it('is read as the guardian typed or pasted it, spaces and all', () => {
    expect(readCode('042 917')).toBe('042917');
    expect(readCode(' 042917\n')).toBe('042917');
    for (const typed of ['42917', '0429170', '04291a', '', '٠٤٢٩١٧', 42917, null]) expect(readCode(typed)).toBeNull();
  });

  it('lasts ten minutes and can be tried five times', () => {
    expect(issueCode(NOW)).toEqual({ expiresAt: NOW + CODE_MINUTES * MINUTE, triesLeft: CODE_TRIES });
    expect([CODE_MINUTES, CODE_TRIES]).toEqual([10, 5]);
  });

  it('opens the door once: the right code is used up', () => {
    expect(judgeCode(issueCode(NOW), true, NOW + MINUTE)).toEqual({ verdict: 'right', record: null });
  });

  it('a wrong code costs one try and says nothing more', () => {
    const issued = issueCode(NOW);
    expect(judgeCode(issued, false, NOW + MINUTE)).toEqual({ verdict: 'wrong', record: { ...issued, triesLeft: 4 } });
  });

  it('after five wrong tries even the right code is refused', () => {
    let record = issueCode(NOW);
    for (let tries = 0; tries < CODE_TRIES; tries += 1) {
      const judged = judgeCode(record, false, NOW);
      expect(judged.verdict).toBe('wrong');
      record = judged.record ?? record;
    }
    expect(record.triesLeft).toBe(0);
    expect(judgeCode(record, true, NOW)).toEqual({ verdict: 'spent', record: null });
  });

  it('is refused once its time is over, right or wrong', () => {
    const issued = issueCode(NOW);
    expect(judgeCode(issued, true, issued.expiresAt)).toEqual({ verdict: 'expired', record: null });
    expect(judgeCode(issued, false, issued.expiresAt + MINUTE)).toEqual({ verdict: 'expired', record: null });
    expect(judgeCode(issued, true, issued.expiresAt - 1).verdict).toBe('right');
  });

  it('a record read from storage that makes no sense is treated as spent', () => {
    expect(judgeCode({ expiresAt: Number.NaN, triesLeft: 5 }, true, NOW).verdict).toBe('expired');
    expect(judgeCode({ expiresAt: NOW + MINUTE, triesLeft: Number.NaN }, true, NOW).verdict).toBe('spent');
  });
});

describe('asking for codes', () => {
  it('is allowed three times in fifteen minutes for one address, and again when the oldest is that old', () => {
    expect([SENDS_PER_WINDOW, SEND_WINDOW_MINUTES]).toEqual([3, 15]);
    const sent = [NOW, NOW + MINUTE, NOW + 2 * MINUTE];
    expect(maySendCode([], NOW)).toBe(true);
    expect(maySendCode(sent.slice(0, 2), NOW + 3 * MINUTE)).toBe(true);
    expect(maySendCode(sent, NOW + 3 * MINUTE)).toBe(false);
    expect(maySendCode(sent, NOW + 15 * MINUTE - 1)).toBe(false);
    expect(maySendCode(sent, NOW + 15 * MINUTE)).toBe(true);
  });
});
