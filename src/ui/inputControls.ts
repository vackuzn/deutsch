import { InputRound } from '../core/inputRound';
import type { Exercise } from '../core/types';
import { h } from './dom';
import { TYPE_LABEL } from './labels';

const UMLAUTS = ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'];

/** Controls of a free-input question. `inputs` are the sentence's gap fields; `onChange` runs after every attempt or reveal. */
export function inputControls(ex: Exercise, inputs: HTMLInputElement[], onChange: (round: InputRound) => void): HTMLElement[] {
  const round = new InputRound(ex);
  const sameType = (type: string) => round.gaps.filter((g) => g.gap.type === type).length > 1;
  const gapLabel = (i: number) => {
    const { type } = round.gaps[i].gap;
    return sameType(type) ? `${TYPE_LABEL[type]} (Lücke ${i + 1})` : TYPE_LABEL[type];
  };

  let lastFocused = inputs[0];
  const focusInput = (inp: HTMLInputElement) => {
    lastFocused = inp;
    inp.focus();
  };
  const focusFirstOpen = () => {
    const i = round.gaps.findIndex((g) => g.state === 'open');
    if (i !== -1) focusInput(inputs[i]);
  };

  const status = h('p', { class: 'attempt-status', 'aria-live': 'polite' });
  const guesses = h('div', { class: 'guesses' });
  const reveal = h('div', { class: 'reveal' });
  const check = h('button', { class: 'btn primary' }, 'Prüfen');

  const showRevealOptions = () => {
    const option = (label: string, question: string, action: () => void) =>
      h('button', { class: 'btn small', type: 'button', onclick: () => confirmReveal(question, action) }, label);
    reveal.replaceChildren(
      ...(round.canOpenGap
        ? round.gaps.flatMap((g, i) =>
            g.state === 'open' ? [option(`Lücke öffnen: ${gapLabel(i)}`, `${gapLabel(i)} wirklich aufdecken?`, () => round.openGap(i))] : [],
          )
        : []),
      ...(round.canShowAnswer ? [option('Lösung zeigen', 'Lösung wirklich ansehen?', () => round.showAnswer())] : []),
    );
  };

  const confirmReveal = (question: string, action: () => void) => {
    const cancel = h(
      'button',
      {
        class: 'btn small',
        type: 'button',
        onclick: () => {
          showRevealOptions();
          focusFirstOpen();
        },
      },
      'Abbrechen',
    );
    const yes = h(
      'button',
      {
        class: 'btn small danger',
        type: 'button',
        onclick: () => {
          action();
          update();
        },
      },
      'Ja, zeigen',
    );
    reveal.replaceChildren(h('p', {}, `${question} Die Aufgabe zählt dann als falsch.`), cancel, yes);
    cancel.focus();
  };

  const statusText = () => {
    if (round.done) return '';
    if (round.failed) return 'Ergänze noch die übrigen Lücken.';
    if (!round.wrongAttempts) return 'Richtig! Ergänze noch die übrigen Lücken.';
    const n = round.attemptsLeft;
    return n
      ? `Noch nicht ganz. Nach ${n === 1 ? 'einem weiteren Fehlversuch' : `${n} weiteren Fehlversuchen`} kannst du die Lösung ansehen.`
      : 'Noch nicht ganz. Versuch es weiter oder lass dir helfen.';
  };

  const update = () => {
    round.gaps.forEach((g, i) => {
      const inp = inputs[i];
      if (g.state === 'open') {
        inp.value = '';
        inp.classList.toggle('retry', g.wrongGuesses.length > 0);
        return;
      }
      if (g.state === 'revealed') inp.value = g.gap.answer;
      inp.disabled = true;
      inp.classList.remove('retry');
      inp.classList.add(g.state === 'solved' ? 'correct' : 'revealed');
    });
    status.textContent = statusText();
    guesses.replaceChildren(
      ...round.gaps.flatMap((g, i) =>
        g.wrongGuesses.length
          ? [h('p', {}, h('span', { class: 'muted' }, `${gapLabel(i)} – bisher: `), ...g.wrongGuesses.flatMap((w, k) => [k ? ', ' : null, h('s', {}, w)]))]
          : [],
      ),
    );
    showRevealOptions();
    if (round.done) {
      check.remove();
      umlauts.remove();
    } else {
      focusFirstOpen();
    }
    onChange(round);
  };

  const submit = () => {
    if (round.done) return;
    if (inputs.every((i) => i.disabled || !i.value.trim())) {
      focusFirstOpen();
      return;
    }
    round.attempt(inputs.map((i) => i.value));
    update();
  };

  check.addEventListener('click', submit);
  inputs.forEach((inp, k) => {
    inp.addEventListener('focus', () => (lastFocused = inp));
    inp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const next = inputs.slice(k + 1).find((i) => !i.disabled);
      if (next && !next.value) next.focus();
      else submit();
    });
  });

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

  setTimeout(() => inputs[0]?.focus(), 0);
  return [status, guesses, umlauts, check, reveal];
}
