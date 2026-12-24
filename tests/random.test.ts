import { describe, expect, it } from 'vitest';
import { shuffle, weightedSample } from '../src/core/random';

describe('shuffle', () => {
  it('keeps all elements and does not mutate input', () => {
    const a = [1, 2, 3, 4, 5];
    const s = shuffle(a);
    expect(a).toEqual([1, 2, 3, 4, 5]);
    expect([...s].sort()).toEqual(a);
  });
});

describe('weightedSample', () => {
  it('returns distinct items, at most n and at most items.length', () => {
    const r = weightedSample([1, 2, 3], () => 1, 5);
    expect(new Set(r).size).toBe(3);
    expect(weightedSample([1, 2, 3], () => 1, 2)).toHaveLength(2);
  });

  it('favours heavier items', () => {
    let heavy = 0;
    for (let i = 0; i < 500; i++) if (weightedSample(['a', 'b'], (x) => (x === 'a' ? 9 : 1), 1)[0] === 'a') heavy++;
    expect(heavy).toBeGreaterThan(400);
  });
});
