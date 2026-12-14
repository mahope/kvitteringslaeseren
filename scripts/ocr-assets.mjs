import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { brotliCompressSync, gunzipSync } from 'node:zlib';
import { build, minify } from 'vite';

const require = createRequire(import.meta.url);
const core = require.resolve('tesseract.js-core/tesseract-core-lstm.js');
const wasm = require.resolve('tesseract.js-core/tesseract-core-lstm.wasm');
const dan = dirname(require.resolve('@tesseract.js-data/dan'));
const [kerne, wasmBytes, worker, sprogdata] = await Promise.all([
  readFile(core, 'utf8'),
  readFile(wasm),
  build({
    configFile: false,
    publicDir: false,
    build: {
      write: false,
      lib: { entry: 'src/tool/worker/bootstrap.js', formats: ['iife'], name: 'OcrWorker' },
    },
  }),
  readFile(join(dan, '4.0.0_best_int/dan.traineddata.gz')),
]);

// Behold LSTM-modellen og tegnsættet, men udelad den store ordliste.
// Kvitteringer indeholder mange butiksnavne, koder og beløb uden for ordlisten.
function udenOrdliste(traineddata) {
  const ordliste = 19; // TESSDATA_LSTM_SYSTEM_DAWG
  const offset = (indeks) => 4 + indeks * 8;
  const start = Number(traineddata.readBigInt64LE(offset(ordliste)));
  if (start === -1) return traineddata;

  const slut = Number(traineddata.readBigInt64LE(offset(ordliste + 1)));
  const data = Buffer.concat([traineddata.subarray(0, start), traineddata.subarray(slut)]);
  data.writeBigInt64LE(-1n, offset(ordliste));
  for (let indeks = ordliste + 1; indeks < data.readUInt32LE(0); indeks++) {
    const position = traineddata.readBigInt64LE(offset(indeks));
    if (position !== -1n) data.writeBigInt64LE(position - BigInt(slut - start), offset(indeks));
  }
  return data;
}

// Saml motor og sprogmodel i én komprimeret fil, som workeren henter ved start.
const header = Buffer.alloc(4);
header.writeUInt32LE(wasmBytes.length);
const motordata = brotliCompressSync(Buffer.concat([header, wasmBytes, udenOrdliste(gunzipSync(sprogdata))]));
const [{ output: [bootstrap] }] = worker;

// Workeren leverer allerede wasmBinary og sprogdata i hukommelsen.
// Fjern kernens egne netværksveje, så en manglende buffer giver en fejl.
const lokalKerne = kerne
  .replace(/\bXMLHttpRequest\b/g, 'ingenXHR')
  .replace(/\bfetch\s*\(/g, 'afvisKerneDownload(');
const afgraensning = `const ingenXHR = undefined;
function afvisKerneDownload() {
  throw new Error('OCR-kernen må kun bruge de indlæste data');
}
`;
async function minificerWorker(kode) {
  try {
    const { code, errors } = await minify(
      'ocr-worker.js',
      kode,
      { compress: true, mangle: true, codegen: { legalComments: 'eof' } },
    );
    if (errors.length) throw new Error(errors.map(({ message }) => message).join('\n'));
    if (!code?.trim()) throw new Error('Minificeringen returnerede ingen kode');
    return code;
  } catch (cause) {
    throw new Error('Kunne ikke minificere OCR-workeren', { cause });
  }
}

const workerKode = await minificerWorker(`${afgraensning}${lokalKerne}\n${bootstrap.code}`);
const target = process.argv.includes('--dist') ? 'dist/ocr' : 'public/ocr';
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await Promise.all([
  writeFile(join(target, 'ocr-worker.js'), workerKode),
  writeFile(join(target, 'ocr-data.bin'), motordata),
]);
