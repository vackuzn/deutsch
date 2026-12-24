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

  it('input mode marks wrong answers and shows the corrections', async () => {
    const { root, go } = await boot();
    go('#/quiz/nvv/input');
    const inputs = root.querySelectorAll<HTMLInputElement>('input.gap-input');
    expect(inputs.length).toBeGreaterThanOrEqual(1);
    expect(root.querySelectorAll('.umlauts button')).toHaveLength(7);
    for (const inp of inputs) inp.value = 'falsch';
    root.querySelector<HTMLButtonElement>('.controls button.primary')!.click();
    expect(root.querySelector('.feedback.bad')).not.toBeNull();
    expect(root.querySelectorAll('.correction')).toHaveLength(inputs.length);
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
