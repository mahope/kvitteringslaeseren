// T0-1: Vælg eller tag et billede af en kvittering, og se det som forhåndsvisning med det samme.
import { expect, test } from '@playwright/test';
import { lavBillede, vaelgBillede } from './hjaelp';

test('T0-1: et valgt billede vises straks som forhåndsvisning', async ({ page }) => {
  await page.goto('/');
  const billede = await lavBillede(page, ['NETTO', 'TOTAL 10,00']);
  await vaelgBillede(page, billede);
  const preview = page.getByRole('img', { name: 'Forhåndsvisning af kvitteringen' });
  await expect(preview).toBeVisible({ timeout: 5_000 });
  await expect(preview).toHaveAttribute('src', /^data:image\//);
  await expect.poll(() => preview.evaluate((el) => (el as HTMLImageElement).naturalWidth), { timeout: 5_000 }).toBeGreaterThan(0);
});

test('T0-1: der er et kamera-input til mobilen', async ({ page }) => {
  await page.goto('/');
  const kamera = page.getByLabel('Tag billede', { exact: true });
  await expect(kamera).toHaveAttribute('type', 'file');
  await expect(kamera).toHaveAttribute('capture', 'environment');
  await expect(kamera).toHaveAttribute('accept', /image\//);
  await expect(page.getByLabel('Vælg billede', { exact: true })).toHaveAttribute('accept', /image\//);
});
