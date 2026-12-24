import { MODES } from '../core/exercise';
import { sectionStats } from '../core/progress';
import type { SectionData } from '../core/types';
import { h, header } from './dom';
import { clearProgress, getProgress } from './store';

export function sectionView(section: SectionData, rerender: () => void): Node[] {
  const st = sectionStats(getProgress(), section.phrases.map((p) => p.id));
  const answered = st.correct + st.wrong;
  const accuracy = answered ? Math.round((100 * st.correct) / answered) : null;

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
      h(
        'div',
        { class: 'stats' },
        h('div', {}, h('strong', {}, `${st.seen}/${st.total}`), h('span', {}, 'geübt')),
        h('div', {}, h('strong', {}, String(answered)), h('span', {}, 'Antworten')),
        h('div', {}, h('strong', {}, accuracy === null ? '–' : `${accuracy}%`), h('span', {}, 'richtig')),
      ),
      ...modes,
      h('a', { class: 'card link', href: `#/list/${section.id}` }, h('h2', {}, 'Übersicht'), h('p', { class: 'muted' }, 'Alle Ausdrücke mit Bedeutung und Beispiel.')),
      answered ? reset : null,
    ),
  ];
}
