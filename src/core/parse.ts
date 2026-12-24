import type { Gap, GapType, ParsedSentence, Token } from './types';

const GAP_RE = /\[\[([^\]]+)\]\]/g;
const TYPES: GapType[] = ['verb', 'noun', 'prep'];

export class ParseError extends Error {}

export function parseGap(body: string): Gap {
  const parts = body.split('|').map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3) {
    throw new ParseError(`Gap "${body}" must have 2 or 3 parts separated by "|"`);
  }
  const [answers, typeRaw, distractorsRaw = ''] = parts;
  const type = typeRaw as GapType;
  if (!TYPES.includes(type)) throw new ParseError(`Gap "${body}" has unknown type "${typeRaw}"`);
  const accepted = answers.split('/').map((a) => a.trim()).filter(Boolean);
  if (accepted.length === 0) throw new ParseError(`Gap "${body}" has no answer`);
  const distractors = distractorsRaw.split(',').map((d) => d.trim()).filter(Boolean);
  return { answer: accepted[0], accepted, type, distractors };
}

export function parseSentence(src: string): ParsedSentence {
  const tokens: Token[] = [];
  const gaps: Gap[] = [];
  let last = 0;
  for (const m of src.matchAll(GAP_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) tokens.push({ kind: 'text', text: src.slice(last, idx) });
    const gap = parseGap(m[1]);
    tokens.push({ kind: 'gap', gap });
    gaps.push(gap);
    last = idx + m[0].length;
  }
  if (last < src.length) tokens.push({ kind: 'text', text: src.slice(last) });
  const rest = tokens.filter((t) => t.kind === 'text').map((t) => (t as { text: string }).text).join('');
  if (rest.includes('[[') || rest.includes(']]')) throw new ParseError(`Unbalanced gap markup in "${src}"`);
  return { tokens, gaps };
}

/** Full solution text of a sentence (all gaps filled with canonical answers). */
export function solutionText(tokens: Token[]): string {
  return tokens.map((t) => (t.kind === 'text' ? t.text : t.gap.answer)).join('');
}
