import { describe, expect, it } from 'vitest';
import { InputRound, REVEAL_AFTER } from '../src/core/inputRound';
import { parseSentence } from '../src/core/parse';
import type { Exercise } from '../src/core/types';

function exercise(blanks: number[]): Exercise {
  const src = 'Er [[brachte|verb]] es [[zum|prep]] [[Ausdruck|noun]].';
  const { tokens, gaps } = parseSentence(src);
  return { mode: 'input', phrase: { id: 'a', phrase: 'a', meaning: '', bookExample: '', sentences: [src] }, sentenceIndex: 0, tokens, gaps, blanks };
}
const two = () => new InputRound(exercise([0, 2]));
const failTimes = (r: InputRound, n: number) => {
  for (let i = 0; i < n; i++) r.attempt(r.gaps.map((_, k) => `falsch${i}${k}`));
};

describe('InputRound', () => {
  it('allows revealing after three wrong attempts', () => expect(REVEAL_AFTER).toBe(3));

  it('is correct when everything is right at once', () => {
    const r = two();
    r.attempt(['brachte', 'Ausdruck']);
    expect(r.done).toBe(true);
    expect(r.result()).toMatchObject({ ok: true, notes: [] });
  });

  it('still counts as correct after wrong attempts and remembers the guesses', () => {
    const r = two();
    failTimes(r, 2);
    expect(r.done).toBe(false);
    expect(r.wrongAttempts).toBe(2);
    expect(r.attemptsLeft).toBe(1);
    expect(r.gaps[0].wrongGuesses).toEqual(['falsch00', 'falsch10']);
    r.attempt(['brachte', 'Ausdruck']);
    expect(r.result().ok).toBe(true);
  });

  it('locks correct gaps and ignores later input for them', () => {
    const r = two();
    r.attempt(['brachte', 'Eindruck']);
    expect(r.gaps.map((g) => g.state)).toEqual(['solved', 'open']);
    r.attempt(['', 'Ausdruck']);
    expect(r.done).toBe(true);
    expect(r.result().ok).toBe(true);
    expect(r.given).toEqual(['brachte', 'Ausdruck']);
  });

  it('does not count empty gaps as wrong attempts', () => {
    const r = two();
    r.attempt(['brachte', ' ']);
    expect(r.wrongAttempts).toBe(0);
    expect(r.gaps[1].wrongGuesses).toEqual([]);
    r.attempt(['', '']);
    expect(r.wrongAttempts).toBe(0);
  });

  it('keeps spelling notes of gaps solved in earlier attempts', () => {
    const r = two();
    r.attempt(['falsch', 'ausdruck']);
    r.attempt(['brachte', '']);
    expect(r.result().notes).toHaveLength(1);
  });

  it('offers no reveal before the third wrong attempt', () => {
    const r = two();
    failTimes(r, 2);
    expect(r.canShowAnswer).toBe(false);
    expect(r.canOpenGap).toBe(false);
    expect(() => r.showAnswer()).toThrow();
    expect(() => r.openGap(0)).toThrow();
  });

  it('allows further attempts after the third one', () => {
    const r = two();
    failTimes(r, 4);
    expect(r.attemptsLeft).toBe(0);
    r.attempt(['brachte', 'Ausdruck']);
    expect(r.result().ok).toBe(true);
  });

  it('showing the answer ends the question as failed', () => {
    const r = two();
    r.attempt(['brachte', 'x']);
    failTimes(r, 2);
    r.showAnswer();
    expect(r.done).toBe(true);
    expect(r.failed).toBe(true);
    expect(r.gaps.map((g) => g.state)).toEqual(['solved', 'revealed']);
    expect(r.result().ok).toBe(false);
    expect(r.result().perBlank.map((b) => b.ok)).toEqual([true, false]);
  });

  it('opening one gap fails the question but the rest can still be solved', () => {
    const r = two();
    failTimes(r, 3);
    expect(r.canOpenGap).toBe(true);
    r.openGap(0);
    expect(r.failed).toBe(true);
    expect(r.done).toBe(false);
    expect(r.canOpenGap).toBe(false);
    expect(r.canShowAnswer).toBe(true);
    r.attempt(['', 'Ausdruck']);
    expect(r.done).toBe(true);
    expect(r.result().ok).toBe(false);
  });

  it('offers opening a gap only while two or more are open', () => {
    const single = new InputRound(exercise([2]));
    failTimes(single, 3);
    expect(single.canShowAnswer).toBe(true);
    expect(single.canOpenGap).toBe(false);
    const r = two();
    r.attempt(['brachte', 'x']);
    failTimes(r, 2);
    expect(r.canOpenGap).toBe(false);
  });

  it('exposes the latest answers for feedback, null before the first attempt', () => {
    const r = two();
    expect(r.given).toBeNull();
    r.attempt(['a', 'b']);
    expect(r.given).toEqual(['a', 'b']);
    r.attempt(['c', '']);
    expect(r.given).toEqual(['c', 'b']);
  });

  it('rejects misuse', () => {
    const r = two();
    expect(() => r.attempt(['brachte'])).toThrow();
    expect(() => r.result()).toThrow();
    r.attempt(['brachte', 'Ausdruck']);
    expect(() => r.attempt(['brachte', 'Ausdruck'])).toThrow();
  });

  it('knows the first-try result as soon as it is decided', () => {
    const r = two();
    expect(r.firstTry).toBeNull();
    r.attempt(['brachte', '']);
    expect(r.firstTry).toBeNull();
    r.attempt(['', 'Ausdruck']);
    expect(r.firstTry).toBe(true);
    expect(r.result().firstTry).toBe(true);
  });

  it('a later correct attempt is right, but not on the first try', () => {
    const r = two();
    r.attempt(['brachte', 'Eindruck']);
    expect(r.firstTry).toBe(false);
    r.attempt(['', 'Ausdruck']);
    expect(r.result()).toMatchObject({ ok: true, firstTry: false });
  });
});
