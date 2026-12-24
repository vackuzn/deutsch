import type { Gap } from './types';

export type CheckResult =
  | { ok: true; exact: true }
  | { ok: true; exact: false; note: string }
  | { ok: false };

function squash(s: string): string {
  return s.trim().replace(/\s+/g, ' ');
}

/** Replace umlauts/ß with their ASCII transcriptions. */
export function asciiFold(s: string): string {
  return s
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/Ä/g, 'Ae')
    .replace(/Ö/g, 'Oe')
    .replace(/Ü/g, 'Ue')
    .replace(/ß/g, 'ss');
}

/**
 * Compare user input with a gap.
 * - exact match (after whitespace normalization) → correct
 * - case differences → correct, with a note for nouns (capitalization matters in German)
 * - ae/oe/ue/ss instead of ä/ö/ü/ß → correct with a spelling note
 */
export function checkAnswer(input: string, gap: Gap): CheckResult {
  const given = squash(input);
  if (!given) return { ok: false };
  for (const acc of gap.accepted) {
    const want = squash(acc);
    if (given === want) return { ok: true, exact: true };
  }
  for (const acc of gap.accepted) {
    const want = squash(acc);
    if (given.toLowerCase() === want.toLowerCase()) {
      if (gap.type === 'noun') return { ok: true, exact: false, note: `Nomen werden großgeschrieben: „${want}“` };
      // Sentence-initial words may be capitalized in the sentence; case is not the point here.
      return { ok: true, exact: true };
    }
    if (asciiFold(given).toLowerCase() === asciiFold(want).toLowerCase()) {
      return { ok: true, exact: false, note: `Richtige Schreibweise: „${want}“` };
    }
  }
  return { ok: false };
}
