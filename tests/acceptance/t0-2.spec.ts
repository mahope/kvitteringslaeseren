// T0-2: Tekstgenkendelse kører i browseren uden netværkskald og viser fremdrift undervejs.
import { expect, test } from '@playwright/test';
import { lavBillede, ocrStatus, vaelgBillede } from './hjaelp';

test('T0-2: genkender offline efter indlæsning, viser fremdrift og sender intet ud', async ({ page, context, baseURL }) => {
  test.setTimeout(180_000);
  const fremmede: string[] = [];
  const ikkeGet: string[] = [];
  let origin = baseURL ? new URL(baseURL).origin : '';

  const tjek = (url: string, metode: string) => {
    if (!/^https?:/.test(url)) return true;
    if (origin && new URL(url).origin !== origin) {
      fremmede.push(url);
      return false;
    }
    if (metode !== 'GET') ikkeGet.push(`${metode} ${url}`);
    return true;
  };
  await context.route('**/*', (route) => {
    const req = route.request();
    return tjek(req.url(), req.method()) ? route.continue() : route.abort();
  });
  context.on('request', (req) => {
    if (!/^https?:/.test(req.url())) return;
    const u = new URL(req.url());
    if (origin && u.origin !== origin && !fremmede.includes(req.url())) fremmede.push(req.url());
    if (req.method() !== 'GET' && !ikkeGet.includes(`${req.method()} ${req.url()}`)) ikkeGet.push(`${req.method()} ${req.url()}`);
  });

  await page.goto('/');
  if (!origin) origin = new URL(page.url()).origin;
  const status = ocrStatus(page);
  // Motoren (worker, core og sprogdata) hentes ved indlæsning, ikke ved første billede.
  await expect(status).toHaveAttribute('data-state', 'klar', { timeout: 100_000 });
  const billede = await lavBillede(page, ['NETTO', '05.12.2026', 'TOTAL 94,90']);

  await page.evaluate(() => {
    const w = window as unknown as { __tilstande: string[] };
    w.__tilstande = [];
    setInterval(() => {
      const s = document.querySelector('[data-testid="ocr-status"]')?.getAttribute('data-state');
      if (s) w.__tilstande.push(s);
    }, 25);
  });

  // Ingen netværkskald efter første indlæsning: siden går offline før genkendelsen.
  await context.setOffline(true);
  await vaelgBillede(page, billede);
  const fremdrift = page.getByRole('progressbar', { name: 'Tekstgenkendelse' });
  await expect(fremdrift).toBeVisible({ timeout: 10_000 });
  await expect(status).toHaveAttribute('data-state', 'faerdig', { timeout: 100_000 });
  await expect(status).not.toBeEmpty();

  const tilstande = await page.evaluate(() => (window as unknown as { __tilstande: string[] }).__tilstande);
  expect(tilstande).toContain('genkender');

  await expect(fremdrift).toBeVisible();
  const andel = await fremdrift.evaluate((el) =>
    el instanceof HTMLProgressElement
      ? el.value / el.max
      : Number(el.getAttribute('aria-valuenow')) / Number(el.getAttribute('aria-valuemax') ?? '100'),
  );
  expect(andel).toBeGreaterThanOrEqual(0.99);

  await context.setOffline(false);
  expect(fremmede).toEqual([]);
  expect(ikkeGet).toEqual([]);
});
