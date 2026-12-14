# Byggenotat: Kvitteringslæseren

Nat: 2026-12-14. Risikoklasse A. Stak: Vite, React 19, TypeScript strict, Tailwind v4, tesseract.js 7 og `@tesseract.js-data/dan`.

## Kriterier

Alle kriterier er implementeret i koden (alle flag i `src/tool/flags.ts` står på `true`). Enhedstestene (`pnpm test`, 66 tests) er grønne. Jeg har ikke kørt Playwright-acceptancetestene (`tests/acceptance/`) eller et produktionsbuild i pakkeroppen, så kriterierne er ikke verificeret ende til ende her.

| Kriterium | Status |
|---|---|
| T0-1 til T0-6 | implementeret |
| T1-1 til T1-3 | implementeret |
| T2-1 flere billeder i kø | implementeret (`multiple`) |
| T2-2 app og offline | implementeret (`manifest.webmanifest`, `sw.js`, precache via `scripts/offline-assets.mjs`) |

## Åbent punkt: CSP og WebAssembly

`public/_headers` og `META_CSP` i `vite.config.ts` har `script-src 'self'` uden `'wasm-unsafe-eval'` (tjekket i repoet ved pakning). `research.md` og `SPEC.md` beskriver, at tesseract-motoren er WebAssembly og ikke kan køre uden. Builderne må ikke ændre rammefilerne. Hvis orchestratoren ikke har tilføjet direktivet, vil tekstgenkendelse sandsynligvis fejle i produktion (status `fejl`, felterne kan stadig udfyldes i hånden), og T0-2 og T0-3 kan ikke bekræftes. Det bør afgøres og e2e køres mod en server, der sender `_headers`, før udgivelse.

## Beslutninger

- Beløb regnes i hele øre. Moms foreslås som `Math.round(total / 5)`.
- Én worker oprettes ved sideindlæsning og genbruges til hele køen; `workerPath`, `corePath` og `langPath` peger på `/ocr/`, `workerBlobURL: false`.
- OCR-filer kopieres af `scripts/ocr-assets.mjs` til `public/ocr/` (git-ignoreret). Ingen binære filer i repoet.
- Trusted Types: `default`-politik, der kun godkender same-origin-URL'er under `/ocr/` og `/sw.js`. Forhåndsvisning via `data:`-URL.
- CSV-felter, der starter med `=`, `+`, `-`, `@`, tab eller CR, får `'` foran.
- Billeder gemmes aldrig, kun de udtrukne felter og den rå tekst.

## Ikke-mål

Integration med bogføringsprogrammer og varelinjer.

## Licenser

tesseract.js og tesseract.js-core: Apache-2.0. `@tesseract.js-data/dan`: pakken angiver MIT, selve tessdata er Apache-2.0. Projektet: Apache-2.0.
