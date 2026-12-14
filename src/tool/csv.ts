export function decimaler(oere: number): string {
  const helt = Math.abs(oere);
  return `${oere < 0 ? '-' : ''}${Math.floor(helt / 100)},${String(helt % 100).padStart(2, '0')}`;
}

function tekstfelt(tekst: string): string {
  const sikret = /^[=+@\-\t\r]/.test(tekst) ? "'" + tekst : tekst;
  return /[;"\r\n]/.test(sikret) ? '"' + sikret.replaceAll('"', '""') + '"' : sikret;
}

export function tilCsv(rækker: ReadonlyArray<{ dato: string; butik: string; beloebOere: number; momsOere: number }>): string {
  return '\uFEFFdato;butik;beløb;moms\r\n' + rækker.map(({ dato, butik, beloebOere, momsOere }) =>
    [tekstfelt(dato), tekstfelt(butik), decimaler(beloebOere), decimaler(momsOere)].join(';') + '\r\n',
  ).join('');
}
