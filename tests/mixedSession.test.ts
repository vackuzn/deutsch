import { describe, expect, it } from 'vitest';
import { addDays, type Mastery } from '../src/core/mastery';
import { MAX_NEW_PER_DAY, MIN_TYPED, MixedSession, planRound, ROUND_LENGTH } from '../src/core/mixedSession';
import { recordMastery, type Progress } from '../src/core/progress';
import type { Exercise, SectionData } from '../src/core/types';

const NOW = new Date(2026, 0, 20, 12).getTime();

function lcg(seed: number) {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}

const section: SectionData = {
  id: 's', title: '', description: '',
  phrases: Array.from({ length: 40 }, (_, i) => ({
    id: `p${i}`, phrase: `p${i}`, meaning: '', bookExample: '',
    sentences: [0, 1, 2, 3].map((k) => `S${k} [[v${i}|verb|x,y,z]] [[N${i}|noun|A,B,C]] [[zu|prep|an,in,um]].`),
  })),
};
const ids = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `p${i + from}`);

/** Progress with phrases that have the given typed history and due day (relative to today). */
function progressOf(phraseIds: string[], typed: boolean[], dueIn: number, started = -30): Progress {
  const mastery: Mastery = { started: addDays(NOW, started), recognized: true, typed, refreshed: 0, recovering: false, due: addDays(NOW, dueIn) };
  return Object.fromEntries(phraseIds.map((id) => [id, { correct: 0, wrong: 0, lastSeen: 0, mastery }]));
}
const T3 = [true, true, true];

function play(progress: Progress, answer: (ex: Exercise, i: number) => boolean, seed = 1) {
  const s = new MixedSession(section, progress, NOW, lcg(seed));
  const log: { id: string; mode: string; blanks: number; ok: boolean; sentence: number }[] = [];
  const totals: number[] = [];
  while (!s.done) {
    const ex = s.current!;
    const ok = answer(ex, s.index);
    totals.push(s.total);
    log.push({ id: ex.phrase.id, mode: ex.mode, blanks: ex.blanks.length, ok, sentence: ex.sentenceIndex });
    s.complete({ ok: true, firstTry: ok, perBlank: [], notes: [] });
    s.next();
  }
  return { s, log, totals };
}
const typedOf = (log: { mode: string }[]) => log.filter((l) => l.mode === 'input');

describe('planRound', () => {
  it('starts with six new phrases', () => {
    const p = planRound(section, {}, NOW, lcg(1));
    expect(p).toMatchObject({ refreshers: [], active: [] });
    expect(new Set(p.fresh).size).toBe(6);
  });

  it('takes refreshers first, then phrases in progress, then at most three new ones', () => {
    const progress = { ...progressOf(ids(2), T3, 0), ...progressOf(ids(4, 2), [true], -1), ...progressOf(ids(3, 10), [true], 1) };
    const p = planRound(section, progress, NOW, lcg(1));
    expect(p.refreshers.sort()).toEqual(ids(2));
    expect(p.active.sort()).toEqual(ids(4, 2));
    expect(p.fresh).toHaveLength(3);
    for (const id of p.fresh) expect(progress[id]).toBeUndefined();
  });

  it('never exceeds the round length and adds nothing new when enough is due', () => {
    const progress = { ...progressOf(ids(8), T3, 0), ...progressOf(ids(8, 8), [true], 0) };
    const p = planRound(section, progress, NOW, lcg(1));
    expect(p.refreshers).toHaveLength(8);
    expect(p.active).toHaveLength(ROUND_LENGTH - 8);
    expect(p.fresh).toEqual([]);
  });

  it('limits new phrases per day', () => {
    const done = (n: number) => progressOf(ids(n), [true], 1, 0);
    expect(planRound(section, done(MAX_NEW_PER_DAY - 2), NOW, lcg(1)).fresh).toHaveLength(2);
    expect(planRound(section, done(MAX_NEW_PER_DAY), NOW, lcg(1)).fresh).toEqual([]);
  });

  it('takes the longest overdue first', () => {
    const progress = { ...progressOf(ids(12), [true], 0), ...progressOf(['p30'], [true], -9) };
    expect(planRound(section, progress, NOW, lcg(1)).active).toContain('p30');
  });
});

