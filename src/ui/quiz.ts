import type { InputRound } from '../core/inputRound';
import { solutionText } from '../core/parse';
import type { AnswerResult, QuizSession } from '../core/session';
import type { Exercise, SectionData } from '../core/types';
import { h, header, mount } from './dom';
import { feedbackPanel, questionFeedback } from './feedback';
import { inputControls } from './inputControls';
import { TYPE_LABEL } from './labels';
import { record, recordFirstTry } from './store';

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
    h('div', { class: 'verdict' }, result.ok ? (result.firstTry === false ? '✓ Richtig, aber nicht im ersten Versuch' : '✓ Richtig!') : ex.mode === 'input' ? '✗ Mit Hilfe gelöst – zählt als falsch' : '✗ Leider falsch'),
    ...result.notes.map((n) => h('div', { class: 'note' }, n)),
    h('p', { class: 'solution' }, solutionText(ex.tokens)),
    h('p', { class: 'phrase-info' }, h('strong', {}, ex.phrase.phrase), ' – ', ex.phrase.meaning),
    next,
  );
}

export function runQuiz(root: HTMLElement, section: SectionData, session: QuizSession, finishView: () => Node[]): void {
  const render = () => {
    const ex = session.current;
    if (!ex) {
      document.onkeydown = null;
      mount(root, ...finishView());
      return;
    }
    const inputs: HTMLInputElement[] = [];
    const sentence = sentenceNode(ex, inputs);
    const controls = h('div', { class: 'controls' });
    const feedbackSlot = h('div');
    const isLast = () => session.index === session.total - 1;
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
      recordFirstTry(ex.phrase.id, ex.mode, result.ok);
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
              feedbackSlot.replaceChildren(feedbackNode(ex, result, goNext, isLast()));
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
      let recorded = false;
      let firstTryRecorded = false;
      const onChange = (round: InputRound) => {
        given = round.given;
        correct = round.done && !round.failed;
        // Saved at once, so leaving after a mistake does not avoid it.
        if (!firstTryRecorded && round.firstTry !== null) {
          recordFirstTry(ex.phrase.id, ex.mode, round.firstTry);
          firstTryRecorded = true;
        }
        // A reveal counts as failed right away, even if the user leaves before finishing.
        if (!recorded && (round.done || round.failed)) {
          record(ex.phrase.id, correct);
          recorded = true;
        }
        if (!round.done) return;
        const result = round.result();
        session.complete(result);
        feedbackSlot.replaceChildren(feedbackNode(ex, result, goNext, isLast()));
      };
      controls.append(...inputControls(ex, inputs, onChange));
      document.onkeydown = null;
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
