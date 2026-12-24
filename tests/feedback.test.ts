import { describe, expect, it, vi } from 'vitest';
import {
  buildFeedback,
  classifyStatus,
  enqueue,
  FEEDBACK_MAX_TEXT,
  flushQueue,
  issueBody,
  issueTitle,
  loadQueue,
  MAX_QUEUE,
  sendFeedback,
  validateFeedback,
  type FeedbackPayload,
} from '../src/core/feedback';
import { parseSentence } from '../src/core/parse';
import type { Exercise, PhraseData } from '../src/core/types';

class MemoryStore {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}

const phrase: PhraseData = {
  id: 'zum-ausdruck-bringen',
  phrase: 'zum Ausdruck bringen',
  meaning: 'äußern',
  bookExample: '',
  sentences: ['x', 'Er [[brachte|verb|stellte,machte,nahm]] seine Sorge [[zum|prep|zur,im]] [[Ausdruck|noun|Eindruck,Abschluss]].'],
};

function exercise(): Exercise {
  const { tokens, gaps } = parseSentence(phrase.sentences[1]);
  return { mode: 'input', phrase, sentenceIndex: 1, tokens, gaps, blanks: [0, 2] };
}

const NOW = new Date('2026-12-24T10:00:00Z');

type ExerciseRef = NonNullable<FeedbackPayload['exercise']>;

function payload(over: Partial<FeedbackPayload> = {}, ex: Partial<ExerciseRef> = {}): FeedbackPayload {
  const p = buildFeedback({ context: { sectionId: 'nvv', exercise: exercise(), given: ['stellte', 'Ausdruck'], correct: false }, text: 'Hier passt auch „stellte“.', appVersion: 'abc1234', now: NOW });
  return { ...p, ...over, exercise: { ...p.exercise!, ...ex } };
}

function general(text = 'Bitte einen Modus mit Hörübungen!'): FeedbackPayload {
  return buildFeedback({ context: null, text, appVersion: 'abc1234', now: NOW });
}

describe('buildFeedback', () => {
  it('captures the exercise context, the answers and the trimmed text', () => {
    const p = buildFeedback({ context: { sectionId: 'nvv', exercise: exercise(), given: ['stellte', 'Ausdruck'], correct: false }, text: '  Hier passt auch „stellte“.\n ', appVersion: 'abc1234', now: NOW });
    expect(p).toEqual({
      v: 1,
      kind: 'exercise',
      text: 'Hier passt auch „stellte“.',
      appVersion: 'abc1234',
      createdAt: '2026-12-24T10:00:00.000Z',
      exercise: {
        sectionId: 'nvv',
        phraseId: 'zum-ausdruck-bringen',
        phrase: 'zum Ausdruck bringen',
        sentenceIndex: 1,
        mode: 'input',
        sentence: 'Er brachte seine Sorge zum Ausdruck.',
        expected: ['brachte', 'Ausdruck'],
        given: ['stellte', 'Ausdruck'],
        correct: false,
      },
    });
  });

  it('allows feedback before the question was answered', () => {
    const p = buildFeedback({ context: { sectionId: 'nvv', exercise: exercise(), given: null, correct: null }, text: 'Satz ist unklar', appVersion: 'dev', now: NOW });
    expect(p.exercise!.given).toBeNull();
    expect(p.exercise!.correct).toBeNull();
    expect(validateFeedback(p)).toEqual({ ok: true, value: p });
  });

  it('builds general feedback without an exercise', () => {
    const p = general('  Mehr Übungen zu Präpositionen, bitte  ');
    expect(p).toEqual({ v: 1, kind: 'general', text: 'Mehr Übungen zu Präpositionen, bitte', appVersion: 'abc1234', createdAt: '2026-12-24T10:00:00.000Z', exercise: null });
    expect(validateFeedback(p)).toEqual({ ok: true, value: p });
  });
});

describe('validateFeedback', () => {
  it('accepts a built payload', () => {
    expect(validateFeedback(payload()).ok).toBe(true);
  });

  it('requires the exercise to match the kind', () => {
    expect(validateFeedback({ ...general(), kind: 'exercise' }).ok).toBe(false);
    expect(validateFeedback({ ...payload(), kind: 'general' }).ok).toBe(false);
    expect(validateFeedback({ ...general(), kind: 'other' }).ok).toBe(false);
  });

  it.each([
    ['not an object', 'hello'],
    ['empty text', { ...payload(), text: '   ' }],
    ['too long text', { ...payload(), text: 'a'.repeat(FEEDBACK_MAX_TEXT + 1) }],
    ['wrong version', { ...payload(), v: 2 }],
    ['unknown mode', payload({}, { mode: 'game' as never })],
    ['negative sentence index', payload({}, { sentenceIndex: -1 })],
    ['non-string expected', payload({}, { expected: [1] as never })],
    ['too many answers', payload({}, { given: Array(11).fill('a') })],
    ['long field', payload({}, { phraseId: 'x'.repeat(201) })],
    ['bad correct', payload({}, { correct: 'yes' as never })],
    ['long app version', { ...general(), appVersion: 'x'.repeat(201) }],
    ['bad date', { ...payload(), createdAt: 'yesterday' }],
  ])('rejects %s', (_, value) => {
    const r = validateFeedback(value);
    expect(r.ok).toBe(false);
  });

  it('drops unknown fields', () => {
    const r = validateFeedback({ ...payload(), extra: 'x', exercise: { ...payload().exercise, extra: 'y' } });
    expect(r.ok).toBe(true);
    expect(r.ok && ('extra' in r.value || 'extra' in r.value.exercise!)).toBe(false);
  });
});

