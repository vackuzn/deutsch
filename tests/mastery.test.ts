import { describe, expect, it } from 'vitest';
import { addDays, answerTyped, isDue, recognize, sectionProgress, stepOf, upcoming, wouldMaster, type Mastery } from '../src/core/mastery';
import { recordMastery, recordResult } from '../src/core/progress';

const D0 = new Date(2026, 0, 10, 18, 0).getTime();
const day = (n: number, hour = 9) => new Date(2026, 0, 10 + n, hour).getTime();

/** Applies [day, ok] answers in order. */
const typed = (...answers: [number, boolean][]) =>
  answers.reduce<Mastery | undefined>((m, [d, ok]) => answerTyped(m, ok, day(d)), undefined);
const mastered = () => typed([0, true], [1, true], [4, true])!;

describe('steps', () => {
  it('climbs from new over recognized and typed to mastered, refreshed and learned', () => {
    expect(stepOf(undefined)).toBe(0);
    let m = recognize(undefined, true, D0);
    expect(stepOf(m)).toBe(1);
    const seen: number[] = [];
    for (const d of [0, 1, 4, 11, 32]) {
      m = answerTyped(m, true, day(d));
      seen.push(stepOf(m));
    }
    expect(seen).toEqual([2, 3, 4, 5, 6]);
  });

  it('a wrong selection starts the phrase but does not recognize it', () => {
    const m = recognize(undefined, false, D0);
    expect(stepOf(m)).toBe(0);
    expect(isDue(m, D0)).toBe(true);
  });

  it('selection never goes beyond recognized and never lowers a phrase', () => {
    const m = typed([0, true])!;
    expect(stepOf(recognize(m, false, day(1)))).toBe(2);
    expect(stepOf(recognize(m, true, day(1)))).toBe(2);
  });

  it('typed without selection first also counts as recognized', () => {
    expect(stepOf(typed([0, true], [1, false], [2, false], [3, false], [4, false]))).toBe(1);
  });
});

describe('due dates', () => {
  it('uses calendar days, so an evening answer is due again next morning', () => {
    const m = answerTyped(undefined, true, new Date(2026, 0, 10, 23, 30).getTime());
    expect(isDue(m, new Date(2026, 0, 10, 23, 59).getTime())).toBe(false);
    expect(isDue(m, new Date(2026, 0, 11, 6, 0).getTime())).toBe(true);
  });

  it('grows: 1, 3, 7, 21 and 60 days, then nothing more is due', () => {
    let m: Mastery | undefined;
    let d = 0;
    for (const gap of [1, 3, 7, 21, 60]) {
      m = answerTyped(m, true, day(d));
      expect(isDue(m, day(d + gap - 1))).toBe(false);
      expect(isDue(m, day(d + gap))).toBe(true);
      d += gap;
    }
    m = answerTyped(m, true, day(d));
    expect(isDue(m, day(d + 5000))).toBe(false);
    expect(stepOf(m)).toBe(6);
  });

  it('ignores answers before the due date, right or wrong', () => {
    const m = typed([0, true])!;
    expect(answerTyped(m, true, day(0, 20))).toBe(m);
    expect(answerTyped(m, false, day(0, 20))).toBe(m);
  });

  it('new phrases are not due, recognized ones are', () => {
    expect(isDue(undefined, D0)).toBe(false);
    expect(isDue(recognize(undefined, true, D0), D0)).toBe(true);
  });

  it('adds calendar days across daylight saving changes', () => {
    expect(addDays(new Date(2026, 2, 28, 15).getTime(), 2)).toBe(new Date(2026, 2, 30).getTime());
  });
});

