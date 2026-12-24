import { MODES } from '../core/exercise';
import { sectionProgress } from '../core/mastery';
import { sectionStats } from '../core/progress';
import type { SectionData } from '../core/types';
import { h, header } from './dom';
import { nextRoundCard } from './nextRound';
import { progressBar } from './progressBar';
import { progressInfo } from './progressInfo';
import { clearProgress, getProgress } from './store';

export function sectionView(section: SectionData, rerender: () => void): Node[] {
  const ids = section.phrases.map((p) => p.id);
  const { seen } = sectionStats(getProgress(), ids);
  const info = progressInfo();

  const modes = Object.values(MODES).map((m) =>
    h('a', { class: 'card link mode', href: `#/quiz/${section.id}/${m.id}` }, h('h2', {}, m.title), h('p', { class: 'muted' }, m.description)),
  );

  const reset = h(
    'button',
    {
      class: 'btn ghost small',
      onclick: () => {
        if (confirm('Fortschritt für alle Bereiche löschen?')) {
          clearProgress();
          rerender();
        }
      },
    },
    'Fortschritt zurücksetzen',
  );

  return [
    header(section.title, { href: '#/' }),
    h(
      'main',
      {},
      progressBar(sectionProgress(getProgress(), ids), undefined, info.button),
      nextRoundCard(section),
      h('h2', { class: 'group' }, 'Frei üben'),
      ...modes,
      h('a', { class: 'card link', href: `#/list/${section.id}` }, h('h2', {}, 'Übersicht'), h('p', { class: 'muted' }, 'Alle Ausdrücke mit Bedeutung und Beispiel.')),
      seen ? reset : null,
      info.dialog,
    ),
  ];
}
