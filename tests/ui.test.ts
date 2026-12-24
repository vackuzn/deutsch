// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Node ≥ 22 defines its own global localStorage (undefined without --localstorage-file),
// which shadows happy-dom's. Provide an in-memory Storage for these tests.
class MemoryStorage {
  private data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, String(v)); }
  removeItem(k: string) { this.data.delete(k); }
  clear() { this.data.clear(); }
}
Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true });

async function boot() {
  vi.resetModules();
  document.body.innerHTML = '<div id="app"></div>';
  const { route, SESSION_LENGTH } = await import('../src/router');
  const root = document.getElementById('app')!;
  const go = (hash: string) => {
    location.hash = hash;
    route(root);
  };
  return { root, go, SESSION_LENGTH };
}

const text = (el: Element | null) => el?.textContent ?? '';

describe('UI smoke test', () => {
  beforeEach(() => window.localStorage.clear());

  it('home lists the Nomen-Verb-Verbindungen section', async () => {
    const { root, go } = await boot();
    go('#/');
    expect(text(root)).toContain('Nomen-Verb-Verbindungen');
    expect(root.querySelector('a[href="#/section/nvv"]')).not.toBeNull();
  });

  it('section page offers both modes and the overview', async () => {
    const { root, go } = await boot();
    go('#/section/nvv');
    expect(root.querySelector('a[href="#/quiz/nvv/mc"]')).not.toBeNull();
    expect(root.querySelector('a[href="#/quiz/nvv/input"]')).not.toBeNull();
    expect(root.querySelector('a[href="#/list/nvv"]')).not.toBeNull();
  });

  it('overview lists all 75 phrases and filters by search', async () => {
    const { root, go } = await boot();
    go('#/list/nvv');
    const items = root.querySelectorAll<HTMLLIElement>('li.phrase');
    expect(items).toHaveLength(75);
    const search = root.querySelector<HTMLInputElement>('input.search')!;
    search.value = 'Rücksicht';
    search.dispatchEvent(new Event('input'));
    expect([...items].filter((li) => !li.hidden)).toHaveLength(1);
  });

  it('plays a full multiple-choice round, shows a summary and stores progress', async () => {
    const { root, go, SESSION_LENGTH } = await boot();
    go('#/quiz/nvv/mc');
    for (let i = 0; i < SESSION_LENGTH; i++) {
      expect(text(root.querySelector('.topbar h1'))).toBe(`${i + 1} / ${SESSION_LENGTH}`);
      const options = root.querySelectorAll<HTMLButtonElement>('button.option');
      expect(options.length).toBeGreaterThanOrEqual(3);
      expect(root.querySelectorAll('.sentence .blank')).toHaveLength(1);
      options[0].click();
      expect(root.querySelector('.feedback')).not.toBeNull();
      expect(root.querySelectorAll('button.option.correct')).toHaveLength(1);
      root.querySelector<HTMLButtonElement>('.feedback button')!.click();
    }
    expect(text(root.querySelector('.score'))).toMatch(new RegExp(`/ ${SESSION_LENGTH}`));
    const stored = JSON.parse(window.localStorage.getItem('progress.v1')!);
    const answers = Object.values(stored as Record<string, { correct: number; wrong: number }>).reduce((n, s) => n + s.correct + s.wrong, 0);
    expect(answers).toBe(SESSION_LENGTH);
  });

  describe('input mode', () => {
    async function bootInput(blanks: number[]) {
      const { root } = await boot();
      const { runQuiz } = await import('../src/ui/quiz');
      const { QuizSession } = await import('../src/core/session');
      const { parseSentence } = await import('../src/core/parse');
      const src = 'Er [[brachte|verb]] es [[zum|prep]] [[Ausdruck|noun]].';
      const phrase = { id: 'p1', phrase: 'zum Ausdruck bringen', meaning: 'äußern', bookExample: '', sentences: [src] };
      const session = new QuizSession([{ mode: 'input', phrase, sentenceIndex: 0, ...parseSentence(src), blanks }]);
      runQuiz(root, { id: 'nvv', title: '', description: '', phrases: [phrase] }, session, () => {});
      const inputs = [...root.querySelectorAll<HTMLInputElement>('input.gap-input')];
      const answer = (...values: string[]) => {
        inputs.forEach((inp, i) => { if (!inp.disabled) inp.value = values[i]; });
        root.querySelector<HTMLButtonElement>('.controls button.primary')!.click();
      };
      const button = (label: RegExp) => [...root.querySelectorAll('button')].find((b) => label.test(text(b)));
      const stored = () => JSON.parse(window.localStorage.getItem('progress.v1') ?? '{}').p1;
      return { root, session, inputs, answer, button, stored };
    }

    it('keeps the question open after a mistake, fixes correct gaps and lists previous guesses', async () => {
      const { root, inputs, answer, button, stored } = await bootInput([0, 2]);
      expect(root.querySelectorAll('.umlauts button')).toHaveLength(7);
      answer('brachte', 'Eindruck');
      expect(root.querySelector('.feedback')).toBeNull();
      expect(inputs[0].disabled).toBe(true);
      expect(inputs[0].classList.contains('correct')).toBe(true);
      expect(inputs[1].disabled).toBe(false);
      expect(inputs[1].value).toBe('');
      expect(text(root.querySelector('.guesses'))).toContain('Eindruck');
      expect(button(/Lösung/)).toBeUndefined();
      expect(stored()).toBeUndefined();
      answer('', 'Ausdruck');
      expect(root.querySelector('.feedback.ok')).not.toBeNull();
      expect(stored()).toMatchObject({ correct: 1, wrong: 0 });
    });

    it('shows the answer after three wrong attempts, only once confirmed', async () => {
      const { root, session, inputs, answer, button, stored } = await bootInput([2]);
      for (const g of ['x', 'y', 'z']) answer(g);
      expect(button(/Lücke öffnen/)).toBeUndefined();
      button(/Lösung zeigen/)!.click();
      expect(root.querySelector('.feedback')).toBeNull();
      expect(root.textContent).not.toContain('Ausdruck');
      button(/Abbrechen/)!.click();
      expect(button(/Ja/)).toBeUndefined();
      button(/Lösung zeigen/)!.click();
      button(/Ja/)!.click();
      expect(root.querySelector('.feedback.bad')).not.toBeNull();
      expect(inputs[0].value).toBe('Ausdruck');
      expect(inputs[0].classList.contains('revealed')).toBe(true);
      expect(stored()).toMatchObject({ correct: 0, wrong: 1 });
      expect(session.summary().correct).toBe(0);
    });

    it('can open a single gap; the question then counts as failed once', async () => {
      const { root, session, inputs, answer, button, stored } = await bootInput([0, 2]);
      for (const g of ['x', 'y', 'z']) answer(g, g);
      button(/Lücke öffnen.*Verb/)!.click();
      button(/Ja/)!.click();
      expect(inputs[0].value).toBe('brachte');
      expect(inputs[0].disabled).toBe(true);
      expect(root.querySelector('.feedback')).toBeNull();
      expect(stored()).toMatchObject({ correct: 0, wrong: 1 });
      expect(button(/Lücke öffnen/)).toBeUndefined();
      answer('', 'Ausdruck');
      expect(root.querySelector('.feedback.bad')).not.toBeNull();
      expect(stored()).toMatchObject({ correct: 0, wrong: 1 });
      expect(session.summary().correct).toBe(0);
    });
  });

  it('hides the feedback button when feedback is not configured', async () => {
    const { root, go } = await boot();
    go('#/quiz/nvv/mc');
    expect(root.querySelector('button.report-toggle')).toBeNull();
  });

  it('sends feedback on a question without answering it', async () => {
    const { root, go } = await boot();
    const { configureFeedback } = await import('../src/ui/feedback');
    const fetchFn = vi.fn(async () => new Response('{}', { status: 201 }));
    configureFeedback({ url: 'https://fb.example/', appVersion: 'test', getToken: async () => 'tok', fetchFn });
    go('#/quiz/nvv/mc');

    root.querySelector<HTMLButtonElement>('button.report-toggle')!.click();
    const form = root.querySelector<HTMLFormElement>('form.report')!;
    expect(text(form)).toMatch(/öffentlich/i);
    const textarea = form.querySelector('textarea')!;
    const send = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
    expect(send.disabled).toBe(true);

    // typing a digit into the textarea must not pick an answer option
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    expect(root.querySelector('.feedback')).toBeNull();

    textarea.value = 'Der Satz klingt komisch.';
    textarea.dispatchEvent(new Event('input'));
    expect(send.disabled).toBe(false);
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(text(root.querySelector('.report-status'))).toMatch(/Danke/));

    const body = JSON.parse((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.turnstileToken).toBe('tok');
    expect(body.payload).toMatchObject({ kind: 'exercise', text: 'Der Satz klingt komisch.', appVersion: 'test', exercise: { sectionId: 'nvv', mode: 'mc', given: null, correct: null } });
    expect(window.localStorage.getItem('feedback.queue.v1')).toBeNull();
  });

  it('includes the answer and keeps feedback queued while offline', async () => {
    const { root, go } = await boot();
    const { configureFeedback } = await import('../src/ui/feedback');
    const fetchFn = vi.fn(async () => { throw new TypeError('offline'); });
    configureFeedback({ url: 'https://fb.example/', appVersion: 'test', getToken: async () => 'tok', fetchFn });
    go('#/quiz/nvv/input');

    const inputs = root.querySelectorAll<HTMLInputElement>('input.gap-input');
    for (const inp of inputs) inp.value = 'falsch';
    root.querySelector<HTMLButtonElement>('.controls button.primary')!.click();

    root.querySelector<HTMLButtonElement>('button.report-toggle')!.click();
    const form = root.querySelector<HTMLFormElement>('form.report')!;
    form.querySelector('textarea')!.value = 'Meine Antwort war auch richtig';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(text(root.querySelector('.report-status'))).toMatch(/später/));

    const queued = JSON.parse(window.localStorage.getItem('feedback.queue.v1')!);
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ kind: 'exercise', exercise: { mode: 'input', correct: false, given: [...inputs].map(() => 'falsch') } });
  });

  it('home screen offers general feedback and suggestions in any language', async () => {
    const { root, go } = await boot();
    const { configureFeedback } = await import('../src/ui/feedback');
    const fetchFn = vi.fn(async () => new Response('{}', { status: 201 }));
    configureFeedback({ url: 'https://fb.example/', appVersion: 'test', getToken: async () => 'tok', fetchFn });
    go('#/');

    const toggle = root.querySelector<HTMLButtonElement>('button.report-toggle')!;
    expect(text(toggle)).toMatch(/Vorschl/);
    toggle.click();
    const form = root.querySelector<HTMLFormElement>('form.report')!;
    expect(form.querySelector('textarea')!.placeholder).toMatch(/modus/i);
    expect(text(form)).toMatch(/jeder Sprache/);
    form.querySelector('textarea')!.value = 'Please add a listening mode';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(text(root.querySelector('.report-status'))).toMatch(/Danke/));

    const body = JSON.parse((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.payload).toMatchObject({ kind: 'general', exercise: null, text: 'Please add a listening mode' });
  });

  it('question feedback also says any language is fine', async () => {
    const { root, go } = await boot();
    const { configureFeedback } = await import('../src/ui/feedback');
    configureFeedback({ url: 'https://fb.example/', appVersion: 'test', getToken: async () => 'tok' });
    go('#/quiz/nvv/mc');
    root.querySelector<HTMLButtonElement>('button.report-toggle')!.click();
    expect(text(root.querySelector('form.report'))).toMatch(/jeder Sprache/);
  });

  it('umlaut buttons insert into the input', async () => {
    const { root, go } = await boot();
    go('#/quiz/nvv/input');
    const inp = root.querySelector<HTMLInputElement>('input.gap-input')!;
    inp.focus();
    inp.value = 'R';
    inp.setSelectionRange(1, 1);
    root.querySelector<HTMLButtonElement>('.umlauts button')!.click();
    expect(inp.value).toBe('Rä');
  });
});
