import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const core = require.resolve('tesseract.js-core/tesseract-core-lstm.js');
const wasm = require.resolve('tesseract.js-core/tesseract-core-lstm.wasm');
const dan = dirname(require.resolve('@tesseract.js-data/dan'));
const [kerne, wasmBytes, bootstrap, sprogdata] = await Promise.all([
  readFile(core, 'utf8'),
  readFile(wasm),
  readFile('src/tool/worker/bootstrap.js', 'utf8'),
  readFile(join(dan, '4.0.0_best_int/dan.traineddata.gz')),
]);

// Saml motor og sprogmodel i én gzip-strøm, der kan udpakkes under hentningen.
const header = Buffer.alloc(4);
header.writeUInt32LE(wasmBytes.length);
const motordata = gzipSync(Buffer.concat([header, wasmBytes, gunzipSync(sprogdata)]), { level: 9 });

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
const target = process.argv.includes('--dist') ? 'dist/ocr' : 'public/ocr';
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await Promise.all([
  writeFile(join(target, 'ocr-worker.js'), `${afgraensning}${lokalKerne}\n${bootstrap}`),
  writeFile(join(target, 'ocr-data.bin'), motordata),
]);
