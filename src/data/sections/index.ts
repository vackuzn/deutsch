import type { SectionData } from '../../core/types';
import nvv from './nvv';

/** All learning sections. Register new sections here. */
export const SECTIONS: SectionData[] = [nvv];

export function getSection(id: string): SectionData | undefined {
  return SECTIONS.find((s) => s.id === id);
}
