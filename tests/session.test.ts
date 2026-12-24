import { describe, expect, it } from 'vitest';
import { QuizSession } from '../src/core/session';
import { parseSentence } from '../src/core/parse';
import type { Exercise, PhraseData } from '../src/core/types';

function exercise(id: string, src: string, blanks: number[], mode: Exercise['mode'] = 'input'): Exercise {
  const phrase: PhraseData = { id, phrase: id, meaning: '', bookExample: '', sentences: [src] };
  const { tokens, gaps } = parseSentence(src);
  return { mode, phrase, sentenceIndex: 0, tokens, gaps, blanks };
}

const e1 = exercise('a', 'Er [[brachte|verb]] es [[zum|prep]] [[Ausdruck|noun]].', [0, 2]);
const e2 = exercise('b', 'Wir [[nehmen|verb]] [[Rücksicht|noun]].', [1]);

describe('QuizSession', () => {
  it('walks through exercises', () => {
    const s = new QuizSession([e1, e2]);
    expect(s.total).toBe(2);
    expect(s.index).toBe(0);
    expect(s.current).toBe(e1);
    s.submit(['brachte', 'Ausdruck']);
    s.next();
    expect(s.current).toBe(e2);
    s.submit(['Rücksicht']);
    s.next();
    expect(s.done).toBe(true);
    expect(s.current).toBeUndefined();
  });

  it('marks an answer correct only if every blank is correct', () => {
    const s = new QuizSession([e1]);
    const r = s.submit(['brachte', 'Eindruck']);
    expect(r.ok).toBe(false);
    expect(r.perBlank.map((b) => b.ok)).toEqual([true, false]);
  });

  it('collects notes from lenient matches', () => {
    const s = new QuizSession([e2]);
    const r = s.submit(['ruecksicht']);
    expect(r.ok).toBe(true);
    expect(r.notes.length).toBe(1);
  });

  it('requires one answer per blank and a single submit per exercise', () => {
    const s = new QuizSession([e1]);
    expect(() => s.submit(['brachte'])).toThrow();
    s.submit(['brachte', 'Ausdruck']);
    expect(() => s.submit(['brachte', 'Ausdruck'])).toThrow();
  });

  it('accepts a result determined elsewhere, once per exercise', () => {
    const s = new QuizSession([e2]);
    const r = { ok: false, perBlank: [{ ok: false as const }], notes: [] };
    s.complete(r);
    expect(s.answered).toBe(true);
    expect(s.summary().missed.map((p) => p.id)).toEqual(['b']);
    expect(() => s.complete(r)).toThrow();
  });

  it('cannot go next before submitting', () => {
    expect(() => new QuizSession([e1]).next()).toThrow();
  });

  it('summarizes score and missed phrases', () => {
    const s = new QuizSession([e1, e2]);
    s.submit(['brachte', 'Ausdruck']);
    s.next();
    s.submit(['Aussicht']);
    s.next();
    const sum = s.summary();
    expect(sum).toMatchObject({ correct: 1, total: 2 });
    expect(sum.missed.map((p) => p.id)).toEqual(['b']);
  });
});
