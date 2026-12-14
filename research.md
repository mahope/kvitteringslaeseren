# Research: Kvitteringslæseren

Grundlag: research-JSON fra `/in/research/1.json` (10 kilder), sammenholdt med opgaven og skabelonens ramme i repoet (`public/_headers`, `vite.config.ts`, README). Påstande om CSP og rammen er tjekket mod filerne i repoet. Påstande om tesseract.js' interne opførsel og npm-pakkernes alder og downloads er **ikke** verificeret her og er markeret med *(verificér)*.

## Konklusion

- **Findes allerede: delvist.** Der findes open source-værktøjer, der laver kvittering til CSV i browseren med Tesseract, men ingen, der er danske (komma som decimaltegn, moms som 20 % af totalen, DD.MM.ÅÅ) og samtidig selvhoster motoren uden CDN. Det tætteste er NavigatorsLab Receipt OCR (MIT).
- **Stak: vite-react-ts-tailwind**, som skabelonen og stakhintet lægger op til, plus `tesseract.js` 7 og `@tesseract.js-data/dan`.
- **Blokerende for orchestratoren:** rammens CSP tillader ikke WebAssembly (se Risiko 1). Det skal afgøres, før builderne går i gang, for builderne må ikke ændre `public/_headers` eller `vite.config.ts`.

## Prior art

