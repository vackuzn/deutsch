import { sectionProgress, upcoming } from '../core/mastery';
import { planRound } from '../core/mixedSession';
import { relativeDay, roundPreview } from '../core/roundReport';
import type { SectionData } from '../core/types';
import { h } from './dom';
import { getProgress } from './store';

export const phrases = (n: number) => `${n} ${n === 1 ? 'Ausdruck' : 'Ausdrücke'}`;

/** Phrase names for a list of ids, shortened to `max`. */
export function names(section: SectionData, ids: string[], max = 3): string {
  const list = ids.slice(0, max).map((id) => section.phrases.find((p) => p.id === id)?.phrase ?? id);
  return ids.length > max ? `${list.join(', ')} und ${ids.length - max} weitere` : list.join(', ');
}

export function upcomingText(next: { day: number; count: number } | null, now: number): string | null {
  if (!next) return null;
  const day = relativeDay(next.day, now);
  return `${day[0].toUpperCase()}${day.slice(1)} ${next.count === 1 ? 'wartet' : 'warten'} ${phrases(next.count)} auf dich.`;
}

/** Card that says what the next mixed round contains, or that there is nothing to do. */
export function nextRoundCard(section: SectionData): HTMLElement {
  const now = Date.now();
  const progress = getProgress();
  const ids = section.phrases.map((p) => p.id);
  const r = roundPreview(planRound(section, progress, now), progress);
  if (!r.questions) {
    const done = sectionProgress(progress, ids).percent === 100;
    return h(
      'section',
      { class: 'card next-round' },
      h('h2', {}, done ? 'Alles gelernt! 🎉' : 'Für heute reicht’s!'),
      h('p', { class: 'muted' }, done ? 'Du hast alle Ausdrücke dieses Bereichs gelernt.' : 'Pausen gehören zum Lernen. Frei üben kannst du trotzdem.'),
      h('p', {}, upcomingText(upcoming(progress, ids, now), now)),
    );
  }
  const line = (n: number, text: string) => (n ? h('li', {}, h('strong', {}, String(n)), ` ${text}`) : null);
  return h(
    'section',
    { class: 'card next-round' },
    h('h2', {}, 'Gemischt'),
    h('p', { class: 'muted' }, `Deine nächste Runde · ${r.questions} Aufgaben · ca.\u00a0${r.minutes}\u00a0Min.`),
    h(
      'ul',
      {},
      line(r.refresh, 'zum Auffrischen'),
      line(r.active, 'in Arbeit'),
      line(r.fresh, r.fresh === 1 ? 'neuer Ausdruck' : 'neue Ausdrücke'),
    ),
    r.nearMastery.length ? h('p', { class: 'near' }, h('strong', {}, 'Kurz vor dem Ziel: '), names(section, r.nearMastery)) : null,
    h('a', { class: 'btn primary', href: `#/quiz/${section.id}/mixed` }, 'Runde starten'),
  );
}
