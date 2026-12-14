# SPEC: Kvitteringslæseren

Kvitteringer til CSV direkte i browseren. Brugeren vælger eller fotograferer en kvittering, tesseract.js læser teksten lokalt, og dato, butik, totalbeløb og moms udfyldes i felter, der kan rettes. Kvitteringerne samles i en liste i `localStorage` og hentes som CSV.

Acceptancetestene i `tests/acceptance/` er låst efter F2. Denne fil er kontrakten, de tester mod: modulnavne, funktioner, tekster i UI'et og lagringsformatet. Afvig ikke fra navnene herunder.

## 0. Forudsætninger og forbud

- Alt kører i browseren. Ingen upload, ingen requests til andre origins, ingen cookies, ingen analytics, ingen konti.
- tesseract.js 7 og `@tesseract.js-data/dan` kopieres fra `node_modules` til `dist/` ved build (fx via `public/ocr/`, der er git-ignoreret). `workerPath`, `corePath` **og** `langPath` peger alle på eget domæne (`/ocr/...`). `workerBlobURL: false`. Ingen binære filer i repoet.
- **Efter første indlæsning: ingen netværkskald.** Workeren oprettes, og core og sprogdata hentes, ved sideindlæsning, ikke ved første billede. Når motoren er klar, kan siden gå offline og stadig genkende tekst.
- **Blokerende for orchestratoren (fra research.md, risiko 1):** rammens CSP (`script-src 'self'`) forbyder WebAssembly. Uden `'wasm-unsafe-eval'` i `script-src` i både `public/_headers` og `META_CSP` i `vite.config.ts` kan tesseract ikke køre, og T0-2 og T0-3 kan ikke blive grønne. Builderne må ikke ændre de filer.
- Trusted Types (`require-trusted-types-for 'script'`): builderen skal oprette en `default`-policy, der kun godkender same-origin-URL'er under `/ocr/` (og `/sw.js` for T2-2). Forhåndsvisning via `data:`-URL (ikke `blob:`, som `img-src` ikke tillader).
- Danske og engelske tekster efter `useLang()`. Testene kører på dansk (standard), så de danske tekster nedenfor er bindende ordret. Engelske tekster er frie.

## 1. Datamodel

Beløb regnes **altid i hele øre** (heltal). Datoer gemmes som ISO `ÅÅÅÅ-MM-DD`.

```ts
interface Kvittering {
  id: string;             // unik, fx crypto.randomUUID()
  dato: string;           // 'ÅÅÅÅ-MM-DD'
  butik: string;
  beloebOere: number;     // totalbeløb inkl. moms, i øre
  momsOere: number;       // i øre
  momsForeslaaet: boolean;// true, hvis momsen er foreslået som 20 % af totalen
  raaTekst: string;       // den genkendte tekst (T1-3)
  oprettet: number;       // Date.now() ved gem
}
```

### Lagring (kontrakt, testene læser og skriver den)

`localStorage`-nøgle **`kvitteringslaeseren`** med JSON:

```json
{ "v": 1, "kvitteringer": [ /* Kvittering[] */ ] }
```

- Ødelagt JSON eller ukendt `v` giver en tom liste (og ingen fejl i konsollen, der stopper appen).
- Billeder gemmes aldrig. `QuotaExceededError` vises som fejltekst; listen i hukommelsen bevares.
- Intet andet skrives i `localStorage`, `sessionStorage` eller cookies, før brugeren gemmer en kvittering.

## 2. Rene moduler (Vitest tester dem i miljø `node`)

### `src/tool/parse.ts`

```ts
export function parseBeloeb(tekst: string): number | null;
export function parseDato(tekst: string): string | null;
export function foreslaaMoms(totalOere: number): number;
export function tolkKvittering(tekst: string, idag?: string): Tolkning;

export interface Tolkning {
  dato: string | null;        // ISO
  butik: string | null;
  beloebOere: number | null;
  momsOere: number | null;
  momsForeslaaet: boolean;
}
```

**`parseBeloeb`** tolker ét beløb (trimmet streng) dansk og returnerer øre, ellers `null`:

