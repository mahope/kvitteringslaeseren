// Acceptancetests for den rene logik (SPEC.md afsnit 2). Kører i Vitest, miljø node.
import { describe, expect, it } from 'vitest';
import { foreslaaMoms, parseBeloeb, parseDato, tolkKvittering } from '../../src/tool/parse';
import { tilCsv } from '../../src/tool/csv';
import { filtrerMaaned, maaneder, summer } from '../../src/tool/liste';

const IDAG = '2026-12-14';

const NETTO = [
  'NETTO',
  'Strandvejen 12',
  '2100 København Ø',
  'CVR 35954716',
  '05.12.2026 16:42',
  'MÆLK 1 L            12,95',
  'RUGBRØD             22,00',
  'KAFFE 400 G         59,95',
  'SUBTOTAL            94,90',
  'TOTAL               94,90',
  'DANKORT             94,90',
  'Heraf moms 25%      18,98',
].join('\n');

const CAFE = [
  'Café Solsikke',
  'Torvet 3, 8000 Aarhus C',
  'Tlf. 86 12 34 56',
  'Dato: 06-12-26',
  'Cappuccino          45,00',
  'Kanelsnegl          32,50',
  'I ALT               77,50',
].join('\n');

const BYGMA = [
  'BYGMA',
  'Kvittering',
  '03.11.2026',
  'Boremaskine       1.199,00',
  'Bits sæt            135,50',
  'AT BETALE         1.334,50',
  'KONTANT           1.500,00',
  'BYTTEPENGE          165,50',
  'Moms udgør          266,90',
].join('\n');

const REMA = [
  'KVITTERING',
  'REMA 1000',
  '12.12.2026',
  'Pasta               18,00',
  'Tomater             24,00',
  'SUBTOTAL            42,00',
  'RABAT               -2,00',
  'TOTAL               40,00',
].join('\n');

const SHELL = [
  'SHELL',
  'Tilbud gælder til 31.12.2026',
  '10.12.2026 07:15',
  'BLYFRI 95          412.25',
  'TOTAL              412.25',
].join('\n');

describe('T0-4: dansk beløbstolkning', () => {
  it.each([
    ['1.234,50', 123450],
    ['1234,50', 123450],
    ['1 234,50', 123450],
    ['1.234,56', 123456],
    ['125,00', 12500],
    ['0,29', 29],
    ['0,95', 95],
    ['125', 12500],
    ['1.234', 123400],
    ['123.50', 12350],
    ['-12,50', -1250],
  ])('T0-4: parseBeloeb(%s) giver %i øre', (input, oere) => {
    expect(parseBeloeb(input)).toBe(oere);
  });

  it('T0-4: parseBeloeb giver null for tom tekst og tekst uden tal', () => {
    expect(parseBeloeb('')).toBeNull();
    expect(parseBeloeb('abc')).toBeNull();
  });

  it('T0-4: foreslaaMoms er 20 procent af totalen, rundet til hele øre', () => {
    expect(foreslaaMoms(12500)).toBe(2500);
    expect(foreslaaMoms(123450)).toBe(24690);
    expect(foreslaaMoms(9490)).toBe(1898);
    expect(foreslaaMoms(9999)).toBe(2000);
    expect(foreslaaMoms(13)).toBe(3);
    expect(foreslaaMoms(12)).toBe(2);
    expect(foreslaaMoms(0)).toBe(0);
    expect(foreslaaMoms(-1250)).toBe(-250);
  });

  it('T0-4: momsen foreslås, når den ikke står på kvitteringen', () => {
    const t = tolkKvittering(CAFE, IDAG);
    expect(t.beloebOere).toBe(7750);
    expect(t.momsOere).toBe(1550);
    expect(t.momsForeslaaet).toBe(true);
  });

  it('T0-4: momsen læses fra kvitteringen og foreslås ikke, når den står der', () => {
    const t = tolkKvittering(BYGMA, IDAG);
    expect(t.beloebOere).toBe(133450);
    expect(t.momsOere).toBe(26690);
    expect(t.momsForeslaaet).toBe(false);
  });

  it('T0-4: total med punktum som decimaltegn (OCR-fejl) tolkes som decimaltal', () => {
    const t = tolkKvittering(SHELL, IDAG);
    expect(t.beloebOere).toBe(41225);
    expect(t.momsOere).toBe(8245);
    expect(t.momsForeslaaet).toBe(true);
  });
});

