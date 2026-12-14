// T0-5: Gem kvitteringen i en liste, der overlever en genindlæsning af siden (lokalt i browseren).
import { expect, test } from '@playwright/test';
import { LAGER_NOEGLE, felt, formen, lavBillede, poster, vaelgBillede, ventPaaSlut } from './hjaelp';

test('T0-5: en gemt kvittering står i listen efter genindlæsning', async ({ page, context }) => {
  test.setTimeout(180_000);
  await page.goto('/');
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);

  await vaelgBillede(page, await lavBillede(page, ['HEJ']));
  await ventPaaSlut(page);
  await felt(page, 'Dato').fill('2026-12-05');
  await felt(page, 'Butik').fill('Bager Hansen');
  await felt(page, 'Beløb').fill('45,00');
  await felt(page, 'Moms').fill('9,00');
  await formen(page).getByRole('button', { name: 'Gem kvittering', exact: true }).click();

  await expect(poster(page)).toHaveCount(1);
  for (const tekst of ['Bager Hansen', '45,00', '05.12.2026']) await expect(poster(page).first()).toContainText(tekst);

  await page.reload();
  await expect(poster(page)).toHaveCount(1);
  for (const tekst of ['Bager Hansen', '45,00', '05.12.2026']) await expect(poster(page).first()).toContainText(tekst);

  const gemt = await page.evaluate((k) => localStorage.getItem(k), LAGER_NOEGLE);
  expect(gemt).not.toBeNull();
  const data = JSON.parse(gemt ?? '{}') as { v: number; kvitteringer: Array<Record<string, unknown>> };
  expect(data.v).toBe(1);
  expect(data.kvitteringer).toHaveLength(1);
  expect(data.kvitteringer[0]).toMatchObject({ dato: '2026-12-05', butik: 'Bager Hansen', beloebOere: 4500, momsOere: 900 });
  expect(typeof data.kvitteringer[0]?.id).toBe('string');

  expect(await context.cookies()).toEqual([]);
});
