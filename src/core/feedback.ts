/**
 * User feedback on a single exercise: payload, validation (shared with the
 * feedback Worker in `worker/`), GitHub issue formatting and an offline queue.
 * Must stay free of DOM and browser-only APIs.
 */
import { solutionText } from './parse';
import type { KeyValueStore } from './progress';
import type { Exercise, ModeId } from './types';

export const FEEDBACK_MAX_TEXT = 2000;
export const MAX_QUEUE = 20;
const MAX_FIELD = 200;
const MAX_SENTENCE = 1000;
const MAX_ANSWERS = 10;
const QUEUE_KEY = 'feedback.queue.v1';
const MODE_IDS: readonly ModeId[] = ['mc', 'input'];

export type FeedbackKind = 'exercise' | 'general';

/** The question a piece of feedback refers to. */
export interface ExerciseRef {
  sectionId: string;
  phraseId: string;
  phrase: string;
  sentenceIndex: number;
  mode: ModeId;
  /** The full sentence with all gaps filled in. */
  sentence: string;
  /** Expected answers for the blanked gaps, in order. */
  expected: string[];
  /** The user's answers, or null if feedback was given before answering. */
  given: string[] | null;
  correct: boolean | null;
}

export interface FeedbackPayload {
  v: 1;
  /** 'exercise': about one question; 'general': ideas, new questions/modes, anything else. */
  kind: FeedbackKind;
  text: string;
  appVersion: string;
  createdAt: string;
  /** Set exactly when kind is 'exercise'. */
  exercise: ExerciseRef | null;
}

/** The question the user is looking at, as known by the quiz screen. */
export interface FeedbackContext {
  sectionId: string;
  exercise: Exercise;
  given: string[] | null;
  correct: boolean | null;
}

export interface FeedbackInput {
  /** null for general feedback. */
  context: FeedbackContext | null;
  text: string;
  appVersion: string;
  now: Date;
}

function exerciseRef(c: FeedbackContext): ExerciseRef {
  const ex = c.exercise;
  return {
    sectionId: c.sectionId,
    phraseId: ex.phrase.id,
    phrase: ex.phrase.phrase,
    sentenceIndex: ex.sentenceIndex,
    mode: ex.mode,
    sentence: solutionText(ex.tokens),
    expected: ex.blanks.map((b) => ex.gaps[b].answer),
    given: c.given,
    correct: c.correct,
  };
}

export function buildFeedback(i: FeedbackInput): FeedbackPayload {
  return {
    v: 1,
    kind: i.context ? 'exercise' : 'general',
    text: i.text.trim(),
    appVersion: i.appVersion,
    createdAt: i.now.toISOString(),
    exercise: i.context ? exerciseRef(i.context) : null,
  };
}

export type Validation = { ok: true; value: FeedbackPayload } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isStrList = (v: unknown): v is string[] => Array.isArray(v) && v.length <= MAX_ANSWERS && v.every((s) => isStr(s, MAX_FIELD));

function validateExerciseRef(o: Record<string, unknown>): ExerciseRef | string {
  for (const k of ['sectionId', 'phraseId', 'phrase'] as const) if (!isStr(o[k], MAX_FIELD)) return `bad ${k}`;
  if (!isStr(o.sentence, MAX_SENTENCE)) return 'bad sentence';
  if (!Number.isInteger(o.sentenceIndex) || (o.sentenceIndex as number) < 0) return 'bad sentenceIndex';
  if (!MODE_IDS.includes(o.mode as ModeId)) return 'bad mode';
  if (!isStrList(o.expected)) return 'bad expected';
  if (o.given !== null && !isStrList(o.given)) return 'bad given';
  if (o.correct !== null && typeof o.correct !== 'boolean') return 'bad correct';
  return {
    sectionId: o.sectionId as string,
    phraseId: o.phraseId as string,
    phrase: o.phrase as string,
    sentenceIndex: o.sentenceIndex as number,
    mode: o.mode as ModeId,
    sentence: o.sentence,
    expected: o.expected,
    given: o.given as string[] | null,
    correct: o.correct as boolean | null,
  };
}

/** Checks an untrusted value and returns a clean copy with only known fields. */
export function validateFeedback(x: unknown): Validation {
  const fail = (error: string): Validation => ({ ok: false, error });
  if (!isObj(x)) return fail('not an object');
  if (x.v !== 1) return fail('unsupported version');
  if (x.kind !== 'exercise' && x.kind !== 'general') return fail('bad kind');
  if (typeof x.text !== 'string' || !x.text.trim()) return fail('text is empty');
  if (x.text.length > FEEDBACK_MAX_TEXT) return fail('text is too long');
  if (!isStr(x.appVersion, MAX_FIELD)) return fail('bad appVersion');
  if (!isStr(x.createdAt, 40) || Number.isNaN(Date.parse(x.createdAt))) return fail('bad createdAt');
  let exercise: ExerciseRef | null = null;
  if (x.kind === 'exercise') {
    if (!isObj(x.exercise)) return fail('missing exercise');
    const r = validateExerciseRef(x.exercise);
    if (typeof r === 'string') return fail(r);
    exercise = r;
  } else if (x.exercise !== null) {
    return fail('unexpected exercise');
  }
  return { ok: true, value: { v: 1, kind: x.kind, text: x.text, appVersion: x.appVersion, createdAt: x.createdAt, exercise } };
}

