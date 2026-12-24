import { checkAnswer, type CheckResult } from './check';
import { spellingNotes } from './inputRound';
import type { Exercise, PhraseData } from './types';

export interface AnswerResult {
  ok: boolean;
  /** Whether the first attempt was right; same as `ok` if there is only one attempt. */
  firstTry?: boolean;
  perBlank: CheckResult[];
  notes: string[];
}

export class QuizSession {
  index = 0;
  private results: AnswerResult[] = [];

  constructor(readonly exercises: Exercise[]) {}

  get total(): number {
    return this.exercises.length;
  }

  get done(): boolean {
    return this.index >= this.exercises.length;
  }

  get current(): Exercise | undefined {
    return this.exercises[this.index];
  }

  get answered(): boolean {
    return this.results.length > this.index;
  }

  /** Answers are given in the order of `current.blanks`. */
  submit(answers: string[]): AnswerResult {
    const ex = this.current;
    if (!ex) throw new Error('Session is finished');
    if (this.answered) throw new Error('Exercise already answered');
    if (answers.length !== ex.blanks.length) throw new Error(`Expected ${ex.blanks.length} answers`);
    const perBlank = ex.blanks.map((b, i) => checkAnswer(answers[i], ex.gaps[b]));
    const result = { ok: perBlank.every((r) => r.ok), perBlank, notes: spellingNotes(perBlank) };
    this.complete(result);
    return result;
  }

  /** Stores a result determined elsewhere (see InputRound). */
  complete(result: AnswerResult): void {
    if (this.done) throw new Error('Session is finished');
    if (this.answered) throw new Error('Exercise already answered');
    this.results.push(result);
  }

  next(): void {
    if (!this.answered) throw new Error('Answer before moving on');
    this.index++;
  }

  summary(): { correct: number; total: number; missed: PhraseData[] } {
    const missed: PhraseData[] = [];
    this.results.forEach((r, i) => {
      const p = this.exercises[i].phrase;
      if (!r.ok && !missed.includes(p)) missed.push(p);
    });
    return { correct: this.results.filter((r) => r.ok).length, total: this.total, missed };
  }
}
