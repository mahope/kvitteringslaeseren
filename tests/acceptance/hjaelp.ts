// Fælles hjælpere til acceptancetestene. Importerer kun @playwright/test (gaten kører mappen alene).
import { expect, type Download, type Locator, type Page } from '@playwright/test';

export const LAGER_NOEGLE = 'kvitteringslaeseren';

export interface GemtKvittering {
  id: string;
  dato: string;
  butik: string;
  beloebOere: number;
  momsOere: number;
  momsForeslaaet: boolean;
  raaTekst: string;
  oprettet: number;
}

/** Tegner en kvittering som sort tekst på hvid baggrund og returnerer en PNG. Siden skal være indlæst. */
export async function lavBillede(page: Page, linjer: string[]): Promise<Buffer> {
  const dataUrl = await page.evaluate((l) => {
    const pad = 60;
    const linjehoejde = 72;
    const c = document.createElement('canvas');
    c.width = 1100;
    c.height = pad * 2 + linjehoejde * l.length;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('ingen 2d-kontekst');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#000000';
    ctx.font = '44px "DejaVu Sans Mono", "Liberation Mono", "Courier New", monospace';
    ctx.textBaseline = 'top';
    l.forEach((linje, i) => ctx.fillText(linje, pad, pad + i * linjehoejde));
    return c.toDataURL('image/png');
  }, linjer);
  const b64 = dataUrl.split(',')[1] ?? '';
  return Buffer.from(b64, 'base64');
}

export async function vaelgBillede(page: Page, billede: Buffer, navn = 'kvittering.png'): Promise<void> {
  await page.getByLabel('Vælg billede', { exact: true }).setInputFiles({ name: navn, mimeType: 'image/png', buffer: billede });
}

export function ocrStatus(page: Page): Locator {
  return page.getByTestId('ocr-status');
}

/** Venter til genkendelsen er slut, uanset om den lykkedes. */
export async function ventPaaSlut(page: Page): Promise<void> {
  await expect(ocrStatus(page)).toHaveAttribute('data-state', /^(faerdig|fejl)$/, { timeout: 100_000 });
}

export function formen(page: Page): Locator {
  return page.getByRole('form', { name: 'Kvittering' });
}

export function felt(page: Page, label: 'Dato' | 'Butik' | 'Beløb' | 'Moms'): Locator {
  return formen(page).getByLabel(label, { exact: true });
}

export function poster(page: Page): Locator {
  return page.getByRole('list', { name: 'Kvitteringer' }).getByRole('listitem');
}

export function kvittering(k: Partial<GemtKvittering> & Pick<GemtKvittering, 'id' | 'dato' | 'butik' | 'beloebOere' | 'momsOere'>): GemtKvittering {
  return { momsForeslaaet: false, raaTekst: '', oprettet: 1765000000000, ...k };
}

/** Lægger kvitteringer i localStorage efter formatet i SPEC.md og genindlæser siden. */
export async function saaListe(page: Page, liste: GemtKvittering[]): Promise<void> {
  await page.goto('/');
  await page.evaluate(
    ([noegle, vaerdi]) => localStorage.setItem(noegle, vaerdi),
    [LAGER_NOEGLE, JSON.stringify({ v: 1, kvitteringer: liste })] as const,
  );
  await page.reload();
}

export async function hentCsv(page: Page): Promise<{ filnavn: string; bytes: Buffer }> {
  const [download]: [Download, void] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Hent CSV', exact: true }).click(),
  ]);
  const stroem = await download.createReadStream();
  const dele: Buffer[] = [];
  for await (const del of stroem) dele.push(Buffer.from(del as Uint8Array));
  return { filnavn: download.suggestedFilename(), bytes: Buffer.concat(dele) };
}
