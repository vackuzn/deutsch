# Deutsch lernen

Client-side web app for practicing German (PC + mobile, installable as a PWA, works offline).

**Live:** https://vackuzn.github.io/deutsch/

## Sections
- **Nomen-Verb-Verbindungen** – 75 phrases, 375 example sentences

## Exercise modes
- **Gemischt** (main mode) – a round of up to 12 questions: refreshers that are due, phrases in progress, then new ones.
  Difficulty follows the answers (select → type one gap → type two gaps), and missed phrases return once in the same round
- **Auswahl** – choose the right word for a gap (verb, noun or preposition, weighted 40/40/20)
- **Eingabe** – type the missing word (same weights), in about half the questions plus a second random one; on-screen ä ö ü ß buttons, accepts ae/oe/ue/ss with a hint.
  Correct gaps are locked in green and you can keep trying; after 3 wrong attempts you may open one gap (if several are open)
  or see the answer, which counts the question as failed

Progress is stored in the browser (localStorage); in the free modes weak phrases come up more often.

## Progress
Each phrase climbs six steps (`src/core/mastery.ts`). Only the first try counts, and typed answers count only when the phrase is due.

| Step | Status | Requirement |
|---|---|---|
| 0 | Neu | – |
| 1 | Erkannt | selected correctly |
| 2–3 | 1× / 2× getippt | typed correctly; due again after 1, then 3 days |
| 4 | Gemeistert | 3 of the last 4 counted typed answers correct |
| 5 | Aufgefrischt | correct after another 7 days |
| 6 | Gelernt | correct after another 21 days; one last check after 60 |

A miss makes the phrase due the next day. The ⓘ next to the progress bar explains the rules and links the studies behind them.

## Development
```bash
npm install
npm run dev        # local dev server
npm test           # unit + UI smoke tests
npm run validate   # check section data
npm run build      # static build in dist/
```
Pushing to `main` builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## Feedback
Every question has a "Feedback zu dieser Aufgabe" button, and the home screen has "Feedback & Vorschläge"
for general ideas (new questions, new modes). Any language is welcome. Feedback goes to a Cloudflare Worker (`worker/`),
which checks a Turnstile captcha and rate-limits by IP, then opens a GitHub issue labelled `feedback`.
Feedback is queued in localStorage while offline and sent later.

- Client config (public): `.env` → `VITE_FEEDBACK_URL`, `VITE_TURNSTILE_SITE_KEY`
- Worker secrets: `npx wrangler@4 secret put GITHUB_TOKEN -c worker/wrangler.toml` (same for `TURNSTILE_SECRET`)
- Deploy the worker: `npm run worker:deploy`

See `CLAUDE.md` for project rules (TDD) and the gap markup format.
