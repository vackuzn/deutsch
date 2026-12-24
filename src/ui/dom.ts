type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | number | boolean | EventListener | undefined>;

/** Tiny hyperscript helper: h('button', { class: 'btn', onclick: fn }, 'Text') */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

export function mount(root: HTMLElement, ...nodes: Node[]): void {
  root.replaceChildren(...nodes);
  window.scrollTo(0, 0);
}

export function header(title: string, back?: { href: string; label?: string }): HTMLElement {
  return h(
    'header',
    { class: 'topbar' },
    back ? h('a', { class: 'back', href: back.href, 'aria-label': 'Zurück' }, '‹ ', back.label ?? 'Zurück') : null,
    h('h1', {}, title),
  );
}