describe('mistakes', () => {
  it('makes the phrase due the next day', () => {
    const m = typed([0, true], [1, false])!;
    expect(isDue(m, day(1, 23))).toBe(false);
    expect(isDue(m, day(2))).toBe(true);
    expect(stepOf(m)).toBe(2);
  });

  it('needs three of the last four', () => {
    expect(stepOf(typed([0, true], [1, true], [4, false], [5, true]))).toBe(4);
    expect(stepOf(typed([0, true], [1, false], [2, false], [3, true]))).toBe(3);
  });

  it('a missed refresher keeps mastery, returns next day and then repeats the same gap', () => {
    let m = answerTyped(mastered(), false, day(11));
    expect(stepOf(m)).toBe(4);
    m = answerTyped(m, true, day(12));
    expect(stepOf(m)).toBe(4);
    expect(isDue(m, day(18))).toBe(false);
    expect(isDue(m, day(19))).toBe(true);
    expect(stepOf(answerTyped(m, true, day(19)))).toBe(5);
  });

  it('a second miss within four answers removes mastery and refreshers start over', () => {
    let m = answerTyped(mastered(), true, day(11));
    m = answerTyped(m, false, day(32));
    expect(stepOf(m)).toBe(5);
    m = answerTyped(m, false, day(33));
    expect(stepOf(m)).toBe(3);
    m = answerTyped(m, true, day(34));
    m = answerTyped(m, true, day(37));
    m = answerTyped(m, true, day(40));
    expect(stepOf(m)).toBe(4);
  });
});

describe('wouldMaster', () => {
  it('is true only if one more correct answer reaches mastery', () => {
    expect(wouldMaster(typed([0, true], [1, true]))).toBe(true);
    expect(wouldMaster(typed([0, true]))).toBe(false);
    expect(wouldMaster(typed([0, true], [1, false], [2, false], [3, true]))).toBe(false);
    expect(wouldMaster(mastered())).toBe(false);
  });
});

describe('recordMastery', () => {
  it('stores mastery next to the old counters and keeps both', () => {
    const old = { a: { correct: 3, wrong: 1, lastSeen: 5 } };
    const p1 = recordMastery(old, 'a', 'input', true, D0);
    expect(old.a).not.toHaveProperty('mastery');
    expect(p1.a).toMatchObject({ correct: 3, wrong: 1 });
    const p2 = recordResult(p1, 'a', true, D0);
    expect(stepOf(p2.a.mastery)).toBe(2);
    expect(p2.a.correct).toBe(4);
  });

  it('selection only recognizes', () => {
    const p = recordMastery({}, 'a', 'mc', true, D0);
    expect(p.a).toMatchObject({ correct: 0, wrong: 0 });
    expect(stepOf(p.a.mastery)).toBe(1);
  });
});

describe('sectionProgress', () => {
  it('counts phrases per step and reaches 100 % only when everything is learned', () => {
    const p = recordMastery(recordMastery({}, 'a', 'mc', true, D0), 'b', 'input', true, D0);
    expect(sectionProgress(p, ['a', 'b', 'c'])).toEqual({ total: 3, perStep: [1, 1, 1, 0, 0, 0, 0], steps: 3, maxSteps: 18, percent: 16 });
    expect(sectionProgress({}, [])).toMatchObject({ percent: 0 });
  });

  it('starts at zero for progress from before mastery existed', () => {
    expect(sectionProgress({ a: { correct: 9, wrong: 0, lastSeen: 1 } }, ['a']).steps).toBe(0);
  });
});

describe('upcoming', () => {
  const p = (() => {
    let q = recordMastery({}, 'a', 'input', true, D0);
    q = recordMastery(q, 'b', 'input', true, D0);
    return q;
  })();
  it('reports the next day on which something is due', () => {
    expect(upcoming(p, ['a', 'b', 'c'], D0)).toEqual({ day: addDays(D0, 1), count: 2 });
  });
  it('reports today while something is due and null if nothing is planned', () => {
    expect(upcoming(p, ['a', 'b'], day(2))).toEqual({ day: addDays(day(2), 0), count: 2 });
    expect(upcoming({}, ['a'], D0)).toBeNull();
  });
});
