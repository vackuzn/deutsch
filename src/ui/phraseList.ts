import type { SectionData } from '../core/types';
import { h, header } from './dom';
import { masteryMap } from './masteryMap';
import { getProgress } from './store';

export function phraseListView(section: SectionData): Node[] {
  const progress = getProgress();
  const items = section.phrases.map((p) => {
    const st = progress[p.id];
    const badge = st ? h('span', { class: `badge ${st.wrong > st.correct ? 'bad' : 'good'}` }, `${st.correct}✓ ${st.wrong}✗`) : null;
    const el = h(
      'li',
      { class: 'phrase' },
      h('div', { class: 'phrase-head' }, h('strong', {}, p.phrase), badge),
      h('div', { class: 'muted' }, p.meaning),
      h('div', { class: 'example' }, p.bookExample),
    );
    el.dataset.search = `${p.phrase} ${p.meaning}`.toLowerCase();
    return el;
  });
  const list = h('ul', { class: 'phrases' }, ...items);
  const search = h('input', {
    class: 'search',
    type: 'search',
    placeholder: 'Suchen…',
    oninput: () => {
      const q = search.value.trim().toLowerCase();
      for (const li of items) li.hidden = !!q && !li.dataset.search!.includes(q);
    },
  });
  return [header('Übersicht', { href: `#/section/${section.id}` }), h('main', {}, masteryMap(section), search, list)];
}
