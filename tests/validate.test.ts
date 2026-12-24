import { describe, expect, it } from 'vitest';
import { validateSection } from '../src/core/validate';
import type { PhraseData, SectionData } from '../src/core/types';

const good: PhraseData = {
  id: 'a',
  phrase: 'zum Ausdruck bringen',
  meaning: 'äußern',
  bookExample: 'Er brachte seine Besorgnis zum Ausdruck.',
  sentences: [
    'Er [[brachte|verb|stellte,machte,nahm]] seine Sorge [[zum|prep]] [[Ausdruck|noun]].',
    'Sie [[bringt|verb|stellt,macht,nimmt]] ihre Freude [[zum|prep]] [[Ausdruck|noun]].',
  ],
};
const section = (phrases: PhraseData[]): SectionData => ({ id: 's', title: 'S', description: '', phrases });

describe('validateSection', () => {
  it('accepts valid data', () => {
    expect(validateSection(section([good]))).toEqual([]);
  });

  it('reports duplicate phrase ids', () => {
    expect(validateSection(section([good, { ...good }])).join()).toMatch(/duplicate id "a"/);
  });

  it('reports missing fields and phrases without sentences', () => {
    const errs = validateSection(section([{ ...good, meaning: '', sentences: [] }])).join('\n');
    expect(errs).toMatch(/meaning/);
    expect(errs).toMatch(/no sentences/);
  });

  it('reports sentences that do not parse or have no gaps', () => {
    const errs = validateSection(section([{ ...good, sentences: ['Kein Gap hier.', 'Er [[x|adj]].'] }])).join('\n');
    expect(errs).toMatch(/no gaps/);
    expect(errs).toMatch(/unknown type/);
  });

  it('reports verb gaps with fewer than 3 distractors', () => {
    const errs = validateSection(section([{ ...good, sentences: ['Er [[brachte|verb|stellte]] es [[zum|prep]] [[Ausdruck|noun]].'] }]));
    expect(errs.join()).toMatch(/verb gap "brachte" needs at least 3 distractors/);
  });

  it('reports distractors equal to an accepted answer and duplicate distractors', () => {
    const errs = validateSection(
      section([{ ...good, sentences: ['Er [[brachte|verb|Brachte,machte,machte,nahm]] es [[zum|prep]] [[Ausdruck|noun]].'] }]),
    ).join('\n');
    expect(errs).toMatch(/distractor "Brachte" equals an answer/);
    expect(errs).toMatch(/duplicate distractor "machte"/);
  });

  it('accepts sentences without a verb gap', () => {
    const errs = validateSection(section([{ ...good, sentences: ['Das kommt nicht [[in|prep]] [[Frage|noun]].'] }]));
    expect(errs).toEqual([]);
  });

  it('reports duplicate sentences within a phrase', () => {
    const errs = validateSection(section([{ ...good, sentences: [good.sentences[0], good.sentences[0]] }]));
    expect(errs.join()).toMatch(/duplicate sentence/);
  });
});
