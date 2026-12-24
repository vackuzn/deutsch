import { describe, expect, it } from 'vitest';
import { SECTIONS } from '../src/data/sections';
import { validateSection } from '../src/core/validate';

describe('section data', () => {
  it('has at least one section', () => {
    expect(SECTIONS.length).toBeGreaterThan(0);
  });

  for (const section of SECTIONS) {
    describe(section.title, () => {
      it('is valid', () => {
        expect(validateSection(section)).toEqual([]);
      });

      it('has 5 sentences per phrase', () => {
        const short = section.phrases.filter((p) => p.sentences.length < 5).map((p) => p.id);
        expect(short).toEqual([]);
      });
    });
  }

  it('Nomen-Verb-Verbindungen contains all phrases from the book (75)', () => {
    const nvv = SECTIONS.find((s) => s.id === 'nvv');
    expect(nvv?.phrases).toHaveLength(75);
  });
});
