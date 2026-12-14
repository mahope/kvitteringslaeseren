import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const assets = ['/index.html', '/favicon.svg', '/manifest.webmanifest'];
for (const mappe of ['assets', 'ocr']) {
  const files = await readdir(`dist/${mappe}`);
  assets.push(...files.sort().map((file) => `/${mappe}/${file}`));
}

const sw = await readFile('dist/sw.js', 'utf8');
const hash = createHash('sha256').update(sw);
for (const asset of assets) hash.update(await readFile('dist' + asset));
await writeFile('dist/sw.js', sw
  .replace('__BUILD_ID__', hash.digest('hex').slice(0, 16))
  .replace('/* __PRECACHE__ */ []', JSON.stringify(assets)));
