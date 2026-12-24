import { buildExercise, distractorPool, type Pool } from './exercise';
import { addDays, isDue, STEP, stepOf } from './mastery';
import { parseSentence } from './parse';
import { phraseWeight, type Progress } from './progress';
import { pick, shuffle, weightedSample, type Rng } from './random';
import { QuizSession, type AnswerResult } from './session';
import type { Exercise, ModeId, PhraseData, SectionData } from './types';

export const ROUND_LENGTH = 12;
export const MIN_TYPED = 2;
export const MAX_NEW_PER_DAY = 12;
/** New phrases per round: more while little is due. */
const NEW_IF_LITTLE_DUE = 6;
const NEW_OTHERWISE = 3;
const LITTLE_DUE = 6;
/** A new phrase is selected first and typed later, so it takes two questions. */
export const QUESTIONS_PER_NEW = 2;
/** Other questions between two of the same phrase. */
const DISTANCE = 3;
const STREAK_TO_LEVEL_UP = 2;

export interface RoundPlan {
  refreshers: string[];
  active: string[];
  fresh: string[];
}

/** Picks the phrases of a round: refreshers, then phrases in progress, then new ones. */
export function planRound(section: SectionData, progress: Progress, now: number, rng: Rng = Math.random): RoundPlan {
  const mastery = (id: string) => progress[id]?.mastery;
  const ids = section.phrases.map((p) => p.id);
  const due = shuffle(ids.filter((id) => isDue(mastery(id), now)), rng).sort((a, b) => mastery(a)!.due! - mastery(b)!.due!);
  const refreshers = due.filter((id) => stepOf(mastery(id)) >= STEP.mastered).slice(0, ROUND_LENGTH);
  const active = due.filter((id) => stepOf(mastery(id)) < STEP.mastered).slice(0, ROUND_LENGTH - refreshers.length);

  const today = addDays(now, 0);
  const startedToday = ids.filter((id) => (mastery(id)?.started ?? 0) >= today).length;
  const planned = refreshers.length + active.length;
  const limit = Math.min(
    planned < LITTLE_DUE ? NEW_IF_LITTLE_DUE : NEW_OTHERWISE,
    MAX_NEW_PER_DAY - startedToday,
    Math.floor((ROUND_LENGTH - planned) / QUESTIONS_PER_NEW),
  );
  const fresh = limit > 0 ? weightedSample(ids.filter((id) => !mastery(id)), (id) => phraseWeight(progress[id]), limit, rng) : [];
  return { refreshers, active, fresh };
}

export interface RoundAnswer {
  phraseId: string;
  mode: ModeId;
  firstTry: boolean;
}

/** 1: select, 2: type one gap, 3: type two gaps. */
type Level = 1 | 2 | 3;

interface Item {
  phrase: PhraseData;
  /** 'fresh' is a first selection, 'followUp' its typed question, 'return' a missed phrase. */
  kind: 'refresher' | 'active' | 'fresh' | 'followUp' | 'return';
  step: number;
  /** Earliest question index, to keep questions of the same phrase apart. */
  from: number;
  /** For 'fresh': whether a typed question comes later in this round. */
  followUp: boolean;
}

/** A round whose difficulty follows the answers. Exercises are created one at a time. */
export class MixedSession extends QuizSession {
  readonly answers: RoundAnswer[] = [];
  private level: Level = 2;
  private streak = 0;
  private queue: Item[];
  private item: Item | undefined;
  private readonly returned = new Set<string>();
  private readonly usedSentences = new Map<string, Set<number>>();
  private readonly pool: Pool;

  constructor(section: SectionData, progress: Progress, now: number, private readonly rng: Rng = Math.random) {
    super([]);
    this.pool = distractorPool(section);
    const byId = new Map(section.phrases.map((p) => [p.id, p]));
    const plan = planRound(section, progress, now, rng);
    const items = (ids: string[], kind: Item['kind']): Item[] =>
      ids.map((id) => ({ phrase: byId.get(id)!, kind, step: stepOf(progress[id]?.mastery), from: 0, followUp: kind === 'fresh' }));
    // New phrases go first so that their typed question can follow at a distance.
    this.queue = [...items(plan.fresh, 'fresh'), ...shuffle([...items(plan.refreshers, 'refresher'), ...items(plan.active, 'active')], rng)];
    this.pushNext();
  }

  override get total(): number {
    return this.exercises.length + this.remaining;
  }