// ---------------------------------------------------------------- GitHub issue

/** Breaks @mentions so user text cannot ping GitHub users. */
const noMention = (s: string) => s.replace(/@/g, '@\u200b');
/** Makes text safe for a single markdown table cell. */
const cell = (s: string) => noMention(s).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');

export function issueTitle(p: FeedbackPayload): string {
  const prefix = `Feedback: ${p.exercise ? p.exercise.phrase : 'Allgemein'} – `;
  const text = p.text.replace(/\s+/g, ' ').trim();
  const room = 100 - prefix.length;
  return prefix + (text.length > room ? text.slice(0, room - 1).trimEnd() + '…' : text);
}

export function issueBody(p: FeedbackPayload): string {
  const quote = noMention(p.text)
    .split('\n')
    .map((l) => `> ${l}`)
    .join('\n');
  const e = p.exercise;
  const rows: [string, string][] = e
    ? [
        ['Section', `\`${cell(e.sectionId)}\``],
        ['Phrase', `${cell(e.phrase)} (\`${cell(e.phraseId)}\`)`],
        ['Sentence', `\`sentences[${e.sentenceIndex}]\`: ${cell(e.sentence)}`],
        ['Mode', e.mode],
        ['Expected', cell(e.expected.join(', '))],
        ['Given', e.given === null ? '_noch nicht beantwortet_' : `${cell(e.given.join(', '))} (${e.correct ? 'richtig' : 'falsch'})`],
      ]
    : [['Type', 'Allgemein (Idee, Vorschlag, neue Fragen/Modi)']];
  rows.push(['App version', `\`${cell(p.appVersion)}\``], ['Created', p.createdAt]);
  return [quote, '', '| | |', '|---|---|', ...rows.map(([k, v]) => `| ${k} | ${v} |`)].join('\n');
}

// ---------------------------------------------------------------- sending

export type SendOutcome = 'sent' | 'retry' | 'rejected';

/** 401 = captcha failed (retry with a fresh token); other 4xx are permanent. */
export function classifyStatus(status: number | 'network'): SendOutcome {
  if (status === 'network') return 'retry';
  if (status >= 200 && status < 300) return 'sent';
  if (status === 401 || status === 408 || status === 429 || status >= 500) return 'retry';
  return 'rejected';
}

export async function sendFeedback(url: string, payload: FeedbackPayload, turnstileToken: string, fetchFn: typeof fetch = fetch): Promise<SendOutcome> {
  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload, turnstileToken }),
    });
    return classifyStatus(res.status);
  } catch {
    return classifyStatus('network');
  }
}

// ---------------------------------------------------------------- offline queue

export function loadQueue(store: KeyValueStore): FeedbackPayload[] {
  try {
    const raw: unknown = JSON.parse(store.getItem(QUEUE_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((x) => {
      const r = validateFeedback(x);
      return r.ok ? [r.value] : [];
    });
  } catch {
    return [];
  }
}

function saveQueue(store: KeyValueStore, q: FeedbackPayload[]): void {
  if (q.length) store.setItem(QUEUE_KEY, JSON.stringify(q.slice(-MAX_QUEUE)));
  else store.removeItem(QUEUE_KEY);
}

export function enqueue(store: KeyValueStore, p: FeedbackPayload): void {
  saveQueue(store, [...loadQueue(store), p]);
}

function removeOne(store: KeyValueStore, p: FeedbackPayload): void {
  const key = JSON.stringify(p);
  const q = loadQueue(store);
  const i = q.findIndex((x) => JSON.stringify(x) === key);
  if (i !== -1) q.splice(i, 1);
  saveQueue(store, q);
}

/**
 * Sends the entries queued when the flush starts, oldest first. Sent and
 * rejected entries are removed; the first retry stops the flush (likely offline).
 */
export async function flushQueue(store: KeyValueStore, send: (p: FeedbackPayload) => Promise<SendOutcome>) {
  const snapshot = loadQueue(store);
  let sent = 0;
  let rejected = 0;
  for (const p of snapshot) {
    const outcome = await send(p);
    if (outcome === 'retry') break;
    if (outcome === 'sent') sent++;
    else rejected++;
    removeOne(store, p);
  }
  return { sent, rejected, pending: loadQueue(store).length };
}
