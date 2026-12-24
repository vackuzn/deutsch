import { describe, expect, it } from 'vitest';
import {
  loadProgress,
  phraseWeight,
  recordResult,
  resetProgress,
  saveProgress,
  sectionStats,
  type KeyValueStore,
} from '../src/core/progress';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('progress store', () => {
  it('returns empty progress when nothing stored or data is corrupt', () => {
    const store = memoryStore();
    expect(loadProgress(store)).toEqual({});
    store.setItem('progress.v1', '{not json');
    expect(loadProgress(store)).toEqual({});
  });

  it('round-trips through storage', () => {
    const store = memoryStore();
    const p = recordResult({}, 'a', true, 100);
    saveProgress(store, p);
    expect(loadProgress(store)).toEqual({ a: { correct: 1, wrong: 0, lastSeen: 100 } });
  });

  it('reset clears stored progress', () => {
    const store = memoryStore();
    saveProgress(store, recordResult({}, 'a', true, 1));
    resetProgress(store);
    expect(loadProgress(store)).toEqual({});
  });
});

describe('recordResult', () => {
  it('counts correct and wrong answers without mutating input', () => {
    const p0 = {};
    const p1 = recordResult(p0, 'a', true, 1);
    const p2 = recordResult(p1, 'a', false, 2);
    expect(p0).toEqual({});
    expect(p2.a).toEqual({ correct: 1, wrong: 1, lastSeen: 2 });
  });
});

describe('phraseWeight', () => {
  it('ranks weak > unseen > mastered', () => {
    const weak = phraseWeight({ correct: 1, wrong: 4, lastSeen: 0 });
    const unseen = phraseWeight(undefined);
    const mastered = phraseWeight({ correct: 10, wrong: 0, lastSeen: 0 });
    expect(weak).toBeGreaterThan(unseen);
    expect(unseen).toBeGreaterThan(mastered);
    expect(mastered).toBeGreaterThan(0);
  });
});

describe('sectionStats', () => {
  it('aggregates over the given phrase ids only', () => {
    const p = { a: { correct: 2, wrong: 1, lastSeen: 0 }, x: { correct: 5, wrong: 5, lastSeen: 0 } };
    expect(sectionStats(p, ['a', 'b'])).toEqual({ total: 2, seen: 1, correct: 2, wrong: 1 });
  });
});
