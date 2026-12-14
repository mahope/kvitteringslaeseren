import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const tesseract = createRequire(require.resolve('tesseract.js/package.json'));
const { OEM, PSM } = require('tesseract.js');
const core = tesseract.resolve('tesseract.js-core/tesseract-core-lstm.js');
const wasm = tesseract.resolve('tesseract.js-core/tesseract-core-lstm.wasm');
const dan = dirname(require.resolve('@tesseract.js-data/dan'));
const [kerne, wasmBytes, bootstrap, sprogdata] = await Promise.all([
  readFile(core, 'utf8'),
  readFile(wasm),
  readFile('src/tool/worker/bootstrap.js', 'utf8'),
  readFile(join(dan, '4.0.0_best_int/dan.traineddata.gz')),
]);

// Saml de to gzip-strømme, så workeren kan hente dem i én lokal forespørgsel.
const komprimeretWasm = gzipSync(wasmBytes, { level: 9 });
const header = Buffer.alloc(4);
header.writeUInt32LE(komprimeretWasm.length);
const motordata = Buffer.concat([header, komprimeretWasm, sprogdata]);
const target = process.argv.includes('--dist') ? 'dist/ocr' : 'public/ocr';
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await Promise.all([
  writeFile(join(target, 'ocr-worker.js'),
    `${kerne}\nconst OEM_LSTM = ${OEM.LSTM_ONLY};\nconst PSM_SPARSE = ${JSON.stringify(PSM.SPARSE_TEXT)};\n${bootstrap}`),
  writeFile(join(target, 'ocr-data.bin'), motordata),
]);