describe('MixedSession', () => {
  it('introduces a new phrase by selection and then asks to type it in another sentence', () => {
    const { log } = play({}, () => true);
    expect(log).toHaveLength(ROUND_LENGTH);
    for (const id of new Set(log.map((l) => l.id))) {
      const own = log.filter((l) => l.id === id);
      expect(own.map((l) => l.mode)).toEqual(['mc', 'input']);
      expect(own[0].sentence).not.toBe(own[1].sentence);
    }
  });

  it('asks for two gaps after a series of correct answers', () => {
    const { log } = play(progressOf(ids(12), [true], 0), () => true);
    expect(log.map((l) => l.mode)).toEqual(Array(12).fill('input'));
    expect(log.map((l) => l.blanks)).toEqual([1, 1, ...Array(10).fill(2)]);
  });

  it('switches to selection after a mistake and back after two correct answers', () => {
    const { log } = play(progressOf(ids(12), [true], 0), (_, i) => i !== 0);
    expect(log.slice(0, 4).map((l) => l.mode)).toEqual(['input', 'mc', 'mc', 'input']);
  });

  it('always types refreshers', () => {
    const { log } = play(progressOf(ids(12), T3, 0), () => false);
    const first = log.filter((l, i) => log.findIndex((x) => x.id === l.id) === i);
    expect(typedOf(first)).toHaveLength(first.length);
  });

  it('brings a missed phrase back once, as a selection a few questions later', () => {
    const { log, totals } = play(progressOf(ids(8), [true], 0), (_, i) => i !== 0);
    const at = log.flatMap((l, i) => (l.id === log[0].id ? [i] : []));
    expect(at).toEqual([0, 4]);
    expect(log[4].mode).toBe('mc');
    expect(Math.max(...totals)).toBeLessThanOrEqual(ROUND_LENGTH);
  });

  it('keeps within the round length, never repeats a phrase back to back and types a minimum, whatever is answered', () => {
    const starts: Progress[] = [{}, progressOf(ids(12), [true], 0), progressOf(ids(5), [true], 0), { ...progressOf(ids(3), T3, 0), ...progressOf(ids(3, 5), [true], 0) }];
    for (const progress of starts) {
      for (let seed = 1; seed <= 40; seed++) {
        const rng = lcg(seed * 77);
        const chance = seed % 4 ? (seed % 4) / 4 : 0;
        const { log, totals, s } = play(progress, () => rng() < chance, seed);
        expect(log.length).toBeLessThanOrEqual(ROUND_LENGTH);
        expect(log.length).toBe(s.total);
        expect(new Set(totals).size === 1 || Math.max(...totals) <= ROUND_LENGTH).toBe(true);
        expect(typedOf(log).length).toBeGreaterThanOrEqual(MIN_TYPED);
        log.forEach((l, i) => i && expect(l.id).not.toBe(log[i - 1].id));
      }
    }
  });

  it('when struggling, leaves the best known phrases for typing', () => {
    const progress = { ...progressOf(ids(8), [], 0), ...progressOf(ids(2, 20), [true, true], 0) };
    const { log } = play(progress, () => false);
    expect(typedOf(log).length).toBeGreaterThanOrEqual(MIN_TYPED);
    const first = [...new Set(log.slice(1).map((l) => l.id))].filter((id) => id !== log[0].id);
    const best = first.filter((id) => ids(2, 20).includes(id));
    expect(best.length).toBeGreaterThan(0);
    expect(first.slice(-best.length)).toEqual(best);
  });

  it('is empty when nothing is due and the daily limit is reached', () => {
    const s = new MixedSession(section, progressOf(ids(MAX_NEW_PER_DAY), [true], 1, 0), NOW, lcg(1));
    expect(s.total).toBe(0);
    expect(s.done).toBe(true);
  });

  it('logs first-try results for the report', () => {
    const { s, log } = play({}, (_, i) => i !== 1);
    expect(s.answers).toEqual(log.map((l) => ({ phraseId: l.id, mode: l.mode, firstTry: l.ok })));
    expect(recordMastery({}, log[0].id, 'mc', true, NOW)[log[0].id].mastery?.recognized).toBe(true);
  });
});
