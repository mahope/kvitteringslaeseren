export interface Kvittering {
  id: string;
  dato: string;
  butik: string;
  beloebOere: number;
  momsOere: number;
  momsForeslaaet: boolean;
  raaTekst: string;
  oprettet: number;
}

const noegle = 'kvitteringslaeseren';

function erKvittering(value: unknown): value is Kvittering {
  if (!value || typeof value !== 'object') return false;
  const post = value as Partial<Kvittering>;
  return typeof post.id === 'string'
    && typeof post.dato === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(post.dato)
    && typeof post.butik === 'string'
    && Number.isSafeInteger(post.beloebOere) && Number.isSafeInteger(post.momsOere)
    && typeof post.momsForeslaaet === 'boolean' && typeof post.raaTekst === 'string'
    && typeof post.oprettet === 'number';
}

export function laesListe(): Kvittering[] {
  try {
    const data = JSON.parse(localStorage.getItem(noegle) ?? 'null');
    if (data?.v === 1 && Array.isArray(data.kvitteringer)) {
      return data.kvitteringer.filter(erKvittering);
    }
  } catch {
    // Listen kan bruges i hukommelsen, hvis browserlageret er utilgængeligt.
  }
  return [];
}

export function skrivListe(kvitteringer: Kvittering[]) {
  localStorage.setItem(noegle, JSON.stringify({ v: 1, kvitteringer }));
}
