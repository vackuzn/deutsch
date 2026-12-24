import { parseSentence } from './parse';
import { phraseWeight, type Progress } from './progress';
import { pick, shuffle, weightedSample, type Rng } from './random';
import type { Exercise, Gap, GapType, ModeId, PhraseData, SectionData } from './types';

export type Pool = Record<GapType, string[]>;

export interface ModeInfo {
  id: ModeId;
  title: string;
  description: string;
}

/** Registry of exercise modes. Add new modes (e.g. games) here. */
export const MODES: Record<ModeId, ModeInfo> = {
  mc: { id: 'mc', title: 'Auswahl', description: 'Wähle das richtige Wort für die Lücke.' },
  input: { id: 'input', title: 'Eingabe', description: 'Schreibe das fehlende Wort.' },
};

const MC_OPTIONS = 4;
/** How often each gap type is asked, relative to the other types in the sentence. */
const GAP_WEIGHT: Record<GapType, number> = { verb: 40, noun: 40, prep: 20 };

/** All canonical answers of a section, grouped by gap type (used to top up distractors). */
export function distractorPool(section: SectionData): Pool {
  const pool: Record<GapType, Set<string>> = { verb: new Set(), noun: new Set(), prep: new Set() };
  for (const p of section.phrases) {
    for (const s of p.sentences) {
      for (const g of parseSentence(s).gaps) pool[g.type].add(g.answer);
    }
  }
  return { verb: [...pool.verb], noun: [...pool.noun], prep: [...pool.prep] };
}

function mcOptions(gap: Gap, pool: Pool, rng: Rng): string[] {
  const seen = new Set(gap.accepted.map((a) => a.toLowerCase()));
  const chosen: string[] = [];
  const add = (cands: string[]) => {
    for (const c of cands) {
      if (chosen.length >= MC_OPTIONS - 1) return;
      const k = c.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      chosen.push(c);
    }
  };
  add(shuffle(gap.distractors, rng));
  add(shuffle(pool[gap.type], rng));
  return shuffle([gap.answer, ...chosen], rng);
}

/** Picks a gap type by GAP_WEIGHT among those the sentence has, then a gap of that type. */
function mainBlank(gaps: Gap[], rng: Rng): number {
  const types = [...new Set(gaps.map((g) => g.type))];
  const [type] = weightedSample(types, (t) => GAP_WEIGHT[t], 1, rng);
  return pick(gaps.flatMap((g, i) => (g.type === type ? [i] : [])), rng);
}

/** `inputBlanks` fixes the number of typed gaps; by default it is one or two at random. */
export function buildExercise(phrase: PhraseData, sentenceIndex: number, mode: ModeId, pool: Pool, rng: Rng = Math.random, inputBlanks?: 1 | 2): Exercise {
  const { tokens, gaps } = parseSentence(phrase.sentences[sentenceIndex]);
  const main = mainBlank(gaps, rng);
  if (mode === 'mc') {
    return { mode, phrase, sentenceIndex, tokens, gaps, blanks: [main], options: mcOptions(gaps[main], pool, rng) };
  }
  const others = gaps.map((_, i) => i).filter((i) => i !== main);
  const second = inputBlanks ? inputBlanks === 2 : rng() < 0.5;
  const blanks = others.length && second ? [main, pick(others, rng)].sort((a, b) => a - b) : [main];
  return { mode, phrase, sentenceIndex, tokens, gaps, blanks };
}

/** Build a practice session of n exercises, preferring weak and unseen phrases. */
export function buildSession(section: SectionData, mode: ModeId, progress: Progress, n: number, rng: Rng = Math.random): Exercise[] {
  const pool = distractorPool(section);
  const phrases: PhraseData[] = [];
  while (phrases.length < n) {
    const batch = weightedSample(section.phrases, (p) => phraseWeight(progress[p.id]), n - phrases.length, rng);
    if (!batch.length) break;
    phrases.push(...batch);
  }
  return phrases.map((p) => buildExercise(p, Math.floor(rng() * p.sentences.length), mode, pool, rng));
}
