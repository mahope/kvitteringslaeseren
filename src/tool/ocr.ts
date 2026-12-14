interface ScriptUrlPolicyFactory {
  createPolicy(name: string, rules: { createScriptURL: (value: string) => string }): unknown;
}

const trustedTypes = (window as Window & { trustedTypes?: ScriptUrlPolicyFactory }).trustedTypes;
trustedTypes?.createPolicy('default', {
  createScriptURL(value) {
    const url = new URL(value, location.origin);
    if (url.origin !== location.origin || url.username || url.password
        || url.search || url.hash
        || (url.pathname !== '/ocr/ocr-worker.js' && url.pathname !== '/sw.js')) {
      throw new TypeError('Ugyldig script-URL');
    }
    return url.href;
  },
});

interface MotorSvar {
  klar?: true;
  fejl?: true;
  progress?: number;
  tekst?: string;
}

export async function aabnMotor(visFremdrift: (progress: number) => void) {
  const worker = new Worker('/ocr/ocr-worker.js');

  function ventPaaSvar<T>(laesSvar: (svar: MotorSvar) => T | undefined): Promise<T> {
    return new Promise((resolve, reject) => {
      function rydOp() {
        worker.removeEventListener('message', modtag);
        worker.removeEventListener('error', afvis);
        worker.removeEventListener('messageerror', afvis);
      }
      function afvis() {
        rydOp();
        reject(new Error('Tekstgenkendelse mislykkedes'));
      }
      function modtag({ data }: MessageEvent<MotorSvar>) {
        if (data.fejl) {
          afvis();
          return;
        }
        if (data.progress !== undefined) visFremdrift(data.progress);
        const resultat = laesSvar(data);
        if (resultat === undefined) return;
        rydOp();
        resolve(resultat);
      }

      worker.addEventListener('message', modtag);
      worker.addEventListener('error', afvis);
      worker.addEventListener('messageerror', afvis);
    });
  }

  try {
    await ventPaaSvar(({ klar }) => klar);
  } catch (error) {
    worker.terminate();
    throw error;
  }

  return {
    async recognize(file: File) {
      const svar = ventPaaSvar(({ tekst }) => tekst);
      worker.postMessage(file);
      return svar;
    },
    terminate() { worker.terminate(); },
  };
}

export function laesBillede(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