| Input | Output |
|---|---|
| `1.234,50` | 123450 |
| `1234,50` | 123450 |
| `1 234,50` | 123450 |
| `125,00` | 12500 |
| `0,29` | 29 (ingen kommatalsfejl) |
| `125` | 12500 (heltal = kroner, til brugerens indtastning) |
| `1.234` | 123400 (punktum + tre cifre er tusinder) |
| `123.50` | 12350 (OCR læser komma som punktum: præcis to cifre efter sidste punktum og intet komma) |
| `-12,50` | -1250 |
| `''`, `abc` | null |

**`parseDato`** finder den første gyldige dato i strengen og returnerer ISO. Formater: `DD.MM.ÅÅÅÅ`, `DD.MM.ÅÅ`, `DD-MM-ÅÅÅÅ`, `DD-MM-ÅÅ`, `DD/MM/ÅÅÅÅ`, `DD/MM/ÅÅ`, `ÅÅÅÅ-MM-DD`; dag og måned må være ét ciffer. Datoen må ikke stå inde i et længere tal (intet ciffer lige før eller efter den), så `31.02.2026` ikke læses som `1.02.2026`. Tocifret år er 20ÅÅ. Datoen valideres mod kalenderen (ingen 31.02; 29.02 kun i skudår). Klokkeslæt efter datoen ignoreres. `parseDato` afviser ikke fremtidige datoer.

**`foreslaaMoms(totalOere)`** = `Math.round(totalOere / 5)`. Det er 20 % af beløbet inkl. moms = 25 % moms af beløbet ekskl. moms (Skat, A.B.3.3.1.6).

**`tolkKvittering(tekst, idag)`** (`idag` er ISO, standard dagens dato):

- **Beløbsfund på en linje**: `-?\d{1,3}(?:[.\s]\d{3})*,\d{2}` og `-?\d+,\d{2}` (samt OCR-varianten `\d+\.\d{2}` når linjen ikke indeholder en dato). Procenter som `25%` er ikke beløb.
- **Total**: sidste beløb på den første linje (i denne prioritet) med nøgleordet `AT BETALE`, `TOTAL` (som helt ord, **ikke** `SUBTOTAL`), `I ALT`, `BELØB`, `SUM`, `DANKORT`/`KORT`/`MOBILEPAY`. Uden nøgleord: det største beløb. Linjer med `BYTTEPENGE`, `RETUR`, `KONTANT`, `RABAT` eller `MOMS` er aldrig total. Store/små bogstaver er ligegyldige.
- **Moms**: beløbet på en linje, der indeholder `MOMS`. Findes den, er `momsForeslaaet = false`. Ellers, hvis der er en total, `momsOere = foreslaaMoms(total)` og `momsForeslaaet = true`. Uden total og uden moms: `momsOere = null`, `momsForeslaaet = false`.
- **Dato**: den første gyldige dato (efter `parseDato`), der ikke ligger efter `idag`.
- **Butik**: den første ikke-tomme linje fra toppen med mindst tre bogstaver, som ikke er en dato, en adresse (postnummer `\d{4} [A-ZÆØÅ]`), et telefonnummer (`tlf`/`telefon`), `CVR`/`SE-nr` eller ordet `KVITTERING`/`BON` alene. Trimmet.

### `src/tool/csv.ts`

```ts
export function tilCsv(rækker: ReadonlyArray<{ dato: string; butik: string; beloebOere: number; momsOere: number }>): string;
```

- Starter med BOM `\uFEFF` (bytes `EF BB BF`). Skilletegn `;`. **Hver** linje, også den sidste, slutter med `\r\n`.
- Første linje: `dato;butik;beløb;moms`.
- Rækker i den rækkefølge, de gives. Dato som ISO. Beløb og moms med komma, to decimaler, uden tusindtalsseparator og uden `kr`: `123450` → `1234,50`, `95` → `0,95`, `-1250` → `-12,50`.
- Tekstfelter med `;`, `"`, CR eller LF sættes i `"…"`, og `"` fordobles.
- CSV-injektion: et tekstfelt, der starter med `=`, `+`, `-`, `@`, tab eller CR, får `'` foran (før en eventuel citering). Beløbsfelter får det ikke.

### `src/tool/liste.ts`

