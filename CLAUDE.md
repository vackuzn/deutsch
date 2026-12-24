# Deutsch-Lernen Assistant

Client-side web app (Vite + TypeScript, no framework) for practicing German. Runs on PC and mobile, deployable as static files.

## Development rules

- **Always use TDD.** For every change to logic (anything in `src/core/`, data validation, exercise generation, answer checking, progress):
  1. Write or extend a failing test in `tests/` first.
  2. Run `npm test` and confirm it fails for the expected reason.
  3. Write the minimal code to make it pass.
  4. Refactor with tests green.
  Bug fixes start with a test that reproduces the bug. Do not write production code without a test that requires it.
- UI modules (`src/ui/`) stay thin: put decisions in `src/core/` so they can be tested; verify UI by running the app.
- Before finishing a task: `npm test`, `npm run validate` and `npm run build` must pass.

## Content

- Sections live in `src/data/sections/` and are registered in `src/data/sections/index.ts`.
- Gap markup in sentences: `[[answer/alt|type|distractor1,distractor2,distractor3]]`, type is `verb | noun | prep`. Verb distractors must use the same conjugated form as the answer.
