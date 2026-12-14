// Checks the fixed frame. Kept in every tool; the night's own tests go in tests/acceptance/.
import { expect, test } from '@playwright/test';
import { felt, lavBillede, ocrStatus, vaelgBillede } from '../acceptance/hjaelp';

test('rammen har AI-mærke, skifteseddel, privatliv og misbrugsknap', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-shipbymorning-ai]')).toBeVisible();
  const footer = page.locator('[data-shipbymorning-footer]');
  await expect(footer).toContainText('Bygget af Ship by Morning, en AI-fabrik.');
  await expect(footer).toContainText('julekalender med fire låger');
  await expect(footer.getByRole('link', { name: 'Se koden' })).toHaveAttribute('href', /^https:\/\//);
  await expect(footer.getByRole('link', { name: 'Læs hvordan det blev bygget' })).toHaveAttribute('href', /^https:\/\//);
  const report = page.locator('[data-shipbymorning-report]');
  await expect(report).toHaveAttribute('href', /^mailto:/);
  const privacy = page.locator('[data-shipbymorning-privacy]');
  await privacy.locator('summary').click();
  await expect(privacy).toContainText('Ingen cookies');
});

test('sætter ingen cookies og bruger ingen lagring ved indlæsning', async ({ page, context }) => {
  await page.goto('/');
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);

  await page.getByRole('button', { name: 'Indtast manuelt' }).click();
  await page.getByRole('textbox', { name: 'Butik' }).fill('Bager Hansen');
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('sprogskift skifter rammen til engelsk', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('[data-shipbymorning-footer]')).toContainText('Built by Ship by Morning, an AI factory.');
  await expect(page.locator('[data-shipbymorning-footer]')).toContainText('Advent calendar with four doors');
});

test('eksempelværktøjet tæller ord', async ({ page }) => {
  await page.goto('/');
  const billede = await lavBillede(page, ['NETTO', '05.12.2026', 'TOTAL 94,90']);
  await vaelgBillede(page, billede);
  await expect(ocrStatus(page)).toHaveAttribute('data-state', 'faerdig', { timeout: 20_000 });
  await expect(felt(page, 'Butik')).toHaveValue(/^NETTO$/i);
  await expect(felt(page, 'Dato')).toHaveValue('2026-12-05');
  await expect(felt(page, 'Beløb')).toHaveValue('94,90');
  await expect(felt(page, 'Moms')).toHaveValue('18,98');
});