```ts
export function filtrerMaaned<T extends { dato: string }>(liste: readonly T[], maaned: string): T[]; // maaned 'ÅÅÅÅ-MM'; '' = alle; bevarer rækkefølgen
export function summer(liste: ReadonlyArray<{ beloebOere: number; momsOere: number }>): { beloebOere: number; momsOere: number };
export function maaneder(liste: ReadonlyArray<{ dato: string }>): string[]; // unikke 'ÅÅÅÅ-MM', nyeste først
```

### `src/tool/flags.ts`

```ts
export const flags = {
  T1_1_maanedsfilter: true,
  T1_2_slet: true,
  T1_3_raaTekst: true,
  T2_1_koe: true,
  T2_2_pwa: true,
} as const;
```

Et flag sættes til `false`, hvis funktionen ikke bliver færdig i nat; UI'et skjuler den så. Acceptancetestene for T1 forventer flaget `true`.

## 3. UI-kontrakt (Playwright bruger disse navne)

| Element | Krav |
|---|---|
| Filvælger | `<input type="file" accept="image/*">` med label **`Vælg billede`** (må være visuelt en knap) |
| Kamera | `<input type="file" accept="image/*" capture="environment">` med label **`Tag billede`** |
| Forhåndsvisning | `<img alt="Forhåndsvisning af kvitteringen">` med `data:`-URL |
| Motorstatus | ét element `data-testid="ocr-status"` med `data-state` = `indlaeser` \| `klar` \| `genkender` \| `faerdig` \| `fejl`, og synlig tekst |
| Fremdrift | `<progress>` (eller `role="progressbar"`) med tilgængeligt navn **`Tekstgenkendelse`** |
| Redigeringsform | `<form aria-label="Kvittering">` med felterne nedenfor |
| Felter | labels **`Dato`** (`type="date"`), **`Butik`**, **`Beløb`** (`inputmode="decimal"`), **`Moms`** (`inputmode="decimal"`) |
| Gem | knap **`Gem kvittering`** i formen |
| Liste | `<ul aria-label="Kvitteringer">` med ét `<li>` pr. kvittering |
| Månedsfilter (T1-1) | `<select>` med label **`Måned`**; option `value=""` = alle måneder (standard), ellers `value="ÅÅÅÅ-MM"` |
| Månedssum (T1-1) | element `data-testid="maanedssum"` med summen af beløb og moms for det viste |
| Slet (T1-2) | knap i hvert `<li>` med tilgængeligt navn, der starter med **`Slet`** |
| Ryd (T1-2) | knap **`Ryd listen`** |
| Bekræftelse (T1-2) | `<dialog>` åbnet med `showModal()` med knapperne **`Bekræft`** og **`Annullér`** |
| Rå tekst (T1-3) | `<details>` i hvert `<li>` med `<summary>` **`Genkendt tekst`** |
| CSV | knap **`Hent CSV`** |

Visning: beløb i listen og summen formateres som `Intl.NumberFormat('da-DK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })` (fx `1.234,50`). Datoer i listen vises som `DD.MM.ÅÅÅÅ` med foranstillede nuller (`05.12.2026`). Beløb i felterne vises med komma og to decimaler uden tusindtalsseparator (`1234,50`). Listen sorteres med nyeste dato først.

Statusforløb: `indlaeser` ved sideindlæsning → `klar`, når worker, core og sprogdata er hentet → `genkender` under genkendelse → `faerdig` eller `fejl`. Fremdriften står på 100 % og bliver synlig efter `faerdig`, indtil næste billede vælges eller kvitteringen gemmes. Statusteksten er fx `Indlæser tekstgenkendelse …`, `Klar`, `Genkender tekst … 42 %`, `Tekstgenkendelse færdig`, `Tekstgenkendelse fejlede`. Redigeringsformen vises efter både `faerdig` og `fejl` (ved fejl med tomme felter), så brugeren altid kan taste selv.

## 4. Kriterier

### T0-1: Vælg eller tag et billede og se forhåndsvisning med det samme

- **Given** siden er indlæst
- **When** brugeren vælger et billede i `Vælg billede` (eller tager et med `Tag billede`)
- **Then** vises billedet som `Forhåndsvisning af kvitteringen` straks, før genkendelsen er færdig
- **And** der findes et kamera-input med `capture="environment"` og `accept="image/*"`

### T0-2: Tekstgenkendelse i browseren uden netværkskald, med fremdrift

