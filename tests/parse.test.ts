import { describe, expect, it } from 'vitest';
import { parseGap, parseSentence, ParseError, solutionText } from '../src/core/parse';

describe('parseGap', () => {
  it('parses answer, type and distractors', () => {
    expect(parseGap('brachte|verb|stellte, machte,nahm')).toEqual({
      answer: 'brachte',
      accepted: ['brachte'],
      type: 'verb',
      distractors: ['stellte', 'machte', 'nahm'],
    });
  });

  it('supports alternative answers separated by /', () => {
    const g = parseGap('gegeben/erteilt|verb');
    expect(g.answer).toBe('gegeben');
    expect(g.accepted).toEqual(['gegeben', 'erteilt']);
    expect(g.distractors).toEqual([]);
  });

  it('allows multi-word answers', () => {
    expect(parseGap('auf dem|prep|in dem').answer).toBe('auf dem');
  });

  it('rejects unknown types and malformed gaps', () => {
    expect(() => parseGap('x|adj')).toThrow(ParseError);
    expect(() => parseGap('x')).toThrow(ParseError);
    expect(() => parseGap('|verb')).toThrow(ParseError);
  });
});

describe('parseSentence', () => {
  const src = 'Er [[brachte|verb|stellte]] seine Sorge [[zum|prep]] [[Ausdruck|noun]].';

  it('splits text and gaps in order', () => {
    const p = parseSentence(src);
    expect(p.gaps.map((g) => g.answer)).toEqual(['brachte', 'zum', 'Ausdruck']);
    expect(p.tokens[0]).toEqual({ kind: 'text', text: 'Er ' });
    expect(p.tokens.at(-1)).toEqual({ kind: 'text', text: '.' });
  });

  it('builds the solution text', () => {
    expect(solutionText(parseSentence(src).tokens)).toBe('Er brachte seine Sorge zum Ausdruck.');
  });

  it('rejects unbalanced markup', () => {
    expect(() => parseSentence('Er [[brachte|verb seine')).toThrow(ParseError);
  });
});