describe('T0-3: felterne udfyldes ud fra den genkendte tekst', () => {
  it.each([
    ['14.12.2026', '2026-12-14'],
    ['14-12-26', '2026-12-14'],
    ['14/12/2026', '2026-12-14'],
    ['14.12.26', '2026-12-14'],
    ['2026-12-14', '2026-12-14'],
    ['1.2.2026', '2026-02-01'],
    ['05.12.2026 16:42', '2026-12-05'],
    ['Dato: 06-12-26', '2026-12-06'],
    ['29.02.2028', '2028-02-29'],
  ])('T0-3: parseDato(%s) giver %s', (input, iso) => {
    expect(parseDato(input)).toBe(iso);
  });

  it.each(['31.02.2026', '29.02.2026', '32.01.2026', '14.13.2026', 'ingen dato'])(
    'T0-3: parseDato(%s) er ugyldig',
    (input) => {
      expect(parseDato(input)).toBeNull();
    },
  );

  it('T0-3: Netto-bon med moms på bonen', () => {
    expect(tolkKvittering(NETTO, IDAG)).toEqual({
      dato: '2026-12-05',
      butik: 'NETTO',
      beloebOere: 9490,
      momsOere: 1898,
      momsForeslaaet: false,
    });
  });

  it('T0-3: café-bon med tocifret år og I ALT', () => {
    expect(tolkKvittering(CAFE, IDAG)).toEqual({
      dato: '2026-12-06',
      butik: 'Café Solsikke',
      beloebOere: 7750,
      momsOere: 1550,
      momsForeslaaet: true,
    });
  });

  it('T0-3: AT BETALE med tusindtalsseparator; KONTANT og BYTTEPENGE er ikke totalen', () => {
    expect(tolkKvittering(BYGMA, IDAG)).toEqual({
      dato: '2026-11-03',
      butik: 'BYGMA',
      beloebOere: 133450,
      momsOere: 26690,
      momsForeslaaet: false,
    });
  });

  it('T0-3: TOTAL vælges frem for SUBTOTAL, og KVITTERING er ikke butikken', () => {
    expect(tolkKvittering(REMA, IDAG)).toEqual({
      dato: '2026-12-12',
      butik: 'REMA 1000',
      beloebOere: 4000,
      momsOere: 800,
      momsForeslaaet: true,
    });
  });

  it('T0-3: en dato efter i dag springes over', () => {
    expect(tolkKvittering(SHELL, IDAG)).toEqual({
      dato: '2026-12-10',
      butik: 'SHELL',
      beloebOere: 41225,
      momsOere: 8245,
      momsForeslaaet: true,
    });
  });

  it('T0-3: tom tekst giver tomme felter', () => {
    expect(tolkKvittering('', IDAG)).toEqual({
      dato: null,
      butik: null,
      beloebOere: null,
      momsOere: null,
      momsForeslaaet: false,
    });
  });
});

