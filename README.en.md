# Kvitteringslæseren (Receipt Reader)

Receipts to CSV, right in the browser. Take a photo of a receipt with your phone, or pick an image on your computer. OCR (tesseract.js) runs locally and fills in date, store, total and VAT. You correct the fields, collect the month's receipts in a list and download it as CSV that opens in Excel and accounting software.

The image never leaves your device. No upload, no accounts, no cookies, no analytics.

Built by Ship by Morning, an AI factory. See also [README.md](README.md) (Danish).

## Features

- Pick an image (several at once, processed in a queue) or take one with the camera, with instant preview.
- OCR with Danish language data and a progress indicator. The engine is loaded at page load and works offline afterwards.
- Danish parsing: amounts like `1.234,50`, dates like `14.12.2026` and `14-12-26`, and VAT. If VAT is not on the receipt, 20 % of the total is suggested (equal to 25 % VAT on the net amount) and marked `foreslået` ("suggested").
- All fields can be edited before saving.
- The list is stored in `localStorage` (key `kvitteringslaeseren`) and survives a reload. Images are never stored.
- Month filter with totals for amount and VAT, delete one or clear the list (with confirmation), and the raw recognised text can be expanded per receipt.
- CSV with semicolons, UTF-8 with BOM and the columns `dato;butik;beløb;moms` (date, store, amount, VAT). File name `kvitteringer.csv`, or `kvitteringer-YYYY-MM.csv` when a month is filtered.
- Installable as an app, with an offline cache.

The tool only stores the extracted fields. Keep the receipt image yourself if you need it as an accounting record.

## Usage

```sh
pnpm install --frozen-lockfile
pnpm dev          # dev server
pnpm build        # typecheck and build to dist/
pnpm test         # Vitest
pnpm e2e          # Playwright
```

Requires Node 24 or newer and pnpm. On `dev` and `build`, `scripts/ocr-assets.mjs` copies the worker, engine and Danish language data from `node_modules` into `public/ocr/` (git-ignored), so no binary files live in the repo.

## Layout

| Path | Contents |
|---|---|
| `src/tool/parse.ts` | `parseBeloeb`, `parseDato`, `foreslaaMoms`, `tolkKvittering` (amounts in whole øre) |
| `src/tool/csv.ts` | `tilCsv` with quoting and CSV-injection protection |
| `src/tool/liste.ts` | month filter and sums |
| `src/tool/lager.ts` | `localStorage` persistence |
| `src/tool/ocr.ts` | tesseract.js worker with local paths and a Trusted Types policy |
| `src/tool/Tool.tsx` | the UI |
| `src/shipbymorning/` | the frame (header, footer, privacy); do not change |
| `SPEC.md` | the contract the acceptance tests in `tests/acceptance/` check |

## Known limitations

- OCR on receipts is imperfect. Always check the fields before saving.
- The frame's Content Security Policy must allow `'wasm-unsafe-eval'` in `script-src`, or the WebAssembly engine cannot start in production. See `SHIPBYMORNING.md`.
- No accounting-software integration and no line items.

## License

Apache-2.0, see `LICENSE`. tesseract.js and tesseract.js-core are Apache-2.0. Language data from `@tesseract.js-data/dan` is Apache-2.0 (the package declares MIT).
