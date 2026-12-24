export type GapType = 'verb' | 'noun' | 'prep';

/** Raw phrase as stored in section data files. */
export interface PhraseData {
  id: string;
  phrase: string;
  meaning: string;
  bookExample: string;
  /** Sentences with gap markup: [[answer/alt|type|distractor1,distractor2]] */
  sentences: string[];
}

export interface SectionData {
  id: string;
  title: string;
  description: string;
  phrases: PhraseData[];
}

export interface Gap {
  /** Canonical answer (first variant), shown in solutions. */
  answer: string;
  /** All accepted answers including the canonical one. */
  accepted: string[];
  type: GapType;
  distractors: string[];
}

export type Token = { kind: 'text'; text: string } | { kind: 'gap'; gap: Gap };

export interface ParsedSentence {
  tokens: Token[];
  gaps: Gap[];
}

export type ModeId = 'mc' | 'input';

export interface Exercise {
  mode: ModeId;
  phrase: PhraseData;
  /** Index into `phrase.sentences` this exercise was built from. */
  sentenceIndex: number;
  tokens: Token[];
  /** Indices into the gap list (order of appearance) that are blanked. */
  blanks: number[];
  gaps: Gap[];
  /** Multiple choice options (mc mode only), shuffled, includes the answer. */
  options?: string[];
}
