# Kvitteringslæseren

Kvitteringer til CSV direkte i browseren. Tag et billede af en kvittering med mobilen, eller vælg et billede fra computeren. Tekstgenkendelse (tesseract.js) kører lokalt og udfylder dato, butik, totalbeløb og moms. Du retter felterne, samler månedens kvitteringer i en liste og henter den som CSV, der kan åbnes i Excel og bogføringsprogrammer.

Billedet forlader aldrig enheden. Der er ingen upload, ingen konti, ingen cookies og ingen analytics.

Bygget af Ship by Morning, en AI-fabrik. Se også [README.en.md](README.en.md).

## Funktioner

- Vælg billede (flere ad gangen, behandles i kø) eller tag billede med kameraet, med straks-forhåndsvisning.
- Tekstgenkendelse med dansk sprogdata og fremdriftsvisning. Motoren hentes ved sideindlæsning, og derefter virker den uden netværk.
- Dansk tolkning: beløb som `1.234,50`, datoer som `14.12.2026` og `14-12-26`, og moms. Står momsen ikke på bonnen, foreslås 20 % af totalen (svarer til 25 % moms af beløbet ekskl. moms) og markeres `foreslået`.
- Alle felter kan rettes før gemning.
- Listen gemmes i `localStorage` (nøgle `kvitteringslaeseren`) og overlever genindlæsning. Billeder gemmes aldrig.
- Månedsfilter med sum af beløb og moms, slet én eller ryd listen (med bekræftelse), og foldbar rå tekst ved hver kvittering.
- CSV med semikolon, UTF-8 med BOM og kolonnerne `dato;butik;beløb;moms`. Filnavn `kvitteringer.csv`, eller `kvitteringer-ÅÅÅÅ-MM.csv` med månedsfilter.
- Installérbar som app, med offline-cache.

Værktøjet gemmer kun de udtrukne felter. Gem selv billedet af kvitteringen, hvis du skal opfylde bogføringslovens krav om bilag.

## Brug

```sh
pnpm install --frozen-lockfile
pnpm dev          # udviklingsserver
pnpm build        # typecheck og build til dist/
pnpm test         # Vitest
pnpm e2e          # Playwright
```

Kræver Node 24 eller nyere og pnpm. Ved `dev` og `build` kopierer `scripts/ocr-assets.mjs` worker, motor og dansk sprogdata fra `node_modules` til `public/ocr/` (git-ignoreret), så der ikke ligger binære filer i repoet.

## Opbygning

| Sti | Indhold |
|---|---|
| `src/tool/parse.ts` | `parseBeloeb`, `parseDato`, `foreslaaMoms`, `tolkKvittering` (beløb i hele øre) |
| `src/tool/csv.ts` | `tilCsv` med citering og beskyttelse mod CSV-injektion |
| `src/tool/liste.ts` | månedsfilter og summer |
| `src/tool/lager.ts` | lagring i `localStorage` |
| `src/tool/ocr.ts` | tesseract.js-worker med lokale stier og Trusted Types-politik |
| `src/tool/Tool.tsx` | brugerfladen |
| `src/shipbymorning/` | rammen (header, skifteseddel, privatliv), må ikke ændres |
| `SPEC.md` | kontrakten acceptancetestene i `tests/acceptance/` tester mod |

## Kendte begrænsninger

- OCR af kvitteringer er ikke perfekt. Tjek altid felterne, før du gemmer.
- Rammens indholdspolitik (CSP) skal tillade `'wasm-unsafe-eval'` i `script-src`, ellers kan WebAssembly-motoren ikke starte i produktion. Se `SHIPBYMORNING.md`.
- Ingen integration med bogføringsprogrammer og ingen varelinjer.

## Licens

Apache-2.0, se `LICENSE`. tesseract.js og tesseract.js-core er Apache-2.0. Sprogdata fra `@tesseract.js-data/dan` er Apache-2.0 (pakken angiver MIT).
