import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLang } from '../shipbymorning/Frame';
import { decimaler, tilCsv } from './csv';
import { flags } from './flags';
import { laesListe, skrivListe, type Kvittering } from './lager';
import { filtrerMaaned, maaneder, summer } from './liste';
import { aabnMotor, laesBillede } from './ocr';
import { offlineKlar } from './offline';
import { foreslaaMoms, parseBeloeb, tolkKvittering } from './parse';
import { tekst } from './tekst';

type Motor = ReturnType<typeof aabnMotor>;
type Status = 'indlaeser' | 'klar' | 'genkender' | 'faerdig' | 'fejl';
const tomForm = { dato: '', butik: '', beloeb: '', moms: '', automatiskMoms: true, raaTekst: '' };
const knap = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-line px-4 py-2 text-sm font-semibold hover:bg-surface disabled:opacity-50';
const primaer = 'inline-flex min-h-11 items-center justify-center rounded-lg bg-lamp px-4 py-2 text-sm font-semibold text-lamp-ink hover:brightness-95';
const input = 'mt-1 block min-h-11 w-full rounded-lg border border-line bg-field px-3 py-2';
const panel = 'rounded-2xl border border-line bg-field p-4 sm:p-6';
const kroner = new Intl.NumberFormat('da-DK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const visBeloeb = (oere: number) => kroner.format(oere / 100);
const visDato = (dato: string) => dato.split('-').reverse().join('.');
const datoRang = (a: Kvittering, b: Kvittering) => a.dato.localeCompare(b.dato);

export function Tool() {
  const { lang } = useLang();
  const s = tekst[lang];
  const [liste, setListe] = useState(laesListe);
  const [maaned, setMaaned] = useState('');
  const [lagerfejl, setLagerfejl] = useState(false);
  const [slet, setSlet] = useState<{ id?: string } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const [koe, setKoe] = useState<File[]>([]);
  const billede = koe[0];
  const [preview, setPreview] = useState('');
  const [status, setStatus] = useState<Status>('indlaeser');
  const [fremdrift, setFremdrift] = useState(0);
  const [manuel, setManuel] = useState(false);
  const [form, setForm] = useState(tomForm);
  const [validering, setValidering] = useState(false);
  const motor = useRef<Motor | null>(null);
  const genkendelse = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let aktiv = true;
    const job = aabnMotor(({ status: fase, progress }) => {
      if (aktiv && fase === 'recognizing text') setFremdrift(Math.round(progress * 100));
    });
    motor.current = job;
    void Promise.all([job, offlineKlar]).then(
      () => { if (aktiv) setStatus((forrige) => forrige === 'indlaeser' ? 'klar' : forrige); },
      () => { if (aktiv) setStatus('fejl'); },
    );
    return () => {
      aktiv = false;
      void job.then((worker) => worker.terminate(), () => {});
    };
  }, []);

  useEffect(() => {
    if (!billede) return;
    let aktiv = true;

    void laesBillede(billede).then((data) => {
      if (!aktiv) return;
      setPreview(data);
      genkendelse.current = genkendelse.current.then(async () => {
        if (!aktiv) return;
        try {
          const worker = await motor.current;
          if (!aktiv || !worker) return;
          setStatus('genkender');
          const { data: { text } } = await worker.recognize(billede);
          if (!aktiv) return;
          const t = tolkKvittering(text);
          setForm({
            dato: t.dato ?? '',
            butik: t.butik ?? '',
            beloeb: t.beloebOere === null ? '' : decimaler(t.beloebOere),
            moms: t.momsOere === null ? '' : decimaler(t.momsOere),
            automatiskMoms: t.momsForeslaaet || t.momsOere === null,
            raaTekst: text,
          });
          setFremdrift(100);
          setStatus('faerdig');
        } catch {
          if (aktiv) setStatus('fejl');
        }
      });
    }, () => {
      if (aktiv) setStatus('fejl');
    });
    return () => { aktiv = false; };
  }, [billede]);

  const muligheder = maaneder(liste);
  const aktivMaaned = muligheder.includes(maaned) ? maaned : '';
  const viste = filtrerMaaned(liste, aktivMaaned).sort((a, b) => datoRang(b, a) || b.oprettet - a.oprettet);
  const sum = summer(viste);

  function opdaterListe(naeste: Kvittering[]) {
    setListe(naeste);
    try {
      skrivListe(naeste);
      setLagerfejl(false);
    } catch {
      setLagerfejl(true);
    }
  }

  function skiftBilleder(filer: File[]) {
    setKoe(filer);
    setPreview('');
    setForm(tomForm);
    setManuel(false);
    setValidering(false);
    setFremdrift(0);
    setStatus((forrige) => forrige === 'indlaeser' || forrige === 'fejl' ? forrige : 'klar');
  }

  function gem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const beloebOere = parseBeloeb(form.beloeb);
    const momsOere = parseBeloeb(form.moms);
    const butik = form.butik.trim();
    if (beloebOere === null || momsOere === null || !form.dato || !butik) {
      setValidering(true);
      return;
    }
    opdaterListe([...liste, {
      id: crypto.randomUUID(), dato: form.dato, butik, beloebOere, momsOere,
      momsForeslaaet: form.automatiskMoms, raaTekst: form.raaTekst, oprettet: Date.now(),
    }]);
    if (aktivMaaned && !form.dato.startsWith(aktivMaaned)) setMaaned('');
    skiftBilleder(koe.slice(1));
  }

  function hentCsv() {
    const blob = new Blob([tilCsv([...viste].sort(datoRang))], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = aktivMaaned ? `kvitteringer-${aktivMaaned}.csv` : 'kvitteringer.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function bedOmBekraeftelse(id?: string) {
    setSlet(id === undefined ? {} : { id });
    dialog.current?.showModal();
  }

  const visForm = manuel || status === 'faerdig' || (Boolean(billede) && status === 'fejl');

  return (
    <div className="space-y-5">
      <section className={panel} aria-label={s.form}>
        <div className="flex flex-wrap gap-2">
          <label className="group cursor-pointer">
            <input className="peer sr-only" type="file" accept="image/*" aria-label={s.vaelg}
              multiple={flags.T2_1_koe} onChange={(e) => {
                const filer = Array.from(e.currentTarget.files ?? []);
                if (filer.length) skiftBilleder(filer);
                e.currentTarget.value = '';
              }} />
            <span className={primaer + ' peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2'}>{s.vaelg}</span>
          </label>
          <label className="cursor-pointer">
            <input className="peer sr-only" type="file" accept="image/*" capture="environment" aria-label={s.tag}
              onChange={(e) => {
                const fil = e.currentTarget.files?.[0];
                if (fil) skiftBilleder([fil]);
                e.currentTarget.value = '';
              }} />
            <span className={knap + ' peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2'}>{s.tag}</span>
          </label>
          {!billede && !manuel && <button className={knap} type="button" onClick={() => setManuel(true)}>{s.manuel}</button>}
        </div>
        <p className="mt-4 text-sm text-muted">{s.gemBillede}</p>
        <p className="mt-2 text-sm font-semibold" role="status" data-testid="ocr-status" data-state={status}>
          {s[status]}{status === 'genkender' && ` ${fremdrift} %`}
        </p>
        {(status === 'genkender' || status === 'faerdig') && (
          <progress className="mt-2 block h-2 w-full" aria-label={s.progress} max={100} value={fremdrift} />
        )}
        {koe.length > 1 && <p className="mt-3 text-sm text-muted">{s.antal(koe.length)}</p>}
        {preview && <img className="mt-4 max-h-72 w-full rounded-lg bg-surface object-contain" src={preview} alt={s.preview} />}
        {visForm && (
          <form aria-label={s.form} className="mt-5 grid gap-3 sm:grid-cols-2" onSubmit={gem}>
            <label>{s.dato}<input className={input} type="date" required value={form.dato}
              onChange={(e) => setForm({ ...form, dato: e.target.value })} /></label>
            <label>{s.butik}<input className={input} required value={form.butik}
              onChange={(e) => setForm({ ...form, butik: e.target.value })} /></label>
            <label>{s.beloeb}<input className={input} inputMode="decimal" required value={form.beloeb}
              onChange={(e) => {
                const beloeb = e.target.value;
                const oere = parseBeloeb(beloeb);
                const moms = form.automatiskMoms ? (oere === null ? '' : decimaler(foreslaaMoms(oere))) : form.moms;
                setForm({ ...form, beloeb, moms });
              }} /></label>
            <div>
              <label>{s.moms}<input className={input} inputMode="decimal" required value={form.moms}
                aria-describedby={form.automatiskMoms && form.moms ? 'moms-forslag' : undefined}
                onChange={(e) => setForm({ ...form, moms: e.target.value, automatiskMoms: false })} /></label>
              {form.automatiskMoms && form.moms && <p id="moms-forslag" className="mt-1 text-sm text-muted">{s.forslag} · 20 %</p>}
            </div>
            {validering && <p role="alert" className="sm:col-span-2">{s.validering}</p>}
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button className={primaer} type="submit">{s.gem}</button>
              <button className={knap} type="button" onClick={() => skiftBilleder(koe.slice(1))}>
                {koe.length > 1 ? s.spring : s.luk}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className={panel} aria-labelledby="kvitteringer-titel">
        <h2 id="kvitteringer-titel" className="text-xl font-semibold">{s.liste}</h2>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          {flags.T1_1_maanedsfilter && <label className="grow">
            {s.maaned}
            <select aria-label={s.maaned} className={input} value={aktivMaaned} onChange={(e) => setMaaned(e.target.value)}>
              <option value="">{s.alle}</option>
              {muligheder.map((valg) => <option key={valg} value={valg}>{valg}</option>)}
            </select>
          </label>}
          <button type="button" className={primaer} onClick={hentCsv}>{s.csv}</button>
          {flags.T1_2_slet && <button type="button" className={knap} disabled={!liste.length} onClick={() => bedOmBekraeftelse()}>{s.ryd}</button>}
        </div>
        {lagerfejl && <p role="alert" className="mt-3">{s.lagerfejl}</p>}
        {flags.T1_1_maanedsfilter && (
          <p data-testid="maanedssum" className="mt-4 flex flex-wrap gap-x-6 rounded-lg bg-surface px-3 py-2 text-sm tabular-nums">
            <span>{s.beloeb} <strong>{visBeloeb(sum.beloebOere)}</strong></span>
            <span>{s.moms} <strong>{visBeloeb(sum.momsOere)}</strong></span>
          </p>
        )}
        {!viste.length && <p className="mt-4 text-sm text-muted">{s.tom}</p>}
        <ul aria-label={s.liste} className="divide-y divide-line">
          {viste.map((post) => (
            <li key={post.id} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 wrap-break-word">
                  <p className="font-semibold">{post.butik}</p>
                  <time className="text-sm text-muted" dateTime={post.dato}>{visDato(post.dato)}</time>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right tabular-nums">
                    <p className="font-semibold">{visBeloeb(post.beloebOere)} kr.</p>
                    <p className="text-sm text-muted">{s.moms} {visBeloeb(post.momsOere)} kr.</p>
                  </div>
                  {flags.T1_2_slet && <button type="button" className={knap} aria-label={`${s.slet} ${post.butik}`}
                    onClick={() => bedOmBekraeftelse(post.id)}>{s.slet}</button>}
                </div>
              </div>
              {flags.T1_3_raaTekst && <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-muted">{s.raa}</summary>
                <p className="mt-2 whitespace-pre-wrap wrap-break-word">{post.raaTekst}</p>
              </details>}
            </li>
          ))}
        </ul>
      </section>

      <dialog ref={dialog} className={panel + ' m-auto max-w-[90vw] text-ink backdrop:bg-black/50'}
        aria-labelledby="bekraeft-tekst" onClose={() => setSlet(null)}>
        <p id="bekraeft-tekst" className="font-semibold">{slet?.id === undefined ? s.spoergRyd : s.spoergSlet}</p>
        <div className="mt-4 flex gap-2">
          <button type="button" autoFocus className={knap} onClick={() => dialog.current?.close()}>{s.annuller}</button>
          <button type="button" className={primaer} onClick={() => {
            if (slet) opdaterListe(slet.id === undefined ? [] : liste.filter(({ id }) => id !== slet.id));
            dialog.current?.close();
          }}>{s.bekraeft}</button>
        </div>
      </dialog>
    </div>
  );
}
