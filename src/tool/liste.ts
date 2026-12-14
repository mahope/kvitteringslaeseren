interface Beloeb {
  beloebOere: number;
  momsOere: number;
}

export function filtrerMaaned<T extends { dato: string }>(liste: readonly T[], maaned: string): T[] {
  return liste.filter(({ dato }) => !maaned || dato.slice(0, 7) === maaned);
}

export function summer(liste: readonly Beloeb[]): Beloeb {
  return liste.reduce((sum, post) => ({
    beloebOere: sum.beloebOere + post.beloebOere,
    momsOere: sum.momsOere + post.momsOere,
  }), { beloebOere: 0, momsOere: 0 });
}

export function maaneder(liste: ReadonlyArray<{ dato: string }>): string[] {
  return [...new Set(liste.map(({ dato }) => dato.slice(0, 7)))].sort().reverse();
}