  override complete(result: AnswerResult): void {
    super.complete(result);
    const item = this.item!;
    const { phrase, mode } = this.current!;
    const firstTry = result.firstTry ?? result.ok;
    this.answers.push({ phraseId: phrase.id, mode, firstTry });
    this.adapt(firstTry);
    const from = this.index + 1 + DISTANCE;
    if (firstTry) {
      if (item.kind === 'fresh' && item.followUp) this.queue.push({ ...item, kind: 'followUp', step: STEP.recognized, from });
    } else if (!this.returned.has(phrase.id) && ((item.kind === 'fresh' && item.followUp) || this.makeRoom())) {
      this.returned.add(phrase.id);
      this.queue.push({ ...item, kind: 'return', from });
    }
  }

  override next(): void {
    super.next();
    this.pushNext();
  }

  /** Questions still to come after the current one. */
  private get remaining(): number {
    const pending = this.answered || !this.item ? 0 : Number(this.item.kind === 'fresh' && this.item.followUp);
    return pending + this.queue.reduce((n, i) => n + (i.kind === 'fresh' && i.followUp ? QUESTIONS_PER_NEW : 1), 0);
  }

  private adapt(ok: boolean): void {
    if (!ok) {
      this.level = Math.max(1, this.level - 1) as Level;
      this.streak = 0;
    } else if (++this.streak === STREAK_TO_LEVEL_UP) {
      this.level = Math.min(3, this.level + 1) as Level;
      this.streak = 0;
    }
  }

  /** Frees one question for a returning phrase. Whatever is dropped stays due for the next round. */
  private makeRoom(): boolean {
    if (!this.queue.length) return false;
    if (this.total < ROUND_LENGTH) return true;
    const fresh = this.queue.findLast((i) => i.kind === 'fresh' && i.followUp);
    if (fresh) {
      fresh.followUp = false;
      return true;
    }
    const droppable = this.queue.filter((i) => i.kind === 'followUp' || i.kind === 'active');
    // Keep at least one other question between the two of the returning phrase.
    if (!droppable.length || this.queue.length < 2) return false;
    const weakest = droppable.reduce((a, b) => (b.step < a.step ? b : a));
    this.queue.splice(this.queue.indexOf(weakest), 1);
    return true;
  }

  private takeNext(): Item | undefined {
    const last = this.item?.phrase;
    const others = this.queue.filter((i) => i.phrase !== last);
    if (!others.length) return undefined;
    const ready = others.filter((i) => i.from <= this.index);
    const repeat = ready.find((i) => i.kind === 'followUp' || i.kind === 'return');
    const byStep = (a: Item, b: Item) => a.step - b.step;
    const next =
      repeat ??
      // When struggling, save the best known phrases for the typed minimum at the end.
      (this.level === 1 ? ready.slice().sort(byStep)[0] : ready[0]) ??
      others.slice().sort((a, b) => a.from - b.from)[0];
    this.queue.splice(this.queue.indexOf(next), 1);
    return next;
  }

  private pushNext(): void {
    this.item = this.takeNext();
    if (this.item) this.exercises.push(this.build(this.item));
    else this.queue = [];
  }

  private levelFor(item: Item): Level {
    if (item.kind === 'fresh') return 1;
    const typed = this.answers.filter((a) => a.mode === 'input').length;
    // Count only questions that are certain to come and can be typed.
    const later = this.queue.filter((i) => i.kind !== 'fresh' && i.phrase !== item.phrase).length;
    const mustType = MIN_TYPED - typed > later;
    if (item.kind === 'return') return mustType ? 2 : 1;
    return item.kind === 'refresher' || mustType ? (Math.max(2, this.level) as Level) : this.level;
  }

  private build(item: Item): Exercise {
    const { phrase } = item;
    const level = this.levelFor(item);
    const used = this.usedSentences.get(phrase.id) ?? new Set<number>();
    this.usedSentences.set(phrase.id, used);
    const all = phrase.sentences.map((_, i) => i);
    const unused = all.filter((i) => !used.has(i));
    const candidates = unused.length ? unused : all;
    const wide = level === 3 ? candidates.filter((i) => parseSentence(phrase.sentences[i]).gaps.length > 1) : [];
    const sentence = pick(wide.length ? wide : candidates, this.rng);
    used.add(sentence);
    return buildExercise(phrase, sentence, level === 1 ? 'mc' : 'input', this.pool, this.rng, level === 3 ? 2 : 1);
  }
}
