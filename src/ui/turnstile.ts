/** Cloudflare Turnstile: loaded on first use, one widget, one fresh token per call. */
interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  execute(id: string): void;
  reset(id: string): void;
}
declare global {
  interface Window { turnstile?: TurnstileApi }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TIMEOUT_MS = 60_000;

let scriptLoad: Promise<TurnstileApi> | null = null;
function loadApi(): Promise<TurnstileApi> {
  scriptLoad ??= new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile missing')));
    s.onerror = () => reject(new Error('turnstile failed to load'));
    document.head.append(s);
  }).catch((e) => {
    scriptLoad = null; // allow a retry later (e.g. when back online)
    throw e;
  });
  return scriptLoad;
}

export function turnstileTokenProvider(siteKey: string): () => Promise<string> {
  let widget: string | null = null;
  let waiting: { resolve: (t: string) => void; reject: (e: Error) => void } | null = null;
  const settle = (fn: (w: NonNullable<typeof waiting>) => void) => {
    const w = waiting;
    waiting = null;
    if (w) fn(w);
  };

  return async () => {
    const api = await loadApi();
    return new Promise<string>((resolve, reject) => {
      settle((w) => w.reject(new Error('superseded')));
      const entry = { resolve, reject };
      waiting = entry;
      setTimeout(() => {
        if (waiting === entry) settle((w) => w.reject(new Error('turnstile timeout')));
      }, TIMEOUT_MS);
      if (widget === null) {
        const el = document.createElement('div');
        el.className = 'turnstile-slot';
        document.body.append(el);
        widget = api.render(el, {
          sitekey: siteKey,
          execution: 'execute',
          appearance: 'interaction-only',
          callback: (t: string) => settle((w) => w.resolve(t)),
          'error-callback': (code?: string) => settle((w) => w.reject(new Error(`turnstile error ${code ?? ''}`.trim()))),
          'expired-callback': () => settle((w) => w.reject(new Error('turnstile expired'))),
        });
      } else {
        api.reset(widget);
      }
      api.execute(widget);
    });
  };
}
