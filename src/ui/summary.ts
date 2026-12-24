import { sectionProgress } from '../core/mastery';
import type { Progress } from '../core/progress';
import type { QuizSession } from '../core/session';
import type { SectionData } from '../core/types';
import { h, header } from './dom';
import { progressBar } from './progressBar';
import { getProgress } from './store';

export function summaryView(section: SectionData, session: QuizSession, before: Progress, restart: () => void): Node[] {
  const { correct, total, missed } = session.summary();
  const ids = section.phrases.map((p) => p.id);
  const pct = total ? Math.round((100 * correct) / total) : 0;
  const msg = pct === 100 ? 'Perfekt! 🎉' : pct >= 70 ? 'Gut gemacht!' : 'Weiter üben – das wird!';
  return [
    header('Ergebnis', { href: `#/section/${section.id}` }),
    h(
      'main',
      {},
      h('div', { class: 'score' }, h('strong', {}, `${correct} / ${total}`), h('span', {}, msg)),
      progressBar(sectionProgress(getProgress(), ids), sectionProgress(before, ids)),
      missed.length
        ? h(
            'section',
            {},
            h('h2', {}, 'Noch einmal ansehen'),
            h('ul', { class: 'phrases' }, ...missed.map((p) => h('li', { class: 'phrase' }, h('strong', {}, p.phrase), h('div', { class: 'muted' }, p.meaning), h('div', { class: 'example' }, p.bookExample)))),
          )
        : null,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: restart }, 'Neue Runde'), h('a', { class: 'btn', href: `#/section/${section.id}` }, 'Zurück')),
    ),
  ];
}
