// T1-kriterierne: månedsfilter med sum, slet og ryd med bekræftelse, rå tekst kan foldes ud.
import { expect, test } from '@playwright/test';
import { hentCsv, kvittering, poster, saaListe } from './hjaelp';

const NETTO = kvittering({ id: 'a', dato: '2026-12-05', butik: 'Netto', beloebOere: 123450, momsOere: 24690, raaTekst: 'NETTO\nTOTAL 1.234,50' });
const BAGER = kvittering({ id: 'b', dato: '2026-11-03', butik: 'Bager Hansen', beloebOere: 4500, momsOere: 900 });
const KIOSK = kvittering({ id: 'c', dato: '2026-12-01', butik: 'Kiosken', beloebOere: 95, momsOere: 19 });

test('T1-1: filtrér på måned og se summen af beløb og moms', async ({ page }) => {
  await saaListe(page, [NETTO, BAGER, KIOSK]);
  await expect(poster(page)).toHaveCount(3);

  await page.getByLabel('Måned', { exact: true }).selectOption('2026-12');
  await expect(poster(page)).toHaveCount(2);
  await expect(page.getByRole('list', { name: 'Kvitteringer' })).not.toContainText('Bager Hansen');
  const sum = page.getByTestId('maanedssum');
  // 123450 + 95 = 123545 øre; 24690 + 19 = 24709 øre
  await expect(sum).toContainText('1.235,45');
  await expect(sum).toContainText('247,09');

  const { filnavn, bytes } = await hentCsv(page);
  expect(filnavn).toBe('kvitteringer-2026-12.csv');
  expect(bytes.subarray(3).toString('utf8')).toBe(
    'dato;butik;beløb;moms\r\n2026-12-01;Kiosken;0,95;0,19\r\n2026-12-05;Netto;1234,50;246,90\r\n',
  );

  await page.getByLabel('Måned', { exact: true }).selectOption('2026-11');
  await expect(poster(page)).toHaveCount(1);
  await expect(poster(page).first()).toContainText('Bager Hansen');
  await expect(sum).toContainText('45,00');
  await expect(sum).toContainText('9,00');
});

test('T1-2: slet én kvittering og ryd listen med bekræftelse', async ({ page }) => {
  await saaListe(page, [NETTO, BAGER]);
  await expect(poster(page)).toHaveCount(2);
  const dialog = page.getByRole('dialog');

  await poster(page).filter({ hasText: 'Bager Hansen' }).getByRole('button', { name: /^Slet/ }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Annullér', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(poster(page)).toHaveCount(2);

  await poster(page).filter({ hasText: 'Bager Hansen' }).getByRole('button', { name: /^Slet/ }).click();
  await dialog.getByRole('button', { name: 'Bekræft', exact: true }).click();
  await expect(poster(page)).toHaveCount(1);
  await expect(poster(page).first()).toContainText('Netto');
  await page.reload();
  await expect(poster(page)).toHaveCount(1);
  await expect(poster(page).first()).toContainText('Netto');

  await page.getByRole('button', { name: 'Ryd listen', exact: true }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Bekræft', exact: true }).click();
  await expect(poster(page)).toHaveCount(0);
  await page.reload();
  await expect(poster(page)).toHaveCount(0);
});

test('T1-3: den genkendte rå tekst kan foldes ud', async ({ page }) => {
  await saaListe(page, [NETTO]);
  const post = poster(page).first();
  const raa = post.getByText('TOTAL 1.234,50');
  await expect(raa).toBeHidden();
  await post.getByText('Genkendt tekst', { exact: true }).click();
  await expect(raa).toBeVisible();
});