| Projekt | Licens | Hvad vi kan bruge | Hvorfor det ikke er nok |
|---|---|---|---|
| [NavigatorsLab Receipt OCR](https://github.com/Kayforkind/NavigatorsLab-Receipt-OCR) | MIT | Hele flowet: alt i browseren, Tesseract WASM selvhostet på samme origin, RFC 4180-CSV | Ikke dansk: punktum-decimal, ingen moms, ingen DD.MM.ÅÅ |
| [private-receipt-scanner](https://github.com/mrabr381/private-receipt-scanner) | ukendt | UI-idé: redigerbar tabel med total, dato, butik og CSV-eksport | Henter tesseract.js fra CDN (strider mod forbuddet). Kun inspiration, ingen kode |
| [noiseparty/ocr-main](https://github.com/noiseparty/ocr-main) | ukendt | Flow og eksport (XLSX/CSV/JSON), ingen analytics | Licens ikke verificeret, så ingen kode |
| [911-parth/receipt-scanner](https://github.com/911-parth/receipt-scanner) | ukendt | Heuristik til butik/dato/total og forbehandling | Mest Python/OpenCV |
| [ScannerV2 (ReceiptLens)](https://github.com/dhecaptain/ScannerV2) | ukendt | Kun sammenligning | Bruger Gemini i skyen; strider mod kravet om ingen netværkskald |

Kun NavigatorsLab har en kendt, permissiv licens. Lån idéer, ikke kode, fra de andre. Skriver vi alt selv (anbefalet, koden er lille), slipper vi for licensspørgsmålet.

## Faglige fakta

- **Moms (T0-4):** På forenklede fakturaer og kassebonner kan momsen angives som 20 % af beløbet inkl. moms, hvilket svarer til 25 % af beløbet ekskl. moms ([Skat, A.B.3.3.1.6](https://info.skat.dk/data.aspx?oid=2068791)). Kriteriets "20 procent af totalen" er altså korrekt og ikke en fejl. Regn i hele øre: `moms = Math.round(totalØre / 5)`.
- **Bogføringsloven:** Et scannet billede kan opfylde kravet om bilag, og der er 5 års opbevaring (§ 10) ([digisense](https://digisense.dk/blog/digitale-kvitteringer-forsta-de-nye-krav-i-bogforingsloven/)). Værktøjet gemmer **ikke** billedet og er ikke et bogføringssystem. Det skal stå tydeligt i UI'et: "Gem selv billedet af kvitteringen; værktøjet gemmer kun de udtrukne felter."

## Teknisk: tesseract.js selvhostet

Kilder: [tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0), [eksempel på selvhosting](https://github.com/orisod/orisod-site/pull/194), [tredjepartsnotits](https://github.com/Tpojka/neleceni/blob/main/THIRD_PARTY_NOTICES.md).

- Standard er jsDelivr for **tre** stier; alle tre skal overskrives: `workerPath`, `corePath` **og** `langPath`. Stakhintet nævner kun langPath og workerPath; uden `corePath` henter workeren core fra CDN, og så falder både forbuddet og CSP'en.
- Core findes i flere varianter (med og uden SIMD, LSTM-only). Workeren vælger selv efter browserens SIMD-understøttelse, så kopiér alle varianter, der kan blive valgt (mindst `tesseract-core-simd-lstm` og `tesseract-core-lstm`, `.js` og `.wasm`), eller peg `corePath` på mappen *(verificér filnavne i den installerede version)*.
- Sprogdata: `@tesseract.js-data/dan` indeholder `dan.traineddata.gz` i en versionsmappe (fx `4.0.0_best_int`) *(verificér stien)*. Brug `gzip: true` (standard) og den LSTM-baserede OEM.
- Brug **én** worker, der oprettes én gang og genbruges til hele køen (T2-1). Fremdrift (T0-2) fås via `logger: m => …` med `m.status` og `m.progress` (0–1); vis status som tekst og en `<progress>`.
- Billeder skal forbehandles i et `<canvas>`: skalér den længste side ned til ca. 2000 px (mobilbilleder er 12+ MP og gør OCR langsom), gråtone, og lad `createImageBitmap` håndtere EXIF-rotation. Giv canvas'et til `worker.recognize`.
- Ingen `SharedArrayBuffer`/COEP i rammen, så det er den ikke-trådede core. Det er fint.

### Kopiering til dist uden binære filer i repoet

`vite.config.ts` er ramme og må ikke ændres, så et Vite-copy-plugin er udelukket. Anbefaling:

1. Et lille Node-script i `src/tool/build/kopier-ocr.mjs`, der kopierer worker, core-varianter og `dan.traineddata.gz` fra `node_modules` til `public/ocr/`.
2. Kald det fra `predev` og `prebuild` i `package.json`. Vite kopierer `public/` til `dist/` af sig selv, og dev-serveren server de samme filer, så dev og build bruger samme stier (`/ocr/...`).
3. Tilføj `public/ocr/` til `.gitignore`, så intet binært bliver committet.
4. Kopiér også licensfilerne (`worker.min.js.LICENSE.txt`, LICENSE for tesseract.js, tesseract.js-core og sprogdata) med til `dist/ocr/`, og skriv en kort `THIRD_PARTY_NOTICES` med: tesseract.js og core er Apache-2.0; `@tesseract.js-data/*` angiver MIT i package.json, mens selve tessdata er Apache-2.0.

Orchestratoren bør bekræfte, at det er i orden at ændre `scripts` og `.gitignore` (de står ikke på listen over rammefiler). Buildet skal fortsat være deterministisk, så release-attestationen holder; en ren filkopi er det.

## Risici

### Risiko 1 (blokerende): CSP'en blokerer WebAssembly

`public/_headers` og meta-CSP'en i `vite.config.ts` har `script-src 'self'` uden `'wasm-unsafe-eval'`. Chrome, Firefox og Safari nægter så at kompilere WebAssembly, og tesseract.js-core er WebAssembly. Dedikerede workers får CSP fra deres eget svar, og `_headers` gælder for `/*`, så workeren rammes også.

- Builderne må ikke ændre nogen af filerne. **Orchestratoren skal vælge:** enten tilføjes `'wasm-unsafe-eval'` til `script-src` i både `_headers` og `META_CSP` for denne nat (det tillader kun wasm-kompilering, ikke `eval` af JS), eller også kan opgaven ikke løses som beskrevet.
- Fejlen viser sig **ikke** i `vite dev` og måske ikke i `vite preview`, for meta-CSP'en gælder kun dokumentet og ikke workeren, og preview sender ikke `_headers`. e2e skal derfor køre mod en server, der sender headerne fra `_headers`, ellers består testen og værktøjet fejler i produktion.

### Risiko 2: Trusted Types og blob-workers

- `require-trusted-types-for 'script'` gør `new Worker(url)`, `importScripts(url)` og `navigator.serviceWorker.register(url)` til sinks, der kræver `TrustedScriptURL`. tesseract.js sender almindelige strenge.
- Løsning: opret en `default`-policy i hovedtråden, der kun godkender same-origin-URL'er under `/ocr/` (og `/sw.js`). Workeren har sin egen CSP, så den skal også have en policy, før den kalder `importScripts` for core. Det kan gøres med en lille egen worker-fil (`/ocr/ocr-worker.js`), der først opretter policyen og så kalder `importScripts('/ocr/worker.min.js')`. Peg `workerPath` på den *(verificér, at tesseract.js 7 tillader det)*.
- Sæt `workerBlobURL: false`. Ellers pakker tesseract.js workeren i en `blob:`-URL, som `script-src 'self'` afviser.

### Risiko 3: Forhåndsvisning og `blob:`

`img-src 'self' data:` tillader ikke `blob:`, så `URL.createObjectURL(file)` i en `<img>` virker ikke (T0-1). Brug `FileReader.readAsDataURL` eller tegn billedet i et `<canvas>` (det bruges alligevel til forbehandling). Gem ikke billedet i localStorage.

### Risiko 4: Kamera og Permissions-Policy

`Permissions-Policy: camera=()` blokerer `getUserMedia`. Brug i stedet `<input type="file" accept="image/*" capture="environment">`. Den åbner telefonens kamera-app via filvælgeren og er ikke omfattet af policyen. Tilføj en almindelig filvælger uden `capture`, så computere også kan vælge filer, og `multiple` til T2-1.

### Risiko 5: "Ingen netværkskald efter første indlæsning"

Sprogdata og core hentes fra eget domæne, men hvis det først sker ved første genkendelse, er det et netværkskald efter første indlæsning. Begynd at oprette workeren (og dermed hente core og sprogdata) ved sideindlæsning. Med T2-2 skal service workeren precache `/ocr/*`, så alt virker offline. e2e bør tjekke, at der efter indlæsning ikke er nogen requests ud over `/ocr/*` og app-assets, og **ingen** requests til andre origins.

### Risiko 6: Lockfil-gaten

Krav til nye afhængigheder: over 90 dage gammel, over 10.000 downloads om ugen, kendt licens, ingen install-scripts. *(Verificér)* at den pinnede `tesseract.js` 7.x er over 90 dage gammel, og især at `@tesseract.js-data/dan` har over 10.000 ugentlige downloads; en enkelt sprogpakke kan ligge under grænsen. Dumper den, er reserven at hente `dan.traineddata` fra tessdata-repoet ved build, men det er en ekstern ressource i buildet og skal godkendes af orchestratoren. tesseract.js har tidligere haft `postinstall`; installation er allerede slået fra i `.npmrc`, så tjek, at intet afhænger af den.

### Risiko 7: PWA i en låst ramme (T2-2)

`index.html` er ramme, så `<link rel="manifest">` kan ikke stå i HTML'en. Den kan indsættes fra `src/tool` ved opstart (`document.head.append`); Chromium læser et manifest, der er tilføjet dynamisk *(verificér installérbarhed i Lighthouse/DevTools)*. `manifest.webmanifest`, ikoner (SVG, ikke binære) og `sw.js` lægges i `public/`. Det er T2, så det må gerne droppes, hvis det koster for meget.

## Tolkning af dansk tekst

Læg al tolkning i rene funktioner (`src/tool/parse.ts`) med enhedstests på tekststrenge. Det er her, kvaliteten afgøres, og det kræver ingen billeder i repoet.

**Beløb** (T0-4):
- Mønster: `-?\d{1,3}(?:[.\s]\d{3})*,\d{2}` og `-?\d+,\d{2}`. `1.234,50` giver 123450 øre.
- OCR læser ofte komma som punktum. Et tal med præcis to cifre efter et sidste punktum og intet komma (`123.50`) tolkes som decimaltal. `1.234` (tre cifre) er tusinder.
- Ret typiske OCR-fejl kun inde i tal: `O`/`o` til `0`, `l`/`I` til `1`, `S` til `5`, og fjern mellemrum før komma (`123 ,50`).
- Regn altid i hele øre (heltal), aldrig i kommatal.

**Total**, i prioriteret rækkefølge efter nøgleord på samme linje: `AT BETALE`, `TOTAL` (ikke `SUBTOTAL`), `I ALT`, `BELØB`, `SUM`, `DANKORT`/`KORT`/`MOBILEPAY`. Uden nøgleord: det største beløb på bonen. Ignorér linjer med `BYTTEPENGE`, `RETUR`, `KONTANT` og `RABAT`.

**Moms:** linjer med `MOMS` (`Heraf moms`, `Moms udgør`, `25% moms`). Tag beløbet på linjen; ignorér `25` i `25%`. Står der ingen moms, foreslås `round(total / 5)`, og feltet markeres "foreslået". Advar, hvis den læste moms afviger mere end et par øre fra 20 % (bonen kan indeholde momsfrie varer, så det er en advarsel, ikke en rettelse).

**Dato:**
- Mønstre: `DD.MM.ÅÅÅÅ`, `DD-MM-ÅÅ`, `DD/MM/ÅÅÅÅ`, `DD.MM.ÅÅ`, ISO `ÅÅÅÅ-MM-DD` og gerne `14. dec. 2026`/`14 december 2026` med danske månedsnavne.
- Tocifret år betyder 20ÅÅ. Validér med en rigtig kalender (ingen 31.02). Ved flere datoer tages den første gyldige, der ikke ligger i fremtiden.
- Gem som ISO `ÅÅÅÅ-MM-DD`, men vis dansk i UI'et. Datoen bruges også til månedsfilteret (T1-1).

**Butik:** første linje i toppen med mindst tre bogstaver, der ikke er en dato, adresse (postnummer `\d{4} [A-ZÆØÅ]`), telefonnummer, `CVR`/`SE-nr` eller `KVITTERING`/`BON`. Det er den svageste heuristik, så feltet skal være let at rette.

Alle fire felter kan rettes (T0-3). Brug `inputmode="decimal"` til beløb og `type="date"` til dato.

## CSV (T0-6)

- Start med BOM `\uFEFF` (bytes `EF BB BF`), skilletegn `;`, linjeskift `\r\n` og overskriften `dato;butik;beløb;moms`.
- Beløb med komma som decimaltegn og uden tusindtalsseparator (`1234,50`), så dansk Excel læser dem som tal. Dato som `ÅÅÅÅ-MM-DD`, som både dansk Excel og bogføringsprogrammer forstår.
- Felter med `;`, `"`, CR eller LF sættes i `"…"`, og `"` fordobles (RFC 4180).
- **CSV-injektion:** butiksnavnet kommer fra OCR. Tekstfelter, der starter med `=`, `+`, `-`, `@`, tab eller CR, får `'` foran. Beløbsfelterne skal ikke have det.
- Hent filen via `Blob` og et `<a download>`. Det er en lokal download og ikke et netværkskald. Tjek, at `blob:`-URL'en til download ikke rammes af CSP'en (navigation og download er ikke `img-src`), ellers brug en `data:`-URL.
- Filnavnet indeholder måneden, når der er filtreret: `kvitteringer-2026-12.csv`.

## Lagring (T0-5, T1)

- `localStorage` under én nøgle med versionsfelt, fx `{v:1, kvitteringer:[{id, dato, butik, beloebOere, momsOere, momsForeslaaet, raaTekst, oprettet}]}`. Ingen cookies.
- Gem ikke billeder: de sprænger kvoten (cirka 5 MB), og det er fint, at de ikke bliver gemt. Den rå tekst gemmes til T1-3 (`<details>`).
- Håndtér `QuotaExceededError` og ødelagt JSON uden at miste resten af listen.
- T1-1: månedsfilter ud fra `dato`, med summen af beløb og moms. T1-2: slet én med fortryd eller bekræftelse; "Ryd alle" kræver en bekræftelse (en dialog i siden; `window.confirm` er tilladt, men grim).

## Test uden binære filer

- Enhedstests (Vitest) for parseren med 10 til 15 realistiske danske bon-tekster, også med OCR-fejl (Netto, Rema, tankstation, café). De dækker størstedelen af T0-3 og T0-4.
- CSV-tests: BOM, `;`, citering, injektion og komma i beløb.
- e2e: generér kvitteringsbilledet i testen. Tegn teksten på et canvas i Playwright, lav en PNG-buffer, og giv den til `setInputFiles`. Så kører den rigtige tesseract mod et kendt billede uden binære filer i repoet. Afbryd alle requests til andre origins, og lad testen fejle, hvis der kommer nogen.
- Mindst én e2e skal køre med CSP-headerne fra `_headers` (Risiko 1 og 2).

## Kilder

1. https://github.com/Kayforkind/NavigatorsLab-Receipt-OCR (MIT)
2. https://github.com/mrabr381/private-receipt-scanner (ukendt licens)
3. https://github.com/noiseparty/ocr-main (ukendt licens)
4. https://github.com/911-parth/receipt-scanner (ukendt licens)
5. https://github.com/dhecaptain/ScannerV2 (ukendt licens)
6. https://github.com/naptha/tesseract.js (Apache-2.0)
7. https://github.com/orisod/orisod-site/pull/194
8. https://github.com/Tpojka/neleceni/blob/main/THIRD_PARTY_NOTICES.md
9. https://info.skat.dk/data.aspx?oid=2068791
10. https://digisense.dk/blog/digitale-kvitteringer-forsta-de-nye-krav-i-bogforingsloven/
