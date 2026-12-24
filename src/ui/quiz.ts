import { solutionText } from '../core/parse';
import type { AnswerResult, QuizSession } from '../core/session';
import type { Exercise, GapType, SectionData } from '../core/types';
import { h, header, mount } from './dom';
import { feedbackPanel, questionFeedback } from './feedback';
import { record } from './store';
import { summaryView } from './summary';

const TYPE_LABEL: Record<GapType, string> = { verb: 'Verb', noun: 'Nomen', prep: 'Präposition' };
const UMLAUTS = ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'];

/** Renders the sentence; blanked gaps become inputs (input mode) or placeholders (mc). */
function sentenceNode(ex: Exercise, inputs: HTMLInputElement[]): HTMLElement {
  const p = h('p', { class: 'sentence' });
  let gapIdx = 0;
  for (const t of ex.tokens) {
    if (t.kind === 'text') {
      p.append(t.text);
      continue;
    }
    const i = gapIdx++;
    const blankPos = ex.blanks.indexOf(i);
    if (blankPos === -1) {
      p.append(h('span', { class: 'filled' }, t.gap.answer));
    } else if (ex.mode === 'input') {
      const input = h('input', {
        class: 'gap-input',
        type: 'text',
        autocomplete: 'off',
        autocapitalize: 'off',
        spellcheck: 'false',
        placeholder: TYPE_LABEL[t.gap.type],
        'aria-label': `Lücke: ${TYPE_LABEL[t.gap.type]}`,
        size: Math.max(t.gap.answer.length, TYPE_LABEL[t.gap.type].length) + 1,
      });
      inputs.push(input);
      p.append(input);
    } else {
      p.append(h('span', { class: 'blank', title: TYPE_LABEL[t.gap.type] }, '_____'));
    }
  }
  return p;
}

function feedbackNode(ex: Exercise, result: AnswerResult, onNext: () => void, last: boolean): HTMLElement {
  const next = h('button', { class: 'btn primary', onclick: onNext }, last ? 'Ergebnis' : 'Weiter');
  setTimeout(() => next.focus(), 0);
  return h(
    'section',
    { class: `feedback ${result.ok ? 'ok' : 'bad'}`, 'aria-live': 'polite' },
    h('div', { class: 'verdict' }, result.ok ? '✓ Richtig!' : '✗ Leider falsch'),
    ...result.notes.map((n) => h('div', { class: 'note' }, n)),
    h('p', { class: 'solution' }, solutionText(ex.tokens)),
    h('p', { class: 'phrase-info' }, h('strong', {}, ex.phrase.phrase), ' – ', ex.phrase.meaning),
    next,
  );
}

export function runQuiz(root: HTMLElement, section: SectionData, session: QuizSession, restart: () => void): void {
  const render = () => {
    const ex = session.current;
    if (!ex) {
      document.onkeydown = null;
      mount(root, ...summaryView(section, session, restart));
      return;
    }
    const inputs: HTMLInputElement[] = [];
    const sentence = sentenceNode(ex, inputs);
    const controls = h('div', { class: 'controls' });
    const feedbackSlot = h('div');
    const isLast = session.index === session.total - 1;
    let given: string[] | null = null;
    let correct: boolean | null = null;
    const report = feedbackPanel(questionFeedback(() => ({ sectionId: section.id, exercise: ex, given, correct })));

    const goNext = () => {
      session.next();
      render();
    };

    const finish = (answers: string[]) => {
      const result = session.submit(answers);
      record(ex.phrase.id, result.ok);
      given = answers;
      correct = result.ok;
      return result;
    };

    if (ex.mode === 'mc') {
      const gap = ex.gaps[ex.blanks[0]];
      const buttons = (ex.options ?? []).map((opt, i) =>
        h(
          'button',
          {
            class: 'btn option',
            onclick: () => {
              if (session.answered) return;
              const result = finish([opt]);
              for (const b of buttons) {
                b.disabled = true;
                if (gap.accepted.includes(b.dataset.value!)) b.classList.add('correct');
              }
              if (!result.ok) buttons[i].classList.add('wrong');
              feedbackSlot.replaceChildren(feedbackNode(ex, result, goNext, isLast));
            },
          },
          h('span', { class: 'key' }, String(i + 1)),
          opt,
        ),
      );
      buttons.forEach((b, i) => (b.dataset.value = ex.options![i]));
      controls.append(h('div', { class: 'options' }, ...buttons));
      document.onkeydown = (e) => {
        if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
        const n = Number(e.key);
        if (!session.answered && n >= 1 && n <= buttons.length) buttons[n - 1].click();
      };
    } else {
      let lastFocused = inputs[0];
      for (const inp of inputs) inp.addEventListener('focus', () => (lastFocused = inp));
      const check = h('button', { class: 'btn primary' }, 'Prüfen');
      const submit = () => {
        if (session.answered) return;
        if (inputs.every((i) => !i.value.trim())) {
          inputs[0].focus();
          return;
        }
        const result = finish(inputs.map((i) => i.value));
        inputs.forEach((inp, k) => {
          inp.disabled = true;
          const gap = ex.gaps[ex.blanks[k]];
          inp.classList.add(result.perBlank[k].ok ? 'correct' : 'wrong');
          if (!result.perBlank[k].ok) inp.after(h('span', { class: 'correction' }, gap.answer));
        });
        check.remove();
        umlauts.remove();
        feedbackSlot.replaceChildren(feedbackNode(ex, result, goNext, isLast));
      };
      check.addEventListener('click', submit);
      inputs.forEach((inp, k) =>
        inp.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          if (k < inputs.length - 1 && !inputs[k + 1].value) inputs[k + 1].focus();
          else submit();
        }),
      );
      const umlauts = h(
        'div',
        { class: 'umlauts' },
        ...UMLAUTS.map((ch) =>
          h(
            'button',
            {
              class: 'btn key-btn',
              type: 'button',
              // keep focus in the input on mobile
              onmousedown: (e: Event) => e.preventDefault(),
              onclick: () => {
                const inp = lastFocused;
                const s = inp.selectionStart ?? inp.value.length;
                const end = inp.selectionEnd ?? s;
                inp.value = inp.value.slice(0, s) + ch + inp.value.slice(end);
                inp.focus();
                inp.setSelectionRange(s + 1, s + 1);
              },
            },
            ch,
          ),
        ),
      );
      controls.append(umlauts, check);
      document.onkeydown = null;
      setTimeout(() => inputs[0]?.focus(), 0);
    }

    const pct = Math.round((100 * session.index) / session.total);
    mount(
      root,
      header(`${session.index + 1} / ${session.total}`, { href: `#/section/${section.id}`, label: 'Beenden' }),
      h(
        'main',
        { class: 'quiz' },
        h('div', { class: 'progress' }, h('div', { class: 'bar', style: `width:${pct}%` })),
        h('p', { class: 'task muted' }, ex.mode === 'mc' ? 'Wähle das passende Wort.' : 'Ergänze die fehlenden Wörter.'),
        sentence,
        controls,
        feedbackSlot,
        report,
      ),
    );
  };
  render();
}
