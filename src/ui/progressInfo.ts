import { LEARN_GAPS, NEEDED, REFRESH_GAPS, WINDOW } from '../core/mastery';
import { MAX_NEW_PER_DAY } from '../core/mixedSession';
import { h } from './dom';

const days = (n: number) => (n === 1 ? '1 Tag' : `${n} Tage`);

const STEPS: [string, string][] = [
  ['Neu', 'Noch nicht richtig beantwortet.'],
  ['Erkannt', 'Einmal richtig ausgewählt.'],
  ['Getippt (1× und 2×)', `Im ersten Versuch richtig geschrieben. Die nächste Antwort zählt nach ${days(LEARN_GAPS[0])}, dann nach ${days(LEARN_GAPS[1])}n.`],
  ['Gemeistert', `${NEEDED} der letzten ${WINDOW} gewerteten Antworten waren richtig getippt.`],
  ['Aufgefrischt', `Nach weiteren ${days(REFRESH_GAPS[0])}n noch gewusst.`],
  ['Gelernt', `Nach weiteren ${days(REFRESH_GAPS[1])}n immer noch gewusst. Nach ${days(REFRESH_GAPS[2])}n folgt eine letzte Kontrolle.`],
];

interface Reason {
  rule: string;
  why: string;
  source: string;
  doi: string;
}

const REASONS: Reason[] = [
  {
    rule: 'Erst das Tippen bringt dich zum Ziel',
    why: 'Beim Vokabellernen verbesserte wiederholtes Abrufen aus dem Gedächtnis die spätere Erinnerung deutlich. Bereits gewusste Wörter nur weiter durchzulesen half nicht.',
    source: 'Karpicke & Roediger (2008), Science',
    doi: '10.1126/science.1152408',
  },
  {
    rule: 'Dreimal richtig, dann auffrischen',
    why: 'Die Autoren empfehlen, etwas dreimal richtig abzurufen und es danach dreimal in großen Abständen neu zu lernen.',
    source: 'Rawson & Dunlosky (2011), J. Exp. Psychology: General',
    doi: '10.1037/a0023956',
  },
  {
    rule: 'Die Abstände wachsen auf Wochen',
    why: 'Je länger man etwas behalten will, desto größer ist der beste Abstand: etwa 20–40\u00a0% der Zeit bei einer Woche, 5–10\u00a0% bei einem Jahr.',
    source: 'Cepeda u. a. (2008), Psychological Science',
    doi: '10.1111/j.1467-9280.2008.02209.x',
  },
  {
    rule: 'Lieber selten und verteilt als oft',
    why: 'Bei Fremdsprachen-Vokabeln wirkten 13 Wiederholungen im Abstand von 56 Tagen etwa so gut wie 26 im Abstand von 14 Tagen (nur 4 Teilnehmende).',
    source: 'Bahrick u. a. (1993), Psychological Science',
    doi: '10.1111/j.1467-9280.1993.tb00571.x',
  },
];

/** Info button and the dialog it opens. Both must be added to the page. */
export function progressInfo(): { button: HTMLElement; dialog: HTMLElement } {
  const close = h('button', { class: 'btn primary close', type: 'button', onclick: () => dialog.close() }, 'Verstanden');
  const dialog: HTMLDialogElement = h(
    'dialog',
    { class: 'info-dialog', 'aria-label': 'So funktioniert dein Fortschritt', onclick: (e: Event) => e.target === dialog && dialog.close() },
    h(
      'div',
      { class: 'info-body' },
      // Takes the initial focus; otherwise the dialog would open scrolled down to the first link.
      h('h2', { tabindex: -1, autofocus: true }, 'So funktioniert dein Fortschritt'),
      h('p', {}, 'Jeder Ausdruck steigt in sechs Schritten von „Neu“ bis „Gelernt“. 100 % heißt: Alle Ausdrücke sind gelernt.'),
      h('dl', {}, ...STEPS.flatMap(([name, text]) => [h('dt', {}, name), h('dd', {}, text)])),
      h('h3', {}, 'Gut zu wissen'),
      h(
        'ul',
        {},
        h('li', {}, 'Es zählt nur der erste Versuch. Danach darfst du weiterprobieren.'),
        h('li', {}, 'Früher üben ist erlaubt, ändert den Schritt aber nicht. Später ist kein Problem.'),
        h('li', {}, 'Nach einem Fehler kommt der Ausdruck am nächsten Tag wieder. „Gemeistert“ geht erst verloren, wenn weniger als drei der letzten vier Antworten richtig sind.'),
        h('li', {}, `Pro Tag kommen in „Gemischt“ höchstens ${MAX_NEW_PER_DAY} neue Ausdrücke dazu, damit sich nicht zu viel ansammelt.`),
      ),
      h('h3', {}, 'Warum so?'),
      ...REASONS.map((r) =>
        h(
          'div',
          { class: 'reason' },
          h('strong', {}, r.rule),
          h('p', {}, r.why),
          h('a', { href: `https://doi.org/${r.doi}`, target: '_blank', rel: 'noopener noreferrer' }, r.source, ' ↗'),
        ),
      ),
      h('p', { class: 'small muted' }, 'Die genauen Tage sind unsere eigene Anpassung dieser Ergebnisse, kein Wert aus einer einzelnen Studie. Rawson & Dunlosky untersuchten zum Beispiel Fachbegriffe, keine Vokabeln.'),
      close,
    ),
  );
  const button = h('button', { class: 'info', type: 'button', 'aria-label': 'Wie funktioniert der Fortschritt?', onclick: () => dialog.showModal() }, 'i');
  return { button, dialog };
}
