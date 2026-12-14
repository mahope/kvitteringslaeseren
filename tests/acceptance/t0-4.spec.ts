// T0-4: Beløb tolkes dansk (1.234,50), og momsen foreslås som 20 procent af totalen, når den ikke står på kvitteringen.
import { expect, test } from '@playwright/test';
import { felt, formen, lavBillede, vaelgBillede, ventPaaSlut } from './hjaelp';

test('T0-4: dansk beløb giver foreslået moms på 20 procent af totalen', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/');
  // Et billede uden beløb og uden moms: felterne skal tastes, og momsen foreslås.
  await vaelgBillede(page, await lavBillede(page, ['HEJ']));
  await ventPaaSlut(page);

  await felt(page, 'Beløb').fill('1.234,50');
  await felt(page, 'Beløb').press('Tab');
  // Math.round(123450 / 5) = 24690 øre
  await expect(felt(page, 'Moms')).toHaveValue('246,90');
  await expect(formen(page)).toContainText('foreslået');

  // Forslaget følger totalen, så længe brugeren ikke selv har rettet momsen.
  await felt(page, 'Beløb').fill('100');
  await felt(page, 'Beløb').press('Tab');
  await expect(felt(page, 'Moms')).toHaveValue('20,00');

  // Har brugeren rettet momsen, bliver den stående.
  await felt(page, 'Moms').fill('15,00');
  await felt(page, 'Moms').press('Tab');
  await felt(page, 'Beløb').fill('200');
  await felt(page, 'Beløb').press('Tab');
  await expect(felt(page, 'Moms')).toHaveValue('15,00');
});
