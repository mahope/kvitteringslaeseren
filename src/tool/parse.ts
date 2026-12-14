export interface Tolkning {
  dato: string | null;
  butik: string | null;
  beloebOere: number | null;
  momsOere: number | null;
  momsForeslaaet: boolean;
}

export function parseBeloeb(tekst: string): number | null {
  const match = /^(-?)(\d{1,3}(?:[.\s]\d{3})+|\d+)(?:,(\d{2}))?$/.exec(tekst.trim())
    ?? /^(-?)(\d+)\.(\d{2})$/.exec(tekst.trim());
  if (!match) return null;
  const oere = Number((match[2] ?? '').replace(/[.\s]/g, '') + (match[3] ?? '00'));
  return Number.isSafeInteger(oere) ? (match[1] && oere ? -oere : oere) : null;
}

function* datoer(tekst: string) {
  const pattern = /(?<!\d)(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})([./-])(\d{1,2})\5(\d{4}|\d{2}))(?!\d)/g;
  for (const [, isoYear, isoMonth, isoDay, day, , month, year] of tekst.matchAll(pattern)) {
    const aar = isoYear ?? (year?.length === 2 ? '20' + year : year);
    const iso = [aar, (isoMonth ?? month ?? '').padStart(2, '0'), (isoDay ?? day ?? '').padStart(2, '0')].join('-');
    const date = new Date(iso + 'T00:00:00Z');
    if (!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso && aar !== '0000') yield iso;
  }
}

export function parseDato(tekst: string): string | null {
  return datoer(tekst).next().value ?? null;
}

export function foreslaaMoms(totalOere: number): number {
  return Math.round(totalOere / 5);
}

export function tolkKvittering(tekst: string, idag = new Date().toLocaleDateString('sv-SE')): Tolkning {
  const linjer = tekst.split(/\r?\n/).map((linje) => linje.trim());
  const butik = linjer.find((linje) =>
    /\p{L}.*\p{L}.*\p{L}/u.test(linje) && !parseDato(linje)
    && !/\b(?:\d{4}\s+[A-ZÆØÅ]|tlf|telefon|cvr|se-nr)\b|^(?:kvittering|bon)$/i.test(linje),
  ) ?? null;
  const medBeloeb = linjer.flatMap((linje) => {
    const pattern = parseDato(linje)
      ? /(?<![\d.,])-?(?:\d{1,3}(?:[. ]\d{3})+|\d+),\d{2}(?![\d.,%])/g
      : /(?<![\d.,])-?(?:(?:\d{1,3}(?:[. ]\d{3})+|\d+),\d{2}|\d+\.\d{2})(?![\d.,%])/g;
    const beloeb = [...linje.matchAll(pattern)].map(([fund]) => parseBeloeb(fund)).filter((fund) => fund !== null);
    return beloeb.length ? [{ linje, beloeb }] : [];
  });
  const totalLinjer = medBeloeb.filter(({ linje }) => !/BYTTEPENGE|RETUR|KONTANT|RABAT|MOMS/i.test(linje));
  const prioriteter = [/\bAT\s+BETALE\b/i, /\bTOTAL\b/i, /\bI\s+ALT\b/i, /\bBELØB\b/i, /\bSUM\b/i, /\b(?:DANKORT|KORT|MOBILEPAY)\b/i];
  const total = prioriteter.map((ord) => totalLinjer.find(({ linje }) => ord.test(linje))).find(Boolean);
  const alle = totalLinjer.flatMap(({ beloeb }) => beloeb);
  const beloebOere = total?.beloeb.at(-1) ?? alle.reduce<number | null>((max, n) => max === null || n > max ? n : max, null);
  const moms = medBeloeb.find(({ linje }) => /MOMS/i.test(linje))?.beloeb.at(-1);
  return {
    dato: [...datoer(tekst)].find((dato) => dato <= idag) ?? null,
    butik,
    beloebOere,
    momsOere: moms ?? (beloebOere === null ? null : foreslaaMoms(beloebOere)),
    momsForeslaaet: moms === undefined && beloebOere !== null,
  };
}
