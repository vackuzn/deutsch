import type { MixedSession } from '../core/mixedSession';
import type { Progress } from '../core/progress';
import { roundReport } from '../core/roundReport';
import type { SectionData } from '../core/types';
import { h, header } from './dom';
import { names, upcomingText } from './nextRound';
import { progressBar } from './progressBar';
import { getProgress } from './store';

export function roundReportView(section: SectionData, session: MixedSession, before: Progress, restart: () => void): Node[] {
  const now = Date.now();
  const r = roundReport(section.phrases.map((p) => p.id), before, getProgress(), session.answers, now);
  const row = (cls: string, icon: string, ids: string[], label: string, note?: string) =>
    ids.length
      ? h('li', { class: cls }, h('span', { class: 'icon', 'aria-hidden': 'true' }, icon), h('div', {}, h('strong', {}, `${ids.length} ${label}`), h('p', { class: 'muted' }, note ?? names(section, ids))))
      : null;
  const climbed = [...r.typed, ...r.recognized];
  const detail = [r.typed.length ? `${r.typed.length} getippt` : '', r.recognized.length ? `${r.recognized.length} erkannt` : ''].filter(Boolean).join(', ');
  return [
    header('Runde geschafft!', { href: `#/section/${section.id}` }),
    h(
      'main',
      {},
      progressBar(r.after, r.before),
      h(
        'ul',
        { class: 'report-list' },
        row('top', '★', r.learned, 'gelernt'),
        row('top', '★', r.mastered, 'neu gemeistert'),
        row('', '↑', climbed, 'aufgestiegen', `${detail}: ${names(section, climbed)}`),
        row('', '✓', r.refreshed, 'aufgefrischt'),
        row('', '·', r.practiced, 'geübt', `${names(section, r.practiced)} – der nächste Schritt kommt beim Tippen`),
        row('', '↻', r.again, r.again.length === 1 ? 'kommt wieder' : 'kommen wieder'),
      ),
      h('p', { class: 'upcoming' }, upcomingText(r.next, now)),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: restart }, 'Noch eine Runde'), h('a', { class: 'btn', href: `#/section/${section.id}` }, 'Fertig')),
    ),
  ];
}
