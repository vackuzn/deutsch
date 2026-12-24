import { STEP, stepOf, type Step } from '../core/mastery';
import { relativeDay } from '../core/roundReport';
import type { PhraseData, SectionData } from '../core/types';
import { h } from './dom';
import { getProgress } from './store';

const STEP_LABEL: Record<Step, string> = { 0: 'Neu', 1: 'Erkannt', 2: '1× getippt', 3: '2× getippt', 4: 'Gemeistert', 5: 'Aufgefrischt', 6: 'Gelernt' };

/** One tile per phrase, filled up to its step; a tap shows the details. */
export function masteryMap(section: SectionData): HTMLElement {
  const progress = getProgress();
  const now = Date.now();
  const detail = h('div', { class: 'tile-detail', 'aria-live': 'polite' }, h('p', { class: 'muted' }, 'Tippe auf ein Feld, um den Ausdruck zu sehen.'));
  const show = (p: PhraseData, tile: HTMLElement) => {
    const m = progress[p.id]?.mastery;
    for (const t of tiles) t.setAttribute('aria-pressed', String(t === tile));
    detail.replaceChildren(
      h('strong', {}, p.phrase),
      h('p', { class: 'muted' }, p.meaning),
      h('p', { class: 'small' }, STEP_LABEL[stepOf(m)], m && m.due !== null ? ` · wieder dran: ${relativeDay(m.due, now)}` : null),
    );
  };
  const tiles = section.phrases.map((p) => {
    const step = stepOf(progress[p.id]?.mastery);
    const tile: HTMLElement = h('button', {
      class: `tile${step === STEP.learned ? ' learned' : ''}`,
      type: 'button',
      style: `--fill:${(100 * step) / STEP.learned}%`,
      'aria-label': `${p.phrase}: ${STEP_LABEL[step]}`,
      'aria-pressed': 'false',
      onclick: () => show(p, tile),
    });
    return tile;
  });
  return h('section', { class: 'map' }, h('div', { class: 'tiles' }, ...tiles), detail);
}
