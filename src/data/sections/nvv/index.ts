import type { PhraseData, SectionData } from '../../../core/types';
import part1 from './part1.json';
import part2 from './part2.json';
import part3 from './part3.json';

const nvv: SectionData = {
  id: 'nvv',
  title: 'Nomen-Verb-Verbindungen',
  description: 'Feste Verbindungen aus Nomen und Verb, z. B. „zur Sprache bringen“.',
  phrases: [...part1, ...part2, ...part3] as PhraseData[],
};

export default nvv;
