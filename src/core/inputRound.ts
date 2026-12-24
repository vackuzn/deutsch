import { checkAnswer, type CheckResult } from './check';
import type { AnswerResult } from './session';
import type { Exercise, Gap } from './types';

/** Wrong attempts needed before the answer may be revealed. */
export const REVEAL_AFTER = 3;

export interface RoundGap {
  readonly gap: Gap;
  /** 'solved' by the user or 'revealed' on request; both are final. */
  state: 'open' | 'solved' | 'revealed';
  wrongGuesses: string[];
  /** Latest non-empty input. */
  given: string;
  check: CheckResult;
}

/**
 * One free-input question with repeated attempts. Correct gaps are locked,
 * the others stay open. Revealing anything makes the question count as failed.
 * All arrays are in the order of `exercise.blanks`.
 */
export class InputRound {
  readonly gaps: RoundGap[];
  wrongAttempts = 0;

  constructor(exercise: Exercise) {
    this.gaps = exercise.blanks.map((b) => ({ gap: exercise.gaps[b], state: 'open', wrongGuesses: [], given: '', check: { ok: false } }));
  }

  private get openCount(): number {
    return this.gaps.filter((g) => g.state === 'open').length;
  }

  get done(): boolean {
    return this.openCount === 0;
  }

  get failed(): boolean {
    return this.gaps.some((g) => g.state === 'revealed');
  }

  /** Result of the first try, or null while it is still open. */
  get firstTry(): boolean | null {
    if (this.wrongAttempts || this.failed) return false;
    return this.done ? true : null;
  }

  /** Wrong attempts left until revealing is allowed. */
  get attemptsLeft(): number {
    return Math.max(0, REVEAL_AFTER - this.wrongAttempts);
  }

  get canShowAnswer(): boolean {
    return !this.done && this.attemptsLeft === 0;
  }

  /** With a single open gap, opening it would be the same as showing the answer. */
  get canOpenGap(): boolean {
    return this.canShowAnswer && this.openCount >= 2;
  }

  /** Latest answers, or null before the first attempt. */
  get given(): string[] | null {
    return this.gaps.some((g) => g.given) ? this.gaps.map((g) => g.given) : null;
  }

  /** Checks all open gaps. Empty ones are skipped and never count as a mistake. */
  attempt(answers: string[]): void {
    if (this.done) throw new Error('Round is finished');
    if (answers.length !== this.gaps.length) throw new Error(`Expected ${this.gaps.length} answers`);
    let mistake = false;
    this.gaps.forEach((g, i) => {
      const answer = answers[i].trim();
      if (g.state !== 'open' || !answer) return;
      g.given = answer;
      g.check = checkAnswer(answer, g.gap);
      if (g.check.ok) {
        g.state = 'solved';
      } else {
        g.wrongGuesses.push(answer);
        mistake = true;
      }
    });
    if (mistake) this.wrongAttempts++;
  }

  openGap(index: number): void {
    if (!this.canOpenGap || this.gaps[index]?.state !== 'open') throw new Error('Gap cannot be opened');
    this.gaps[index].state = 'revealed';
  }

  showAnswer(): void {
    if (!this.canShowAnswer) throw new Error('Answer cannot be shown yet');
    for (const g of this.gaps) if (g.state === 'open') g.state = 'revealed';
  }

  result(): AnswerResult {
    if (!this.done) throw new Error('Round is not finished');
    const perBlank = this.gaps.map((g) => g.check);
    return { ok: !this.failed, firstTry: this.firstTry === true, perBlank, notes: spellingNotes(perBlank) };
  }
}

export function spellingNotes(checks: CheckResult[]): string[] {
  return checks.flatMap((r) => (r.ok && !r.exact ? [r.note] : []));
}
