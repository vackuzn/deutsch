import { loadProgress, recordMastery, recordResult, resetProgress, saveProgress, type Progress } from '../core/progress';
import type { ModeId } from '../core/types';

/** App-wide progress, persisted in localStorage. */
let progress: Progress = loadProgress(window.localStorage);

export function getProgress(): Progress {
  return progress;
}

export function record(phraseId: string, ok: boolean): void {
  progress = recordResult(progress, phraseId, ok, Date.now());
  saveProgress(window.localStorage, progress);
}

/** Records the first attempt, which alone decides about the steps towards "learned". */
export function recordFirstTry(phraseId: string, mode: ModeId, ok: boolean): void {
  progress = recordMastery(progress, phraseId, mode, ok, Date.now());
  saveProgress(window.localStorage, progress);
}

export function clearProgress(): void {
  resetProgress(window.localStorage);
  progress = {};
}
