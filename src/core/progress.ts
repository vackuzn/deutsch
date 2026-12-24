import { answerTyped, recognize, type Mastery } from './mastery';
import type { ModeId } from './types';

export interface PhraseStat {
  correct: number;
  wrong: number;
  lastSeen: number;
  /** Missing for phrases last practiced before mastery was introduced. */
  mastery?: Mastery;
}

export type Progress = Record<string, PhraseStat>;

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY = 'progress.v1';

export function loadProgress(store: KeyValueStore): Progress {
  try {
    const raw = store.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Progress) : {};
  } catch {
    return {};
  }
}

export function saveProgress(store: KeyValueStore, progress: Progress): void {
  store.setItem(KEY, JSON.stringify(progress));
}

export function resetProgress(store: KeyValueStore): void {
  store.removeItem(KEY);
}

export function recordResult(progress: Progress, phraseId: string, ok: boolean, now: number): Progress {
  const prev = progress[phraseId] ?? { correct: 0, wrong: 0, lastSeen: 0 };
  return {
    ...progress,
    [phraseId]: {
      ...prev,
      correct: prev.correct + (ok ? 1 : 0),
      wrong: prev.wrong + (ok ? 0 : 1),
      lastSeen: now,
    },
  };
}

/** Updates the steps towards "learned"; `firstTry` is the result of the first attempt. */
export function recordMastery(progress: Progress, phraseId: string, mode: ModeId, firstTry: boolean, now: number): Progress {
  const prev = progress[phraseId] ?? { correct: 0, wrong: 0, lastSeen: now };
  const update = mode === 'mc' ? recognize : answerTyped;
  return { ...progress, [phraseId]: { ...prev, mastery: update(prev.mastery, firstTry, now) } };
}

/**
 * Selection weight: unseen phrases get a fixed medium weight, seen ones are
 * weighted by error rate (smoothed) and get less likely as they are mastered.
 */
export function phraseWeight(stat: PhraseStat | undefined): number {
  if (!stat) return 2;
  const errorRate = (stat.wrong + 1) / (stat.correct + stat.wrong + 2);
  const familiarity = Math.min(stat.correct, 10) / 10;
  return 0.3 + 4 * errorRate * (1 - 0.5 * familiarity);
}

export function sectionStats(progress: Progress, phraseIds: string[]) {
  let seen = 0;
  let correct = 0;
  let wrong = 0;
  for (const id of phraseIds) {
    const s = progress[id];
    if (!s) continue;
    seen++;
    correct += s.correct;
    wrong += s.wrong;
  }
  return { total: phraseIds.length, seen, correct, wrong };
}
