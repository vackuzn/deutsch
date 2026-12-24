import { loadProgress, recordResult, resetProgress, saveProgress, type Progress } from '../core/progress';

/** App-wide progress, persisted in localStorage. */
let progress: Progress = loadProgress(window.localStorage);

export function getProgress(): Progress {
  return progress;
}

export function record(phraseId: string, ok: boolean): void {
  progress = recordResult(progress, phraseId, ok, Date.now());
  saveProgress(window.localStorage, progress);
}

export function clearProgress(): void {
  resetProgress(window.localStorage);
  progress = {};
}
