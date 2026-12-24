import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from '../worker/src/index';
import { buildFeedback, type FeedbackPayload } from '../src/core/feedback';
import { parseSentence } from '../src/core/parse';
import type { PhraseData } from '../src/core/types';

const ORIGIN = 'https://vackuzn.github.io';
const URL_ = 'https://deutsch-feedback.example.workers.dev/';

const phrase: PhraseData = { id: 'p', phrase: 'zum Ausdruck bringen', meaning: '', bookExample: '', sentences: ['Er [[brachte|verb]] es [[zum|prep]] [[Ausdruck|noun]].'] };
const { tokens, gaps } = parseSentence(phrase.sentences[0]);
const payload: FeedbackPayload = buildFeedback({
  context: { sectionId: 'nvv', exercise: { mode: 'mc', phrase, sentenceIndex: 0, tokens, gaps, blanks: [0] }, given: ['stellte'], correct: false },
  text: 'cc @someone: passt auch',
  appVersion: 'abc',
  now: new Date('2026-12-24T10:00:00Z'),
});

function env(over: Partial<Env> = {}): Env {
  return {
    GITHUB_TOKEN: 'gh-secret',
    TURNSTILE_SECRET: 'ts-secret',
    GITHUB_REPO: 'vackuzn/deutsch',
    ALLOWED_ORIGINS: 'https://vackuzn.github.io, http://localhost:5173',
    FEEDBACK_LIMITER: { limit: vi.fn(async () => ({ success: true })) },
    ...over,
  };
}

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request(URL_, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

let fetchMock: ReturnType<typeof vi.fn>;
let turnstileOk = true;
let githubStatus = 201;

beforeEach(() => {
  turnstileOk = true;
  githubStatus = 201;
  fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith('https://challenges.cloudflare.com/')) return Response.json(turnstileOk ? { success: true } : { success: false, 'error-codes': ['invalid-input-secret'] });
    if (url.startsWith('https://api.github.com/')) return Response.json({ number: 7 }, { status: githubStatus });
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const call = (req: Request, e: Env = env()) => worker.fetch(req, e);
const calls = (prefix: string) => fetchMock.mock.calls.filter(([u]) => String(u).startsWith(prefix));

describe('feedback worker', () => {
  it('answers CORS preflight for allowed origins only', async () => {
    const ok = await call(new Request(URL_, { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173' } }));
    expect(ok.status).toBe(204);
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    expect(ok.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    const bad = await call(new Request(URL_, { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }));
    expect(bad.status).toBe(403);
    expect(bad.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('rejects other methods and foreign origins', async () => {
    expect((await call(new Request(URL_, { headers: { Origin: ORIGIN } }))).status).toBe(405);
    expect((await call(post({ payload, turnstileToken: 't' }, { Origin: 'https://evil.example' }))).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('creates a labelled GitHub issue for valid feedback', async () => {
    const res = await call(post({ payload, turnstileToken: 'tok' }));
    expect(res.status).toBe(201);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);

    const [[, tsInit]] = calls('https://challenges.cloudflare.com/') as [string, RequestInit][];
    const form = tsInit.body as FormData;
    expect(form.get('secret')).toBe('ts-secret');
    expect(form.get('response')).toBe('tok');
    expect(form.get('remoteip')).toBe('1.2.3.4');

    const [[ghUrl, ghInit]] = calls('https://api.github.com/') as [string, RequestInit][];
    expect(ghUrl).toBe('https://api.github.com/repos/vackuzn/deutsch/issues');
    expect(ghInit.method).toBe('POST');
    const headers = new Headers(ghInit.headers);
    expect(headers.get('Authorization')).toBe('Bearer gh-secret');
    expect(headers.get('User-Agent')).toBeTruthy();
    const issue = JSON.parse(ghInit.body as string);
    expect(issue.labels).toEqual(['feedback']);
    expect(issue.title).toContain('zum Ausdruck bringen');
    expect(issue.body).toContain('passt auch');
    expect(issue.body).not.toContain('@someone');
  });

  it('rate limits per client IP before doing any work', async () => {
    const limit = vi.fn(async () => ({ success: false }));
    const res = await call(post({ payload, turnstileToken: 'tok' }), env({ FEEDBACK_LIMITER: { limit } }));
    expect(res.status).toBe(429);
    expect(limit).toHaveBeenCalledWith({ key: '1.2.3.4' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects invalid JSON, invalid payloads and oversized bodies', async () => {
    expect((await call(post('{oops'))).status).toBe(400);
    expect((await call(post({ payload: { ...payload, text: '' }, turnstileToken: 'tok' }))).status).toBe(400);
    expect((await call(post({ payload, turnstileToken: 'tok', pad: 'x'.repeat(20_000) }))).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns 401 when the captcha is missing or fails', async () => {
    expect((await call(post({ payload }))).status).toBe(401);
    turnstileOk = false;
    expect((await call(post({ payload, turnstileToken: 'tok' }))).status).toBe(401);
    expect(calls('https://api.github.com/')).toHaveLength(0);
  });

  it('reports Turnstile error codes to help diagnose setup problems', async () => {
    turnstileOk = false;
    const res = await call(post({ payload, turnstileToken: 'tok' }));
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: 'captcha failed', codes: ['invalid-input-secret'] });
  });

  it('returns 502 when GitHub fails', async () => {
    githubStatus = 500;
    const res = await call(post({ payload, turnstileToken: 'tok' }));
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ upstream: 500 });
  });
});
