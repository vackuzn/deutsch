import { describe, expect, it } from 'vitest';
import { addDays, type Mastery } from '../src/core/mastery';
import { recordMastery, type Progress } from '../src/core/progress';
import { relativeDay, roundPreview, roundReport } from '../src/core/roundReport';

const NOW = new Date(2026, 0, 20, 12).getTime();
const m = (typed: boolean[], extra: Partial<Mastery> = {}): Mastery => ({ started: addDays(NOW, -30), recognized: true, typed, refreshed: 0, recovering: false, due: addDays(NOW, 0), ...extra });
const stat = (mastery: Mastery) => ({ correct: 0, wrong: 0, lastSeen: 0, mastery });
const T = true;

describe('roundPreview', () => {
  it('counts what the round contains, names phrases close to mastery and estimates the time', () => {
    const progress: Progress = { a: stat(m([T, T, T])), b: stat(m([T, T])), c: stat(m([T])) };
    expect(roundPreview({ refreshers: ['a'], active: ['b', 'c'], fresh: ['d', 'e'] }, progress)).toEqual({ refresh: 1, active: 2, fresh: 2, nearMastery: ['b'], questions: 7, minutes: 4 });
  });
});

describe('roundReport', () => {
  const before: Progress = {
    near: stat(m([T, T])), old: stat(m([T, T, T])), last: stat(m([T, T, T, T], { refreshed: 1 })), act: stat(m([T])), miss: stat(m([T])), same: stat(m([T])),
  };
  const answers = [
    { phraseId: 'near', mode: 'input', firstTry: true },
    { phraseId: 'old', mode: 'input', firstTry: true },
    { phraseId: 'last', mode: 'input', firstTry: true },
    { phraseId: 'act', mode: 'input', firstTry: true },
    { phraseId: 'miss', mode: 'input', firstTry: false },
    { phraseId: 'miss', mode: 'mc', firstTry: true },
    { phraseId: 'new', mode: 'mc', firstTry: true },
    { phraseId: 'same', mode: 'mc', firstTry: true },
  ] as const;
  const after = answers.reduce<Progress>((p, a) => recordMastery(p, a.phraseId, a.mode, a.firstTry, NOW), before);
  const ids = ['near', 'old', 'last', 'act', 'miss', 'same', 'new', 'unseen'];
  const r = roundReport(ids, before, after, [...answers], NOW);

  it('sorts phrases by what changed', () => {
    expect(r).toMatchObject({ learned: ['last'], mastered: ['near'], refreshed: ['old'], typed: ['act'], recognized: ['new'], again: ['miss'], practiced: ['same'] });
  });

  it('compares the section before and after', () => {
    expect(r.after.steps - r.before.steps).toBe(5);
    expect(r.gained).toBe(5);
  });

  it('says what comes next', () => {
    expect(r.next).toEqual({ day: addDays(NOW, 0), count: 2 });
  });

  it('a recovered refresher counts as refreshed although its step stays', () => {
    const b: Progress = { a: stat(m([T, T, T, false], { recovering: true })) };
    const log = [{ phraseId: 'a', mode: 'input' as const, firstTry: true }];
    const a = recordMastery(b, 'a', 'input', true, NOW);
    expect(roundReport(['a'], b, a, log, NOW)).toMatchObject({ refreshed: ['a'], practiced: [], gained: 0 });
  });

  it('can lose steps and says so', () => {
    const b: Progress = { a: stat(m([T, T, T, false])) };
    const a = recordMastery(b, 'a', 'input', false, NOW);
    expect(roundReport(['a'], b, a, [{ phraseId: 'a', mode: 'input', firstTry: false }], NOW)).toMatchObject({ gained: -1, again: ['a'] });
  });
});

describe('relativeDay', () => {
  it('uses words for near days and a date otherwise', () => {
    expect(relativeDay(NOW, NOW)).toBe('heute');
    expect(relativeDay(addDays(NOW, 1), NOW)).toBe('morgen');
    expect(relativeDay(addDays(NOW, 14), NOW)).toBe('am 3. Februar');
  });
});
