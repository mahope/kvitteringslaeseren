// T0-3: Dato, butik, totalbeløb og moms udfyldes ud fra den genkendte tekst og kan rettes i felter.
import { expect, test } from '@playwright/test';
import { felt, formen, lavBillede, ocrStatus, poster, vaelgBillede } from './hjaelp';

test('T0-3: felterne udfyldes fra kvitteringen og kan rettes', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/');
  const billede = await lavBillede(page, [
    'NETTO',
    'Strandvejen 12',
    '2100 København Ø',
    '05.12.2026 16:42',
    'KAFFE          59,95',
    'RUGBRØD        22,00',
    'MÆLK           12,95',
    'TOTAL          94,90',
    'Heraf moms 25%   18,98',
  ]);
  await vaelgBillede(page, billede);
  await expect(ocrStatus(page)).toHaveAttribute('data-state', 'faerdig', { timeout: 100_000 });

  await expect(formen(page)).toBeVisible();
  await expect(felt(page, 'Dato')).toHaveAttribute('type', 'date');
  await expect(felt(page, 'Dato')).toHaveValue('2026-12-05');
  await expect(felt(page, 'Butik')).toHaveValue(/^\s*NETTO\s*$/i);
  await expect(felt(page, 'Beløb')).toHaveValue('94,90');
  await expect(felt(page, 'Moms')).toHaveValue('18,98');

  await felt(page, 'Butik').fill('Netto Østerbro');
  await expect(felt(page, 'Butik')).toHaveValue('Netto Østerbro');
  await formen(page).getByRole('button', { name: 'Gem kvittering', exact: true }).click();

  await expect(poster(page)).toHaveCount(1);
  await expect(poster(page).first()).toContainText('Netto Østerbro');
  await expect(poster(page).first()).toContainText('94,90');
  await expect(poster(page).first()).toContainText('05.12.2026');
});
