if (self.trustedTypes) {
  self.trustedTypes.createPolicy('default', {
    createScriptURL(value) {
      const url = new URL(value, self.location.origin);
      if (url.origin !== self.location.origin || url.username || url.password || !url.pathname.startsWith('/ocr/')) {
        throw new TypeError('Ugyldig script-URL');
      }
      return url.href;
    },
  });
}

importScripts('/ocr/worker.min.js');

// Giv hovedtråden besked, hvis WASM-motoren afbryder asynkront under opstart.
self.addEventListener('unhandledrejection', (event) => {
  throw event.reason;
});
