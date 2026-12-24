import { addDays, sectionProgress, STEP, stepOf, upcoming, wouldMaster, type SectionProgress } from './mastery';
import { QUESTIONS_PER_NEW, type RoundAnswer, type RoundPlan } from './mixedSession';
import type { Progress } from './progress';

const SECONDS_SELECT = 15;
const SECONDS_TYPE = 35;

export interface RoundPreview {
  refresh: number;
  active: number;
  fresh: number;
  /** Phrases that one correct answer makes mastered. */
  nearMastery: string[];
  questions: number;
  minutes: number;
}

export function roundPreview(plan: RoundPlan, progress: Progress): RoundPreview {
  const due = plan.refreshers.length + plan.active.length;
  const fresh = plan.fresh.length;
  return {
    refresh: plan.refreshers.length,
    active: plan.active.length,
    fresh,
    nearMastery: plan.active.filter((id) => wouldMaster(progress[id]?.mastery)),
    questions: due + QUESTIONS_PER_NEW * fresh,
    minutes: Math.ceil(((due + fresh) * SECONDS_TYPE + fresh * SECONDS_SELECT) / 60),
  };
}

export interface RoundReport {
  before: SectionProgress;
  after: SectionProgress;
  /** Steps won; negative if more were lost. */
  gained: number;
  learned: string[];
  mastered: string[];
  /** Still known after a longer break. */
  refreshed: string[];
  typed: string[];
  recognized: string[];
  /** Missed at least once, whether or not they climbed as well. */
  again: string[];
  /** Answered correctly without reaching a new step. */
  practiced: string[];
  next: { day: number; count: number } | null;
}

/** What a round changed, by phrase id. */
export function roundReport(sectionIds: string[], before: Progress, after: Progress, answers: RoundAnswer[], now: number): RoundReport {
  const a = sectionProgress(before, sectionIds);
  const b = sectionProgress(after, sectionIds);
  const report: RoundReport = {
    before: a, after: b, gained: b.steps - a.steps,
    learned: [], mastered: [], refreshed: [], typed: [], recognized: [], again: [], practiced: [],
    next: upcoming(after, sectionIds, now),
  };
  for (const id of new Set(answers.map((x) => x.phraseId))) {
    const own = answers.filter((x) => x.phraseId === id);
    const missed = own.some((x) => !x.firstTry);
    const from = stepOf(before[id]?.mastery);
    const to = stepOf(after[id]?.mastery);
    if (missed) report.again.push(id);
    if (to > from) {
      if (to === STEP.learned) report.learned.push(id);
      else if (to === STEP.refreshed) report.refreshed.push(id);
      else if (to === STEP.mastered) report.mastered.push(id);
      else if (to === STEP.recognized) report.recognized.push(id);
      else report.typed.push(id);
    } else if (!missed) {
      const refreshed = from >= STEP.mastered && own.some((x) => x.mode === 'input');
      (refreshed ? report.refreshed : report.practiced).push(id);
    }
  }
  return report;
}

/** "heute", "morgen" or "am 3. Februar". */
export function relativeDay(day: number, now: number): string {
  const start = addDays(day, 0);
  if (start <= addDays(now, 0)) return 'heute';
  if (start === addDays(now, 1)) return 'morgen';
  return `am ${new Date(day).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}`;
}