describe('T0-6: CSV', () => {
  const HOVED = '\uFEFFdato;butik;beløb;moms\r\n';

  it('T0-6: BOM, semikolon, CRLF, komma i beløb og citering', () => {
    const csv = tilCsv([
      { dato: '2026-12-05', butik: 'Netto', beloebOere: 123450, momsOere: 24690 },
      { dato: '2026-11-03', butik: 'Bager; "Hansen"', beloebOere: 4500, momsOere: 900 },
      { dato: '2026-12-01', butik: 'Kiosk', beloebOere: 95, momsOere: 19 },
      { dato: '2026-12-02', butik: 'Retur', beloebOere: -1250, momsOere: -250 },
    ]);
    expect(csv).toBe(
      HOVED +
        '2026-12-05;Netto;1234,50;246,90\r\n' +
        '2026-11-03;"Bager; ""Hansen""";45,00;9,00\r\n' +
        '2026-12-01;Kiosk;0,95;0,19\r\n' +
        '2026-12-02;Retur;-12,50;-2,50\r\n',
    );
  });

  it('T0-6: tom liste giver kun BOM og overskrift', () => {
    expect(tilCsv([])).toBe(HOVED);
  });

  it('T0-6: ekstra felter på kvitteringen kommer ikke med', () => {
    const csv = tilCsv([
      {
        id: 'x',
        dato: '2026-12-05',
        butik: 'Netto',
        beloebOere: 9490,
        momsOere: 1898,
        momsForeslaaet: false,
        raaTekst: 'NETTO',
        oprettet: 1,
      } as { dato: string; butik: string; beloebOere: number; momsOere: number },
    ]);
    expect(csv).toBe(HOVED + '2026-12-05;Netto;94,90;18,98\r\n');
  });

  it('T0-6: tekstfelter mod CSV-injektion og linjeskift i citationstegn', () => {
    const csv = tilCsv([
      { dato: '2026-12-01', butik: '=SUM(A1:A2)', beloebOere: 100, momsOere: 20 },
      { dato: '2026-12-02', butik: '+45 "Kiosk"', beloebOere: 100, momsOere: 20 },
      { dato: '2026-12-03', butik: '-Kiosk', beloebOere: 100, momsOere: 20 },
      { dato: '2026-12-04', butik: '@Kiosk', beloebOere: 100, momsOere: 20 },
      { dato: '2026-12-05', butik: 'Linje1\nLinje2', beloebOere: 100, momsOere: 20 },
    ]);
    expect(csv).toBe(
      HOVED +
        "2026-12-01;'=SUM(A1:A2);1,00;0,20\r\n" +
        '2026-12-02;"\'+45 ""Kiosk""";1,00;0,20\r\n' +
        "2026-12-03;'-Kiosk;1,00;0,20\r\n" +
        "2026-12-04;'@Kiosk;1,00;0,20\r\n" +
        '2026-12-05;"Linje1\nLinje2";1,00;0,20\r\n',
    );
  });
});

describe('T1-1: månedsfilter og sum', () => {
  const liste = [
    { dato: '2026-12-05', beloebOere: 123450, momsOere: 24690 },
    { dato: '2026-11-03', beloebOere: 4500, momsOere: 900 },
    { dato: '2026-12-01', beloebOere: 95, momsOere: 19 },
    { dato: '2025-12-24', beloebOere: 10000, momsOere: 2000 },
  ];

  it('T1-1: filtrerMaaned beholder kun måneden og bevarer rækkefølgen', () => {
    expect(filtrerMaaned(liste, '2026-12')).toEqual([liste[0], liste[2]]);
    expect(filtrerMaaned(liste, '2025-12')).toEqual([liste[3]]);
    expect(filtrerMaaned(liste, '2026-10')).toEqual([]);
    expect(filtrerMaaned(liste, '')).toEqual(liste);
  });

  it('T1-1: summer lægger beløb og moms sammen i øre', () => {
    expect(summer(filtrerMaaned(liste, '2026-12'))).toEqual({ beloebOere: 123545, momsOere: 24709 });
    expect(summer(liste)).toEqual({ beloebOere: 138045, momsOere: 27609 });
    expect(summer([])).toEqual({ beloebOere: 0, momsOere: 0 });
  });

  it('T1-1: maaneder giver unikke måneder, nyeste først', () => {
    expect(maaneder(liste)).toEqual(['2026-12', '2026-11', '2025-12']);
  });
});