describe('issue formatting', () => {
  it('titles the issue with the phrase and the start of the text', () => {
    expect(issueTitle(payload())).toBe('Feedback: zum Ausdruck bringen – Hier passt auch „stellte“.');
    expect(issueTitle(general())).toBe('Feedback: Allgemein – Bitte einen Modus mit Hörübungen!');
    const long = issueTitle(payload({ text: 'Wort '.repeat(40) }));
    expect(long.length).toBeLessThanOrEqual(100);
    expect(long.endsWith('…')).toBe(true);
    expect(issueTitle(payload({ text: 'Zeile eins\nZeile zwei' }))).toBe('Feedback: zum Ausdruck bringen – Zeile eins Zeile zwei');
  });

  it('quotes the text and lists the context', () => {
    const body = issueBody(payload({ text: 'Zeile eins\nZeile zwei' }));
    expect(body).toContain('> Zeile eins\n> Zeile zwei');
    expect(body).toContain('`nvv`');
    expect(body).toContain('`zum-ausdruck-bringen`');
    expect(body).toContain('sentences[1]');
    expect(body).toContain('Er brachte seine Sorge zum Ausdruck.');
    expect(body).toContain('brachte, Ausdruck');
    expect(body).toContain('stellte, Ausdruck (falsch)');
    expect(body).toContain('abc1234');
  });

  it('says when the question was not answered yet', () => {
    expect(issueBody(payload({}, { given: null, correct: null }))).toContain('noch nicht beantwortet');
  });

  it('marks general feedback and lists only app details', () => {
    const body = issueBody(general());
    expect(body).toContain('> Bitte einen Modus mit Hörübungen!');
    expect(body).toContain('Allgemein');
    expect(body).toContain('abc1234');
    expect(body).not.toContain('Sentence');
  });

  it('neutralises @mentions and table breakers in user-controlled text', () => {
    const body = issueBody(payload({ text: 'cc @someone' }, { given: ['a|b @x', 'c'] }));
    expect(body).not.toMatch(/@someone|@x/);
    expect(body).toContain('a\\|b');
  });
});

describe('classifyStatus', () => {
  it('maps responses to queue outcomes', () => {
    expect(classifyStatus(201)).toBe('sent');
    expect(classifyStatus(200)).toBe('sent');
    expect(classifyStatus('network')).toBe('retry');
    expect(classifyStatus(429)).toBe('retry');
    expect(classifyStatus(401)).toBe('retry'); // captcha failed: try again with a fresh token
    expect(classifyStatus(502)).toBe('retry');
    expect(classifyStatus(400)).toBe('rejected');
    expect(classifyStatus(403)).toBe('rejected');
  });
});

describe('sendFeedback', () => {
  it('posts payload and captcha token as JSON', async () => {
    const fetchFn = vi.fn(async () => new Response('{}', { status: 201 }));
    const p = payload();
    expect(await sendFeedback('https://fb.example/', p, 'tok', fetchFn)).toBe('sent');
    expect(fetchFn).toHaveBeenCalledOnce();
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://fb.example/');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ payload: p, turnstileToken: 'tok' });
  });

  it('reports network errors as retry', async () => {
    const fetchFn = vi.fn(async () => { throw new TypeError('offline'); });
    expect(await sendFeedback('https://fb.example/', payload(), 'tok', fetchFn)).toBe('retry');
  });
});

describe('feedback queue', () => {
  it('starts empty and survives garbage in storage', () => {
    const s = new MemoryStore();
    expect(loadQueue(s)).toEqual([]);
    s.setItem('feedback.queue.v1', '{not json');
    expect(loadQueue(s)).toEqual([]);
    s.setItem('feedback.queue.v1', JSON.stringify([payload(), { junk: true }]));
    expect(loadQueue(s)).toEqual([payload()]);
  });

  it('keeps at most MAX_QUEUE entries, dropping the oldest', () => {
    const s = new MemoryStore();
    for (let i = 0; i < MAX_QUEUE + 3; i++) enqueue(s, payload({ text: `t${i}` }));
    const q = loadQueue(s);
    expect(q).toHaveLength(MAX_QUEUE);
    expect(q[0].text).toBe('t3');
  });

  it('sends in order, removes sent and rejected, and stops at the first retry', async () => {
    const s = new MemoryStore();
    for (const t of ['a', 'b', 'c', 'd']) enqueue(s, payload({ text: t }));
    const outcomes: Record<string, 'sent' | 'retry' | 'rejected'> = { a: 'sent', b: 'rejected', c: 'retry', d: 'sent' };
    const send = vi.fn(async (p: FeedbackPayload) => outcomes[p.text]);
    expect(await flushQueue(s, send)).toEqual({ sent: 1, rejected: 1, pending: 2 });
    expect(send).toHaveBeenCalledTimes(3);
    expect(loadQueue(s).map((p) => p.text)).toEqual(['c', 'd']);
  });

  it('keeps entries added while a flush is running', async () => {
    const s = new MemoryStore();
    enqueue(s, payload({ text: 'a' }));
    const send = vi.fn(async () => {
      enqueue(s, payload({ text: 'late' }));
      return 'sent' as const;
    });
    await flushQueue(s, send);
    expect(loadQueue(s).map((p) => p.text)).toEqual(['late']);
  });
});
