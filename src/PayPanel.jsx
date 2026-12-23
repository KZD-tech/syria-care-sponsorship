import { useMemo, useState } from 'react';
import { Loader2, Lock } from 'lucide-react';
import { PAY_CHANNELS, allKeys, groupDue, rm, selectedItems, selectedTotal, ymLabel } from './pay';

/**
 * Choose which months to pay and how. Used on the public pay page and in the sponsor portal.
 * `onPay(items, channel)` should start the payment (and throw an Error with a readable message on failure).
 * `methods` (optional) is rendered under the total as "Pilih kaedah pembayaran": that node (Direct Debit), then ATAU, then the FPX box.
 */
export default function PayPanel({ due, onPay, methods }) {
  const groups = useMemo(() => groupDue(due), [due]);
  const [selected, setSelected] = useState(() => allKeys(due));
  const [channel, setChannel] = useState(PAY_CHANNELS[0].id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const total = selectedTotal(due, selected);
  const count = selected.size;
  const toggle = key => setSelected(prev => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const toggleChild = g => setSelected(prev => {
    const next = new Set(prev);
    const all = g.months.every(m => next.has(m.key));
    g.months.forEach(m => (all ? next.delete(m.key) : next.add(m.key)));
    return next;
  });

  const submit = async () => {
    setBusy(true); setError('');
    try { await onPay(selectedItems(due, selected), channel); }
    catch (e) { setError(e.message || 'Bayaran tidak dapat dimulakan.'); setBusy(false); }
  };

  if (!groups.length) return <div className="card p-6 text-center"><p className="text-sm font-semibold text-slate-700">Tiada bayaran tertunggak</p><p className="mt-1.5 text-xs leading-relaxed text-slate-500">Semua tajaan anda yang dibayar secara manual telah dijelaskan. Jazakallahu khairan atas sokongan anda.</p></div>;

  const fpxBox = <div className="card p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><h2 className="text-sm font-bold text-slate-800">Bayar melalui {PAY_CHANNELS[0].label}</h2><p className="mt-1 text-xs leading-relaxed text-slate-500">{PAY_CHANNELS[0].hint}.</p></div>
          <span className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"><img src="/fpx-logo.png" alt="FPX" width="993" height="332" className="h-5 w-auto sm:h-6" /></span>
        </div>
      </div>;

  const totalBar = <div className="card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
      <div><p className="text-xs text-slate-500">{count} bulan dipilih</p><p className="text-xl font-bold text-slate-800" aria-live="polite">{rm(total)}</p></div>
      <button type="button" onClick={submit} disabled={busy || !count} className="btn btn-primary min-w-[170px] justify-center">{busy ? <><Loader2 size={16} className="animate-spin" />Memproses…</> : <><Lock size={15} />Bayar {rm(total)}</>}</button>
    </div>;
  const errorBox = error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs leading-relaxed text-rose-600">{error}</p>;
  const note = <p className="text-center text-[11px] leading-relaxed text-slate-400">Anda akan dibawa ke halaman bayaran selamat Bayarcash. Syria Care tidak menyimpan maklumat kad atau akaun bank anda.</p>;

  return <div className="space-y-4">
    {groups.map(g => {
      const all = g.months.every(m => selected.has(m.key));
      return <section key={g.orphanId} className="card p-4 sm:p-5" aria-label={`Bayaran ${g.name}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><h2 className="text-sm font-bold text-slate-800">{g.name}</h2>{g.code && <p className="mt-0.5 text-[11px] text-slate-400">{g.code}</p>}</div>
          {g.months.length > 1 && <button type="button" onClick={() => toggleChild(g)} className="shrink-0 text-xs font-semibold text-teal-700 hover:underline">{all ? 'Nyahpilih semua' : 'Pilih semua'}</button>}
        </div>
        <ul className="mt-3 divide-y divide-slate-100">
          {g.months.map(m => <li key={m.key}>
            <label className="flex cursor-pointer items-center gap-3 py-2.5 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-[#135d6f]" checked={selected.has(m.key)} onChange={() => toggle(m.key)} aria-label={`${g.name} ${ymLabel(m.ym)}`} />
              <span className="flex-1 text-slate-700">{ymLabel(m.ym)}{m.overdue && <span className="ml-2 rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">Tertunggak</span>}</span>
              <span className="font-semibold text-slate-800">{rm(m.amount)}</span>
            </label>
          </li>)}
        </ul>
      </section>;
    })}

    {!methods && (PAY_CHANNELS.length > 1
      ? <fieldset className="card p-4 sm:p-5">
        <legend className="sr-only">Kaedah bayaran</legend>
        <p className="text-xs font-semibold text-slate-600">Bayar menggunakan</p>
        <div role="radiogroup" aria-label="Kaedah bayaran" className="mt-3 grid gap-2 sm:grid-cols-3">
          {PAY_CHANNELS.map(c => <label key={c.id} className={`cursor-pointer rounded-xl border p-3 text-left ${channel === c.id ? 'border-[#135d6f] bg-teal-50' : 'border-slate-200 hover:bg-slate-50'}`}>
            <input type="radio" name="channel" className="sr-only" checked={channel === c.id} onChange={() => setChannel(c.id)} aria-label={c.label} />
            <span className="block text-sm font-bold text-slate-800">{c.label}</span>
            <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{c.hint}</span>
          </label>)}
        </div>
      </fieldset>
      : fpxBox)}

    {methods
      ? <>
        {errorBox}
        {totalBar}
        <h2 className="pt-2 text-sm font-bold text-slate-800">Pilih kaedah pembayaran</h2>
        {methods}
        <p className="text-center text-xs font-bold tracking-widest text-slate-400" aria-hidden="true">ATAU</p>
        {fpxBox}
        {note}
      </>
      : <>
        {errorBox}
        {totalBar}
        {note}
      </>}
  </div>;
}
