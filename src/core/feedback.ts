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

export interface FeedbackPayload {
  v: 1;
  text: string;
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
  appVersion: string;
  createdAt: string;
}

export interface FeedbackInput {
  sectionId: string;
  exercise: Exercise;
  given: string[] | null;
  correct: boolean | null;
  text: string;
  appVersion: string;
  now: Date;
}

export function buildFeedback(i: FeedbackInput): FeedbackPayload {
  const ex = i.exercise;
  return {
    v: 1,
    text: i.text.trim(),
    sectionId: i.sectionId,
    phraseId: ex.phrase.id,
    phrase: ex.phrase.phrase,
    sentenceIndex: ex.sentenceIndex,
    mode: ex.mode,
    sentence: solutionText(ex.tokens),
    expected: ex.blanks.map((b) => ex.gaps[b].answer),
    given: i.given,
    correct: i.correct,
    appVersion: i.appVersion,
    createdAt: i.now.toISOString(),
  };
}

export type Validation = { ok: true; value: FeedbackPayload } | { ok: false; error: string };

const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isStrList = (v: unknown): v is string[] => Array.isArray(v) && v.length <= MAX_ANSWERS && v.every((s) => isStr(s, MAX_FIELD));

/** Checks an untrusted value and returns a clean copy with only known fields. */
export function validateFeedback(x: unknown): Validation {
  const fail = (error: string): Validation => ({ ok: false, error });
  if (!x || typeof x !== 'object' || Array.isArray(x)) return fail('not an object');
  const o = x as Record<string, unknown>;
  if (o.v !== 1) return fail('unsupported version');
  if (typeof o.text !== 'string' || !o.text.trim()) return fail('text is empty');
  if (o.text.length > FEEDBACK_MAX_TEXT) return fail('text is too long');
  for (const k of ['sectionId', 'phraseId', 'phrase', 'appVersion'] as const) if (!isStr(o[k], MAX_FIELD)) return fail(`bad ${k}`);
  if (!isStr(o.sentence, MAX_SENTENCE)) return fail('bad sentence');
  if (!Number.isInteger(o.sentenceIndex) || (o.sentenceIndex as number) < 0) return fail('bad sentenceIndex');
  if (!MODE_IDS.includes(o.mode as ModeId)) return fail('bad mode');
  if (!isStrList(o.expected)) return fail('bad expected');
  if (o.given !== null && !isStrList(o.given)) return fail('bad given');
  if (o.correct !== null && typeof o.correct !== 'boolean') return fail('bad correct');
  if (!isStr(o.createdAt, 40) || Number.isNaN(Date.parse(o.createdAt))) return fail('bad createdAt');
  return {
    ok: true,
    value: {
      v: 1,
      text: o.text,
      sectionId: o.sectionId as string,
      phraseId: o.phraseId as string,
      phrase: o.phrase as string,
      sentenceIndex: o.sentenceIndex as number,
      mode: o.mode as ModeId,
      sentence: o.sentence,
      expected: o.expected,
      given: o.given as string[] | null,
      correct: o.correct as boolean | null,
      appVersion: o.appVersion as string,
      createdAt: o.createdAt,
    },
  };
}

// ---------------------------------------------------------------- GitHub issue

/** Breaks @mentions so user text cannot ping GitHub users. */
const noMention = (s: string) => s.replace(/@/g, '@\u200b');
/** Makes text safe for a single markdown table cell. */
const cell = (s: string) => noMention(s).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');

export function issueTitle(p: FeedbackPayload): string {
  const prefix = `Feedback: ${p.phrase} – `;
  const text = p.text.replace(/\s+/g, ' ').trim();
  const room = 100 - prefix.length;
  return prefix + (text.length > room ? text.slice(0, room - 1).trimEnd() + '…' : text);
}

export function issueBody(p: FeedbackPayload): string {
  const quote = noMention(p.text)
    .split('\n')
    .map((l) => `> ${l}`)
    .join('\n');
  const given = p.given === null ? '_noch nicht beantwortet_' : `${cell(p.given.join(', '))} (${p.correct ? 'richtig' : 'falsch'})`;
  const rows: [string, string][] = [
    ['Section', `\`${cell(p.sectionId)}\``],
    ['Phrase', `${cell(p.phrase)} (\`${cell(p.phraseId)}\`)`],
    ['Sentence', `\`sentences[${p.sentenceIndex}]\`: ${cell(p.sentence)}`],
    ['Mode', p.mode],
    ['Expected', cell(p.expected.join(', '))],
    ['Given', given],
    ['App version', `\`${cell(p.appVersion)}\``],
    ['Created', p.createdAt],
  ];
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
