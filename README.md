# Deutsch lernen

Client-side web app for practicing German (PC + mobile, installable as a PWA, works offline).

**Live:** https://vackuzn.github.io/deutsch/

## Sections
- **Nomen-Verb-Verbindungen** – 75 phrases, 375 example sentences

## Exercise modes
- **Auswahl** – choose the right word for a gap (verb, noun or preposition)
- **Eingabe** – type the missing word(s); on-screen ä ö ü ß buttons, accepts ae/oe/ue/ss with a hint

Progress is stored in the browser (localStorage); weak phrases come up more often.

## Development
```bash
npm install
npm run dev        # local dev server
npm test           # unit + UI smoke tests
npm run validate   # check section data
npm run build      # static build in dist/
```
Pushing to `main` builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`).

See `CLAUDE.md` for project rules (TDD) and the gap markup format.
