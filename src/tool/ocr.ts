import { createWorker, OEM, PSM, type LoggerMessage } from 'tesseract.js';

interface ScriptUrlPolicyFactory {
  createPolicy(name: string, rules: { createScriptURL: (value: string) => string }): unknown;
}

const trustedTypes = (window as Window & { trustedTypes?: ScriptUrlPolicyFactory }).trustedTypes;
trustedTypes?.createPolicy('default', {
  createScriptURL(value) {
    const url = new URL(value, location.origin);
    if (url.origin !== location.origin || url.username || url.password
        || !(url.pathname.startsWith('/ocr/') || url.pathname === '/sw.js')) {
      throw new TypeError('Ugyldig script-URL');
    }
    return url.href;
  },
});

export async function aabnMotor(logger: (event: LoggerMessage) => void) {
  let afvisOpstart: (reason: unknown) => void = () => {};
  const opstartsfejl = new Promise<never>((_, reject) => { afvisOpstart = reject; });
  const opstart = createWorker('dan', OEM.LSTM_ONLY, {
    workerPath: '/ocr/bootstrap.js',
    corePath: '/ocr/tesseract-core-lstm.wasm.js',
    langPath: '/ocr',
    workerBlobURL: false,
    cacheMethod: 'none',
    logger,
    errorHandler: afvisOpstart,
  });
  const worker = await Promise.race([opstart, opstartsfejl]);
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
  return worker;
}

export function laesBillede(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
