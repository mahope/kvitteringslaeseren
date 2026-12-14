import { flags } from './flags';

async function installerOfflineApp() {
  if (!flags.T2_2_pwa) return;
  const manifest = document.createElement('link');
  manifest.rel = 'manifest';
  manifest.href = '/manifest.webmanifest';
  document.head.append(manifest);

  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.register('/sw.js');
  const worker = registration.installing ?? registration.waiting;
  if (registration.active || !worker) return;
  await new Promise<void>((resolve) => {
    function kontroller() {
      if (!worker || (worker.state !== 'activated' && worker.state !== 'redundant')) return;
      worker.removeEventListener('statechange', kontroller);
      resolve();
    }
    worker.addEventListener('statechange', kontroller);
    kontroller();
  });
}

export const offlineKlar = installerOfflineApp().catch(() => {
  // OCR kan stadig anvendes, hvis browseren afviser offlineinstallation.
});
