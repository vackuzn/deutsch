/**
 * Cloudflare Worker: receives feedback from the app and files it as a GitHub issue.
 * Secrets (wrangler secret put): GITHUB_TOKEN, TURNSTILE_SECRET.
 * Vars (wrangler.toml): GITHUB_REPO, ALLOWED_ORIGINS. Binding: FEEDBACK_LIMITER.
 */
import { issueBody, issueTitle, validateFeedback } from '../../src/core/feedback';

export interface Env {
  GITHUB_TOKEN: string;
  TURNSTILE_SECRET: string;
  /** owner/name */
  GITHUB_REPO: string;
  /** Comma-separated list of origins allowed to post. */
  ALLOWED_ORIGINS: string;
  FEEDBACK_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

const MAX_BODY = 16 * 1024;
const LABEL = 'feedback';

function cors(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

/** Returns null on success, otherwise Turnstile error codes. */
async function verifyTurnstile(secret: string, token: string, ip: string | null): Promise<string[] | null> {
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  if (ip) form.append('remoteip', ip);
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    return data.success === true ? null : (data['error-codes'] ?? ['unknown']);
  } catch {
    return ['siteverify-unreachable'];
  }
}

async function handle(req: Request, env: Env): Promise<Response> {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
  if (!allowed.includes(origin)) return new Response('Forbidden', { status: 403 });

  const headers = cors(origin);
  const reply = (status: number, body: Record<string, unknown> | null = null) =>
    body === null ? new Response(null, { status, headers }) : Response.json(body, { status, headers });

  if (req.method === 'OPTIONS') return reply(204);
  if (req.method !== 'POST') return reply(405, { error: 'method not allowed' });

  const ip = req.headers.get('CF-Connecting-IP');
  if (env.FEEDBACK_LIMITER) {
    const { success } = await env.FEEDBACK_LIMITER.limit({ key: ip ?? 'unknown' });
    if (!success) return reply(429, { error: 'too many requests' });
  }

  if (Number(req.headers.get('Content-Length') ?? 0) > MAX_BODY) return reply(413, { error: 'too large' });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return reply(413, { error: 'too large' });

  let body: { payload?: unknown; turnstileToken?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return reply(400, { error: 'invalid json' });
  }
  const v = validateFeedback(body?.payload);
  if (!v.ok) return reply(400, { error: v.error });

  const token = body.turnstileToken;
  const codes = typeof token === 'string' && token ? await verifyTurnstile(env.TURNSTILE_SECRET, token, ip) : ['missing-input-response'];
  if (codes) {
    console.warn('Turnstile verification failed', codes);
    return reply(401, { error: 'captcha failed', codes });
  }

  const gh = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/issues`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'deutsch-feedback-worker',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: issueTitle(v.value), body: issueBody(v.value), labels: [LABEL] }),
  });
  if (!gh.ok) {
    console.error('GitHub issue creation failed', gh.status, await gh.text());
    return reply(502, { error: 'upstream failed', upstream: gh.status });
  }
  return reply(201, { ok: true });
}

export default {
  fetch: (req: Request, env: Env) => handle(req, env),
};
