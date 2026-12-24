import type { Progress } from './progress';

/** Correct answers needed among the last `WINDOW` counted ones. */
export const NEEDED = 3;
export const WINDOW = 4;
/** Days until the next typed answer counts, after the 1st and 2nd correct one. */
export const LEARN_GAPS = [1, 3] as const;
/** Days between refreshers after mastery. The first two lead to "learned", the last is a final check. */
export const REFRESH_GAPS = [7, 21, 60] as const;
const REFRESHERS_TO_LEARN = 2;

export const STEP = { new: 0, recognized: 1, typedOnce: 2, typedTwice: 3, mastered: 4, refreshed: 5, learned: 6 } as const;
export type Step = (typeof STEP)[keyof typeof STEP];

export interface Mastery {
  /** When the phrase was first answered. */
  started: number;
  recognized: boolean;
  /** Last counted typed answers (first try only), oldest first. */
  typed: boolean[];
  /** Successful refreshers since the phrase was mastered. */
  refreshed: number;
  /** The last refresher was missed; the next success repeats its gap instead of moving on. */
  recovering: boolean;
  /** Start of the day from which a typed answer counts; null when nothing more is planned. */
  due: number | null;
}

/** Start of the calendar day `n` days after `time` (local time, safe across daylight saving). */
export function addDays(time: number, n: number): number {
  const d = new Date(time);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime();
}

const correctCount = (typed: boolean[]) => typed.filter(Boolean).length;
const isMastered = (typed: boolean[]) => correctCount(typed) >= NEEDED;

function start(now: number): Mastery {
  return { started: now, recognized: false, typed: [], refreshed: 0, recovering: false, due: addDays(now, 0) };
}

export function stepOf(m: Mastery | undefined): Step {
  if (!m) return STEP.new;
  const n = correctCount(m.typed);
  if (n >= NEEDED) return (STEP.mastered + Math.min(m.refreshed, REFRESHERS_TO_LEARN)) as Step;
  if (n > 0) return (STEP.recognized + n) as Step;
  return m.recognized ? STEP.recognized : STEP.new;
}

/** Whether a typed answer would count now. Phrases never answered are new, not due. */
export function isDue(m: Mastery | undefined, now: number): boolean {
  return !!m && m.due !== null && m.due <= now;
}

/** Records a selection. It can only lift a new phrase to "recognized". */
export function recognize(m: Mastery | undefined, ok: boolean, now: number): Mastery {
  const prev = m ?? start(now);
  return ok && !prev.recognized ? { ...prev, recognized: true } : prev;
}

/** Records the first try of a typed answer. Answers before the due date are practice and change nothing. */
export function answerTyped(m: Mastery | undefined, ok: boolean, now: number): Mastery {
  const prev = m ?? start(now);
  if (!isDue(prev, now)) return prev;
  const typed = [...prev.typed, ok].slice(-WINDOW);
  const mastered = isMastered(typed);
  if (!ok) return { ...prev, typed, refreshed: mastered ? prev.refreshed : 0, recovering: mastered, due: addDays(now, 1) };

  const next: Mastery = { ...prev, recognized: true, typed, recovering: false };
  if (!mastered) return { ...next, due: addDays(now, LEARN_GAPS[correctCount(typed) - 1]) };
  if (!isMastered(prev.typed)) next.refreshed = 0;
  else if (!prev.recovering) next.refreshed = prev.refreshed + 1;
  const gap = REFRESH_GAPS[next.refreshed];
  return { ...next, due: gap === undefined ? null : addDays(now, gap) };
}

/** Whether one more correct answer makes the phrase mastered. */
export function wouldMaster(m: Mastery | undefined): boolean {
  return !!m && !isMastered(m.typed) && isMastered([...m.typed, true].slice(-WINDOW));
}

export interface SectionProgress {
  total: number;
  /** Number of phrases on each step, indexed by STEP. */
  perStep: number[];
  steps: number;
  maxSteps: number;
  /** Rounded down, so 100 means everything is learned. */
  percent: number;
}

export function sectionProgress(progress: Progress, phraseIds: string[]): SectionProgress {
  const perStep = Array.from({ length: STEP.learned + 1 }, () => 0);
  let steps = 0;
  for (const id of phraseIds) {
    const s = stepOf(progress[id]?.mastery);
    perStep[s]++;
    steps += s;
  }
  const maxSteps = phraseIds.length * STEP.learned;
  return { total: phraseIds.length, perStep, steps, maxSteps, percent: maxSteps ? Math.floor((100 * steps) / maxSteps) : 0 };
}

/** The first day (today or later) with something due and how many phrases are due by then. */
export function upcoming(progress: Progress, phraseIds: string[], now: number): { day: number; count: number } | null {
  const today = addDays(now, 0);
  const days = phraseIds.flatMap((id) => {
    const due = progress[id]?.mastery?.due;
    return due === undefined || due === null ? [] : [Math.max(due, today)];
  });
  if (!days.length) return null;
  const day = Math.min(...days);
  return { day, count: days.filter((d) => d === day).length };
}
