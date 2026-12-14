# Byggenotat: Kvitteringslæseren

Nat: 2026-12-14. Risikoklasse A. Stak: Vite, React 19, TypeScript strict, Tailwind v4, `tesseract.js-core` 7 og `@tesseract.js-data/dan`.

## Kriterier

Alle kriterier er implementeret i koden (alle flag i `src/tool/flags.ts` står på `true`). Enhedstestene (`pnpm test`, 66 tests) er grønne. Jeg har ikke kørt Playwright-acceptancetestene (`tests/acceptance/`) eller et produktionsbuild i pakkeroppen, så kriterierne er ikke verificeret ende til ende her.

| Kriterium | Status |
|---|---|
| T0-1 til T0-6 | implementeret |
| T1-1 til T1-3 | implementeret |
| T2-1 flere billeder i kø | implementeret (`multiple`) |
| T2-2 app og offline | implementeret (`manifest.webmanifest`, `sw.js`, precache via `scripts/offline-assets.mjs`) |

## CSP og WebAssembly

`public/_headers` tillader WebAssembly via `'wasm-unsafe-eval'`, så OCR-workeren kan starte. Sidens meta-CSP fastholder `script-src 'self'`.

## Beslutninger

- Beløb regnes i hele øre. Moms foreslås som `Math.round(total / 5)`.
- Én worker oprettes ved sideindlæsning og genbruges til hele køen. Workeren indeholder OCR-kernen og henter de danske sprogdata fra `/ocr/`.
- `scripts/ocr-assets.mjs` bygger OCR-filerne i `dist/ocr/` til produktion. Udviklingsserveren bruger `public/ocr/`. Begge mapper er git-ignorerede.
- Trusted Types: `default`-politik, der kun godkender same-origin-URL'erne `/ocr/ocr-worker.js` og `/sw.js`. Forhåndsvisning via `data:`-URL.
- CSV-felter, der starter med `=`, `+`, `-`, `@`, tab eller CR, får `'` foran.
- Billeder gemmes aldrig, kun de udtrukne felter og den rå tekst.

## Ikke-mål

Integration med bogføringsprogrammer og varelinjer.

## Licenser

tesseract.js-core: Apache-2.0. `@tesseract.js-data/dan`: pakken angiver MIT, selve tessdata er Apache-2.0. Projektet: Apache-2.0.
