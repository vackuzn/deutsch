import { SECTIONS } from '../src/data/sections';
import { validateSection } from '../src/core/validate';

let failed = false;
for (const section of SECTIONS) {
  const errors = validateSection(section);
  const sentences = section.phrases.reduce((n, p) => n + p.sentences.length, 0);
  console.log(`${section.title}: ${section.phrases.length} phrases, ${sentences} sentences, ${errors.length} problems`);
  for (const e of errors) console.log('  - ' + e);
  if (errors.length) failed = true;
}
process.exit(failed ? 1 : 0);
