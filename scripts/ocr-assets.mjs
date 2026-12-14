import { copyFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const tesseractPackage = require.resolve('tesseract.js/package.json');
const core = dirname(createRequire(tesseractPackage).resolve('tesseract.js-core/package.json'));
const dan = dirname(require.resolve('@tesseract.js-data/dan'));
const files = [
  ['src/tool/worker/bootstrap.js', 'bootstrap.js'],
  [join(dirname(tesseractPackage), 'dist/worker.min.js'), 'worker.min.js'],
  [join(core, 'tesseract-core-lstm.wasm.js'), 'tesseract-core-lstm.wasm.js'],
  [join(dan, '4.0.0_best_int/dan.traineddata.gz'), 'dan.traineddata.gz'],
];

const target = 'public/ocr';
await mkdir(target, { recursive: true });
await Promise.all(files.map(([source, name]) => copyFile(source, join(target, name))));