- **Given** siden er indlæst, og `ocr-status` står på `klar`
- **When** siden går offline, og brugeren vælger et billede
- **Then** går status gennem `genkender` med en synlig `Tekstgenkendelse`-fremdrift og ender i `faerdig`
- **And** der er ikke sendt nogen request til en anden origin, og ingen request med anden metode end `GET`, på noget tidspunkt

### T0-3: Felterne udfyldes ud fra teksten og kan rettes

- **Given** et billede af en kvittering med `NETTO`, `05.12.2026`, `TOTAL 94,90` og `Heraf moms 25% 18,98`
- **When** genkendelsen er færdig
- **Then** står `Dato` = `2026-12-05`, `Butik` = `NETTO`, `Beløb` = `94,90` og `Moms` = `18,98`
- **And** brugeren kan rette `Butik`, og den rettede værdi gemmes i listen
- (Vitest: `tolkKvittering` på realistiske danske bon-tekster)

### T0-4: Dansk beløbstolkning og foreslået moms

- **Given** en kvittering uden momslinje
- **When** totalen er `1.234,50`
- **Then** foreslås `Moms` = `246,90` (`Math.round(123450 / 5) = 24690`), og ordet `foreslået` står ved feltet
- **And** retter brugeren `Beløb`, mens momsen stadig er foreslået (ikke rettet af brugeren), følger forslaget med
- (Vitest: `parseBeloeb`, `foreslaaMoms`, `tolkKvittering`)

### T0-5: Listen overlever genindlæsning

- **Given** en udfyldt redigeringsform
- **When** brugeren klikker `Gem kvittering` og genindlæser siden
- **Then** står kvitteringen stadig i `Kvitteringer`, og den ligger i `localStorage['kvitteringslaeseren']` i formatet fra afsnit 1
- **And** der er ingen cookies

### T0-6: CSV med semikolon, UTF-8 med BOM og kolonnerne dato, butik, beløb, moms

- **Given** en liste med kvitteringer
- **When** brugeren klikker `Hent CSV`
- **Then** hentes en `.csv`-fil, der starter med bytes `EF BB BF`, har overskriften `dato;butik;beløb;moms` og én række pr. viste kvittering sorteret med ældste dato først, formateret som `tilCsv`
- (Vitest: `tilCsv` med citering, injektion og negative beløb)

### T1-1: Månedsfilter med sum (flag `T1_1_maanedsfilter`)

- **Given** kvitteringer i november og december 2026
- **When** brugeren vælger `2026-12` i `Måned`
- **Then** viser listen kun decemberkvitteringerne, og `maanedssum` viser summen af deres beløb og moms
- **And** `Hent CSV` henter kun de viste, med filnavnet `kvitteringer-2026-12.csv` (uden filter `kvitteringer.csv`)

### T1-2: Slet én eller ryd alle med bekræftelse (flag `T1_2_slet`)

- **Given** to gemte kvitteringer
- **When** brugeren klikker `Slet…` og så `Annullér`
- **Then** er begge der stadig
- **When** brugeren klikker `Slet…` og så `Bekræft`
- **Then** er én tilbage, også efter genindlæsning
- **When** brugeren klikker `Ryd listen` og så `Bekræft`
- **Then** er listen tom, også efter genindlæsning

### T1-3: Rå tekst kan foldes ud (flag `T1_3_raaTekst`)

- **Given** en gemt kvittering med `raaTekst`
- **When** brugeren klikker `Genkendt tekst` ved kvitteringen
- **Then** vises den rå tekst; før klikket er den skjult

### T2-1: Flere billeder i kø (flag `T2_1_koe`)

`Vælg billede` har `multiple`. Billederne behandles ét ad gangen med samme worker; formen viser ét billede ad gangen, og `Gem kvittering` går videre til næste. Køens længde vises.

### T2-2: Installérbar app (flag `T2_2_pwa`)

`manifest.webmanifest` med SVG-ikoner og `sw.js` i `public/`, der precacher app-assets og `/ocr/*`. Manifest-linket indsættes fra `src/tool` (index.html er ramme).

## 5. Ikke-mål

Integration med bogføringsprogrammer. Varelinjer. Gemning af billeder (UI'et siger: "Gem selv billedet af kvitteringen; værktøjet gemmer kun de udtrukne felter.").
