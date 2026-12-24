import { buildFeedback, enqueue, FEEDBACK_MAX_TEXT, flushQueue, loadQueue, sendFeedback, validateFeedback, type FeedbackContext } from '../core/feedback';
import { h } from './dom';

export interface FeedbackConfig {
  url: string;
  appVersion: string;
  /** Returns a fresh (single-use) Turnstile token. */
  getToken: () => Promise<string>;
  fetchFn?: typeof fetch;
}

export interface PanelOptions {
  /** Text of the button that opens the form. */
  label: string;
  placeholder: string;
  /** The current question, or null for general feedback. */
  getContext: () => FeedbackContext | null;
}

/** Feedback on the question currently shown. */
export const questionFeedback = (getContext: () => FeedbackContext): PanelOptions => ({
  label: 'Feedback zu dieser Aufgabe',
  placeholder: 'Was ist falsch oder unklar? Z. B. „Hier passt auch …“',
  getContext,
});

/** General feedback: ideas, new questions or exercise modes, anything else. */
export const generalFeedback: PanelOptions = {
  label: 'Feedback & Vorschläge',
  placeholder: 'Ideen, neue Fragen, ein neuer Übungsmodus, Fehler, Lob …',
  getContext: () => null,
};

let config: FeedbackConfig | null = null;
let flushing: Promise<{ sent: number; rejected: number; pending: number }> | null = null;

export function configureFeedback(c: FeedbackConfig | null): void {
  config = c;
}

/** Logs failed feedback requests to the console for diagnosis. */
function loggingFetch(f: typeof fetch): typeof fetch {
  return async (input, init) => {
    try {
      const res = await f(input, init);
      if (!res.ok) console.warn('Feedback: server answered', res.status, await res.clone().text().catch(() => ''));
      return res;
    } catch (e) {
      console.warn('Feedback: request failed', e);
      throw e;
    }
  };
}

/** Sends queued feedback. Safe to call often: concurrent calls share one flush. */
export function syncFeedback() {
  const c = config;
  if (!c || !loadQueue(window.localStorage).length) return Promise.resolve(null);
  flushing ??= flushQueue(window.localStorage, async (p) => {
    let token: string;
    try {
      token = await c.getToken();
    } catch (e) {
      console.warn('Feedback: captcha failed', e);
      return 'retry';
    }
    return sendFeedback(c.url, p, token, loggingFetch(c.fetchFn ?? fetch));
  }).finally(() => (flushing = null));
  return flushing;
}

/** Toggle button plus an inline form; null when feedback is not configured. */
export function feedbackPanel({ label, placeholder, getContext }: PanelOptions): HTMLElement | null {
  if (!config) return null;
  const wrap = h('div', { class: 'report-wrap' });
  const status = h('p', { class: 'report-status muted', 'aria-live': 'polite' });
  const toggle = h('button', { class: 'btn ghost small report-toggle', type: 'button' }, label);

  const textarea = h('textarea', {
    rows: 3,
    maxlength: FEEDBACK_MAX_TEXT,
    placeholder,
    'aria-label': 'Feedback',
  });
  const send = h('button', { class: 'btn primary small', type: 'submit', disabled: true }, 'Senden');
  const cancel = h('button', { class: 'btn ghost small', type: 'button' }, 'Abbrechen');
  const form = h(
    'form',
    { class: 'report' },
    textarea,
    h(
      'p',
      { class: 'muted report-note' },
      'Schreib gern in jeder Sprache (Deutsch, English, …). Wird öffentlich als GitHub-Issue gespeichert – bitte keine persönlichen Daten.',
    ),
    h('div', { class: 'report-actions' }, cancel, send),
  );

  const close = () => {
    form.remove();
    toggle.hidden = false;
  };
  textarea.addEventListener('input', () => (send.disabled = !textarea.value.trim()));
  cancel.addEventListener('click', close);
  toggle.addEventListener('click', () => {
    toggle.hidden = true;
    status.textContent = '';
    wrap.insertBefore(form, status);
    textarea.focus();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = config;
    if (!c) return;
    const v = validateFeedback(buildFeedback({ context: getContext(), text: textarea.value, appVersion: c.appVersion, now: new Date() }));
    if (!v.ok) return;
    enqueue(window.localStorage, v.value);
    send.disabled = true;
    status.textContent = 'Wird gesendet …';
    const result = await syncFeedback();
    const stillQueued = loadQueue(window.localStorage).some((p) => JSON.stringify(p) === JSON.stringify(v.value));
    textarea.value = '';
    close();
    status.textContent = stillQueued
      ? navigator.onLine
        ? 'Konnte gerade nicht gesendet werden – wird später automatisch erneut versucht.'
        : 'Offline – dein Feedback wird später automatisch gesendet.'
      : result && result.rejected
        ? 'Feedback konnte leider nicht gesendet werden.'
        : 'Danke für dein Feedback!';
  });

  wrap.append(toggle, status);
  return wrap;
}
