import type { QuizSession } from '../core/session';
import type { SectionData } from '../core/types';
import { h, header } from './dom';

export function summaryView(section: SectionData, session: QuizSession, restart: () => void): Node[] {
  const { correct, total, missed } = session.summary();
  const pct = total ? Math.round((100 * correct) / total) : 0;
  const msg = pct === 100 ? 'Perfekt! 🎉' : pct >= 70 ? 'Gut gemacht!' : 'Weiter üben – das wird!';
  return [
    header('Ergebnis', { href: `#/section/${section.id}` }),
    h(
      'main',
      {},
      h('div', { class: 'score' }, h('strong', {}, `${correct} / ${total}`), h('span', {}, msg)),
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
