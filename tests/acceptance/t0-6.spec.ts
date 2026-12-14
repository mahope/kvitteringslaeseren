// T0-6: Hent listen som CSV med semikolon, UTF-8 med BOM og kolonnerne dato, butik, beløb, moms.
import { expect, test } from '@playwright/test';
import { hentCsv, kvittering, poster, saaListe } from './hjaelp';

test('T0-6: CSV med BOM, semikolon og kolonnerne dato, butik, beløb, moms', async ({ page }) => {
  await saaListe(page, [
    kvittering({ id: 'a', dato: '2026-12-05', butik: 'Netto', beloebOere: 123450, momsOere: 24690, momsForeslaaet: true }),
    kvittering({ id: 'b', dato: '2026-11-03', butik: 'Bager; "Hansen"', beloebOere: 4500, momsOere: 900 }),
    kvittering({ id: 'c', dato: '2026-12-01', butik: '=SUM(A1)', beloebOere: 95, momsOere: 19 }),
  ]);
  await expect(poster(page)).toHaveCount(3);

  const { filnavn, bytes } = await hentCsv(page);
  expect(filnavn).toMatch(/\.csv$/);
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  // Ældste dato først, beløb med komma uden tusindtalsseparator.
  expect(bytes.subarray(3).toString('utf8')).toBe(
    'dato;butik;beløb;moms\r\n' +
      '2026-11-03;"Bager; ""Hansen""";45,00;9,00\r\n' +
      "2026-12-01;'=SUM(A1);0,95;0,19\r\n" +
      '2026-12-05;Netto;1234,50;246,90\r\n',
  );
});
