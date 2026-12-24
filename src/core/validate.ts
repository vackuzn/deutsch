import { parseSentence } from './parse';
import type { SectionData } from './types';

const MIN_VERB_DISTRACTORS = 3;

/** Returns a list of human-readable problems in a section's data (empty = valid). */
export function validateSection(section: SectionData): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();

  for (const p of section.phrases) {
    const where = `[${section.id}/${p.id || '?'}]`;
    if (ids.has(p.id)) errors.push(`${where} duplicate id "${p.id}"`);
    ids.add(p.id);
    for (const field of ['id', 'phrase', 'meaning', 'bookExample'] as const) {
      if (!p[field]?.trim()) errors.push(`${where} missing ${field}`);
    }
    if (!p.sentences?.length) {
      errors.push(`${where} has no sentences`);
      continue;
    }

    const seen = new Set<string>();
    p.sentences.forEach((s, i) => {
      const at = `${where} sentence ${i + 1}`;
      if (seen.has(s)) errors.push(`${at}: duplicate sentence`);
      seen.add(s);

      let gaps;
      try {
        gaps = parseSentence(s).gaps;
      } catch (e) {
        errors.push(`${at}: ${(e as Error).message}`);
        return;
      }
      if (!gaps.length) errors.push(`${at}: no gaps`);

      for (const g of gaps) {
        const answers = new Set(g.accepted.map((a) => a.toLowerCase()));
        const ds = new Set<string>();
        for (const d of g.distractors) {
          const k = d.toLowerCase();
          if (answers.has(k)) errors.push(`${at}: distractor "${d}" equals an answer`);
          else if (ds.has(k)) errors.push(`${at}: duplicate distractor "${d}"`);
          ds.add(k);
        }
        if (g.type === 'verb' && ds.size < MIN_VERB_DISTRACTORS) {
          errors.push(`${at}: verb gap "${g.answer}" needs at least ${MIN_VERB_DISTRACTORS} distractors`);
        }
      }
    });
  }
  return errors;
}
