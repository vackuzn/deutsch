import { describe, expect, it } from 'vitest';
import { asciiFold, checkAnswer } from '../src/core/check';
import { parseGap } from '../src/core/parse';

describe('checkAnswer', () => {
  const verb = parseGap('übt|verb');
  const noun = parseGap('Rücksicht|noun');
  const prep = parseGap('zur|prep');
  const alt = parseGap('gegeben/gesagt|verb');

  it('accepts exact answers, ignoring surrounding/extra whitespace', () => {
    expect(checkAnswer('  übt ', verb)).toEqual({ ok: true, exact: true });
    expect(checkAnswer('zur', prep)).toEqual({ ok: true, exact: true });
  });

  it('accepts any listed alternative', () => {
    expect(checkAnswer('gesagt', alt).ok).toBe(true);
  });

  it('rejects wrong and empty answers', () => {
    expect(checkAnswer('nimmt', verb)).toEqual({ ok: false });
    expect(checkAnswer('', verb)).toEqual({ ok: false });
    expect(checkAnswer('zum', prep)).toEqual({ ok: false });
  });

  it('ignores case for verbs and prepositions', () => {
    expect(checkAnswer('Zur', prep)).toEqual({ ok: true, exact: true });
  });

  it('accepts lower-case nouns with a capitalization note', () => {
    const r = checkAnswer('rücksicht', noun);
    expect(r.ok).toBe(true);
    expect(r.ok && !r.exact && r.note).toMatch(/großgeschrieben/);
  });

  it('accepts ae/oe/ue/ss with a spelling note', () => {
    const r = checkAnswer('uebt', verb);
    expect(r.ok).toBe(true);
    expect(r.ok && !r.exact && r.note).toMatch(/Schreibweise/);
    expect(checkAnswer('ruecksicht', noun).ok).toBe(true);
  });
});

describe('asciiFold', () => {
  it('transcribes umlauts and ß', () => {
    expect(asciiFold('Äußerung über Größe')).toBe('Aeusserung ueber Groesse');
  });
});
