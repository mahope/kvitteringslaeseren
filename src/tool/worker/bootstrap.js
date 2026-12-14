// Build-scriptet indsætter TesseractCore før dette script.
const OEM_LSTM = 1; // Tesseracts OEM_LSTM_ONLY.
const PSM_SPARSE = '11'; // Tesseracts PSM_SPARSE_TEXT.

async function udpak(bytes) {
  const udpakket = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(udpakket).arrayBuffer());
}

const motor = (async () => {
  const svar = await fetch('/ocr/ocr-data.bin');
  if (!svar.ok) throw new Error('OCR-data kunne ikke indlæses');
  const data = await svar.arrayBuffer();
  const wasmStart = 4;
  const sprogStart = wasmStart + new DataView(data).getUint32(0, true);
  const [wasmBinary, sprogdata] = await Promise.all([
    udpak(new Uint8Array(data, wasmStart, sprogStart - wasmStart)),
    udpak(new Uint8Array(data, sprogStart)),
  ]);
  const kerne = await TesseractCore({
    wasmBinary,
    TesseractProgress: (progress) => self.postMessage({ progress }),
  });
  kerne.FS.writeFile('/dan.traineddata', sprogdata);
  const api = new kerne.TessBaseAPI();
  if (api.Init('/', 'dan', OEM_LSTM) !== 0) throw new Error('Tesseract kunne ikke starte');
  api.SetVariable('tessedit_pageseg_mode', PSM_SPARSE);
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
