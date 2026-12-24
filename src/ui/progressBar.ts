import { STEP, type SectionProgress } from '../core/mastery';
import { h } from './dom';

const GROUPS = [
  { id: 'learned', label: 'gelernt', steps: [STEP.learned] },
  { id: 'mastered', label: 'gemeistert', steps: [STEP.mastered, STEP.refreshed] },
  { id: 'typed', label: 'in Arbeit', steps: [STEP.typedOnce, STEP.typedTwice] },
  { id: 'recognized', label: 'erkannt', steps: [STEP.recognized] },
  { id: 'new', label: 'neu', steps: [STEP.new] },
] as const;

const count = (p: SectionProgress, steps: readonly number[]) => steps.reduce((n, s) => n + p.perStep[s], 0);

/** Percentage, stacked bar and legend. With `before`, the bar moves from there to the current state. */
export function progressBar(p: SectionProgress, before?: SectionProgress, action?: Node): HTMLElement {
  const width = (from: SectionProgress, steps: readonly number[]) => `width:${from.total ? (100 * count(from, steps)) / from.total : 0}%`;
  const segments = GROUPS.map((g) => h('div', { class: `seg ${g.id}`, style: width(before ?? p, g.steps) }));
  if (before) setTimeout(() => segments.forEach((s, i) => s.setAttribute('style', width(p, GROUPS[i].steps))), 400);
  const gained = before ? p.steps - before.steps : 0;
  const legend = GROUPS.filter((g) => g.id === 'new' || count(p, g.steps));
  const summary = legend.map((g) => `${count(p, g.steps)} ${g.label}`);
  return h(
    'section',
    { class: 'overall' },
    h(
      'div',
      { class: 'level' },
      h('span', {}, 'Gesamtfortschritt'),
      before ? h('span', { class: 'muted' }, `${before.percent} % → `) : null,
      h('strong', {}, `${p.percent} %`),
      gained ? h('span', { class: `gain ${gained > 0 ? '' : 'loss'}` }, `${gained > 0 ? '+' : '−'}${Math.abs(gained)} ${Math.abs(gained) === 1 ? 'Schritt' : 'Schritte'}`) : null,
      action,
    ),
    h('div', { class: 'stack', role: 'img', 'aria-label': summary.join(', ') }, ...segments),
    h('div', { class: 'legend' }, ...legend.map((g, i) => h('span', {}, h('i', { class: `swatch ${g.id}` }), summary[i]))),
  );
}
