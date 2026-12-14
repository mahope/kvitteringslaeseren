// Build-scriptet indsætter TesseractCore og den komprimerede WASM før dette script.
async function udpak(stroem) {
  const udpakket = stroem.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(udpakket).arrayBuffer());
}

async function aabnKerne() {
  const komprimeretWasm = Uint8Array.from(atob(wasmGzip), (tegn) => tegn.charCodeAt(0));
  const wasmBinary = await udpak(new Blob([komprimeretWasm]).stream());
  return TesseractCore({
    wasmBinary,
    TesseractProgress: (progress) => self.postMessage({ progress }),
  });
}
const motor = (async () => {
  const [kerne, svar] = await Promise.all([
    aabnKerne(),
    fetch('/ocr/dan.traineddata.gz'),
  ]);
  if (!svar.ok || !svar.body) throw new Error('Danske sprogdata kunne ikke indlæses');
  const sprogdata = await udpak(svar.body);
  kerne.FS.writeFile('/dan.traineddata', sprogdata);
  const api = new kerne.TessBaseAPI();
  if (api.Init('/', 'dan', 1) !== 0) throw new Error('Tesseract kunne ikke starte');
  api.SetVariable('tessedit_pageseg_mode', '11'); // PSM_SPARSE_TEXT
  return { kerne, api };
})();

motor.then(
  () => self.postMessage({ klar: true }),
  () => self.postMessage({ fejl: true }),
);

self.addEventListener('message', async ({ data: file }) => {
  try {
    const { kerne, api } = await motor;
    const billede = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(billede.width, billede.height);
    const ctx = canvas.getContext('2d', { alpha: false });
    try {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(billede, 0, 0);
    } finally {
      billede.close();
    }
    const png = await canvas.convertToBlob();
    kerne.FS.writeFile('/input', new Uint8Array(await png.arrayBuffer()));
    try {
      if (api.SetImageFile(1, 0) !== 0 || api.Recognize(null) !== 0) {
        throw new Error('Billedet kunne ikke læses');
      }
      self.postMessage({ tekst: api.GetUTF8Text() });
    } finally {
      api.Clear();
      kerne.FS.unlink('/input');
    }
  } catch {
    self.postMessage({ fejl: true });
  }
});
