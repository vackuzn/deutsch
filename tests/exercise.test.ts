import { describe, expect, it } from 'vitest';
import { buildExercise, buildSession, distractorPool } from '../src/core/exercise';
import type { PhraseData, SectionData } from '../src/core/types';

/** Deterministic pseudo-random generator for tests. */
function seeded(seed = 1) {
  // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const p1: PhraseData = {
  id: 'zum-ausdruck-bringen',
  phrase: 'zum Ausdruck bringen',
  meaning: 'äußern',
  bookExample: '',
  sentences: ['Er [[brachte|verb|stellte,machte,nahm]] seine Sorge [[zum|prep|zur,im]] [[Ausdruck|noun|Eindruck,Abschluss]].'],
};
const p2: PhraseData = {
  id: 'ruecksicht-nehmen',
  phrase: 'Rücksicht nehmen auf',
  meaning: 'rücksichtsvoll sein',
  bookExample: '',
  sentences: ['Wir [[nehmen|verb|machen,geben,stellen]] [[Rücksicht|noun]] [[auf|prep|an,für,zu]] andere.'],
};
const p3: PhraseData = {
  id: 'unter-druck-stehen',
  phrase: 'unter Druck stehen',
  meaning: 'gestresst sein',
  bookExample: '',
  sentences: ['Sie [[steht|verb|liegt,kommt,geht]] [[unter|prep]] [[Druck|noun]].'],
};
const section: SectionData = { id: 't', title: 'T', description: '', phrases: [p1, p2, p3] };

describe('distractorPool', () => {
  it('collects distinct answers per gap type', () => {
    const pool = distractorPool(section);
    expect(pool.noun.sort()).toEqual(['Ausdruck', 'Druck', 'Rücksicht']);
    expect(pool.prep.sort()).toEqual(['auf', 'unter', 'zum']);
  });
});

describe('buildExercise – multiple choice', () => {
  const pool = distractorPool(section);

  it('blanks exactly one gap and offers 4 distinct options containing the answer', () => {
    for (let seed = 1; seed < 50; seed++) {
      const ex = buildExercise(p1, 0, 'mc', pool, seeded(seed));
      expect(ex.blanks).toHaveLength(1);
      const gap = ex.gaps[ex.blanks[0]];
      expect(ex.options).toBeDefined();
      expect(ex.options).toHaveLength(4);
      expect(new Set(ex.options!.map((o) => o.toLowerCase())).size).toBe(4);
      expect(ex.options).toContain(gap.answer);
    }
  });

  it('tops up missing distractors from the pool of the same type, never using an accepted answer', () => {
    // p3's prep gap has no authored distractors → must come from pool (auf, zum)
    for (let seed = 1; seed < 50; seed++) {
      const ex = buildExercise(p3, 0, 'mc', pool, seeded(seed));
      const gap = ex.gaps[ex.blanks[0]];
      if (gap.type !== 'prep') continue;
      const others = ex.options!.filter((o) => o !== 'unter');
      expect(others.every((o) => ['auf', 'zum'].includes(o))).toBe(true);
      expect(ex.options).toHaveLength(3);
    }
  });

  it('uses every gap type across many seeds', () => {
    const types = new Set<string>();
    for (let seed = 1; seed < 60; seed++) {
      const ex = buildExercise(p1, 0, 'mc', pool, seeded(seed));
      types.add(ex.gaps[ex.blanks[0]].type);
    }
    expect(types).toEqual(new Set(['verb', 'noun', 'prep']));
  });
});

describe('buildExercise – input', () => {
  const pool = distractorPool(section);

  it('blanks one or two distinct gaps and has no options', () => {
    const counts = new Set<number>();
    for (let seed = 1; seed < 60; seed++) {
      const ex = buildExercise(p1, 0, 'input', pool, seeded(seed));
      expect(ex.options).toBeUndefined();
      expect(ex.blanks.length).toBeGreaterThanOrEqual(1);
      expect(ex.blanks.length).toBeLessThanOrEqual(2);
      expect(new Set(ex.blanks).size).toBe(ex.blanks.length);
      expect([...ex.blanks].sort()).toEqual(ex.blanks); // in sentence order
      counts.add(ex.blanks.length);
    }
    expect(counts).toEqual(new Set([1, 2]));
  });
});

describe('buildSession', () => {
  it('returns n exercises with distinct phrases when enough phrases exist', () => {
    const s = buildSession(section, 'mc', {}, 3, seeded(3));
    expect(s).toHaveLength(3);
    expect(new Set(s.map((e) => e.phrase.id)).size).toBe(3);
  });

  it('repeats phrases when n exceeds the phrase count', () => {
    expect(buildSession(section, 'input', {}, 7, seeded(3))).toHaveLength(7);
  });

  it('prefers weak phrases', () => {
    const progress = {
      'zum-ausdruck-bringen': { correct: 0, wrong: 10, lastSeen: 1 },
      'ruecksicht-nehmen': { correct: 20, wrong: 0, lastSeen: 1 },
      'unter-druck-stehen': { correct: 20, wrong: 0, lastSeen: 1 },
    };
    let weakFirst = 0;
    for (let seed = 1; seed < 101; seed++) {
      if (buildSession(section, 'mc', progress, 1, seeded(seed))[0].phrase.id === 'zum-ausdruck-bringen') weakFirst++;
    }
    expect(weakFirst).toBeGreaterThan(60);
  });
});

describe('exercise source reference', () => {
  it('remembers which sentence of the phrase it was built from', () => {
    const p: PhraseData = { ...p1, sentences: [...p1.sentences, 'Sie [[brachte|verb|stellte,machte,nahm]] es [[zum|prep|zur,im]] [[Ausdruck|noun|Eindruck,Abschluss]].'] };
    const pool = distractorPool(section);
    expect(buildExercise(p, 1, 'mc', pool, seeded(3)).sentenceIndex).toBe(1);
    expect(buildExercise(p, 0, 'input', pool, seeded(3)).sentenceIndex).toBe(0);
  });
});
