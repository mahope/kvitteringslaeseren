import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const core = require.resolve('tesseract.js-core/tesseract-core-lstm.js');
const wasm = require.resolve('tesseract.js-core/tesseract-core-lstm.wasm');
const dan = dirname(require.resolve('@tesseract.js-data/dan'));
const [kerne, wasmBytes, bootstrap] = await Promise.all([
  readFile(core, 'utf8'),
  readFile(wasm),
  readFile('src/tool/worker/bootstrap.js', 'utf8'),
]);

// Den komprimerede WASM følger workeren, så opstarten ikke kræver en ekstra hentning.
const komprimeretWasm = gzipSync(wasmBytes, { level: 9 }).toString('base64');
const target = process.argv.includes('--dist') ? 'dist/ocr' : 'public/ocr';
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await Promise.all([
  writeFile(join(target, 'ocr-worker.js'), `const wasmGzip = ${JSON.stringify(komprimeretWasm)};\n${kerne}\n${bootstrap}`),
  copyFile(join(dan, '4.0.0_best_int/dan.traineddata.gz'), join(target, 'dan.traineddata.gz')),
]);
