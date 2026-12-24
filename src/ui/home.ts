import { sectionProgress } from '../core/mastery';
import { SECTIONS } from '../data/sections';
import { h, header } from './dom';
import { feedbackPanel, generalFeedback } from './feedback';
import { getProgress } from './store';

export function homeView(): Node[] {
  const cards = SECTIONS.map((s) => {
    const st = sectionProgress(getProgress(), s.phrases.map((p) => p.id));
    return h(
      'a',
      { class: 'card link', href: `#/section/${s.id}` },
      h('h2', {}, s.title),
      h('p', { class: 'muted' }, s.description),
      h('p', { class: 'small' }, `${s.phrases.length} Ausdrücke · Fortschritt ${st.percent} %`),
    );
  });
  return [
    header('Deutsch lernen'),
    h('main', {}, h('p', { class: 'muted' }, 'Wähle einen Bereich zum Üben.'), ...cards, h('p', { class: 'small muted soon' }, 'Weitere Bereiche und ein Spielmodus folgen.'),
      feedbackPanel(generalFeedback),
    ),
  ];
}
