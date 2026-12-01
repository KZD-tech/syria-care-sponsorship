import { useMemo, useState } from 'react';
import { Check, Loader2, RefreshCw } from 'lucide-react';
import { latestRenewal, proposeRenewal, renewalState } from './renewal';
import { TODAY, addMonths } from './domain';

const MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const day = iso => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : '');

/** Lets staff set the new contract for the children a sponsor agreed to continue: start date and length, with the new end date shown. */
export function RenewDialog({ request, orphans, today = TODAY, onConfirm, onClose }) {
  const initial = useMemo(() => proposeRenewal(request, orphans, today).map(p => ({ code: p.code, name: p.orphan.name, autoDebit: p.autoDebit, startDate: p.startDate, durationMonths: p.durationMonths })), [request, orphans, today]);
  const [plans, setPlans] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (code, patch) => setPlans(list => list.map(p => (p.code === code ? { ...p, ...patch } : p)));
  const invalid = plans.some(p => !/^\d{4}-\d{2}-\d{2}$/.test(p.startDate));
  const confirm = async () => {
    setBusy(true); setError('');
    try { await onConfirm(plans.map(p => ({ code: p.code, startDate: p.startDate, durationMonths: Number(p.durationMonths), endDate: addMonths(p.startDate, Number(p.durationMonths)) }))); }
    catch (e) { setError(e.message); setBusy(false); }
  };
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Lanjutkan tajaan" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
      <h2 className="text-lg font-bold">Lanjutkan tajaan</h2>
      <p className="mt-1 text-xs text-slate-400">Penaja bersetuju menyambung. Semak tarikh dan tempoh kontrak baharu. Sejarah tajaan direkod sebagai "diperbaharui".</p>
      {plans.length === 0 && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Anak-anak dalam jawapan ini tidak lagi ditaja oleh penaja ini, jadi tiada apa yang boleh dilanjutkan.</p>}
      <ul className="mt-4 space-y-3">{plans.map(p => <li key={p.code} className="rounded-xl border border-slate-100 p-3">
        <div className="flex items-baseline justify-between gap-2"><p className="text-sm font-semibold">{p.name} <span className="text-[11px] font-normal text-slate-400">{p.code}</span></p>{p.autoDebit && <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">AutoInfaq / SI</span>}</div>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <label className="text-[11px] font-semibold text-slate-500">Tarikh mula<input aria-label={`Tarikh mula ${p.name}`} type="date" className="input mt-1 !py-2 text-xs" value={p.startDate} onChange={e => set(p.code, { startDate: e.target.value })} /></label>
          <label className="text-[11px] font-semibold text-slate-500">Tempoh<select aria-label={`Tempoh ${p.name}`} className="input mt-1 !py-2 text-xs" value={p.durationMonths} onChange={e => set(p.code, { durationMonths: Number(e.target.value) })}><option value={6}>6 bulan</option><option value={12}>12 bulan</option></select></label>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">Tamat: <strong>{/^\d{4}-\d{2}-\d{2}$/.test(p.startDate) ? day(addMonths(p.startDate, Number(p.durationMonths))) : '-'}</strong></p>
        {p.autoDebit && <p className="mt-1 text-[11px] text-violet-700">Maklumkan AutoInfaq atau pihak bank tentang tempoh baharu ini.</p>}
      </li>)}</ul>
      {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
      <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={onClose} className="btn btn-light text-xs">Batal</button><button type="button" disabled={busy || invalid || !plans.length} onClick={confirm} className="btn btn-primary text-xs disabled:opacity-50">{busy ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}Lanjutkan {plans.length} anak</button></div>
    </div>
  </div>;
}

/** Profile card: what the sponsor answered to the renewal question, and what staff still have to do. */
export default function RenewalAnswers({ sponsor, renewals, orphans, canWrite = true, onRenew, onHandled, today = TODAY, now = Date.now() }) {
  const request = latestRenewal(renewals, sponsor.id);
  const [dialog, setDialog] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!request) return null;
  const state = renewalState(request, now);
  const hasAuto = request.children.some(c => c.auto_debit);
  const handled = Boolean(request.handledAt);
  const answered = state === 'agreed' || state === 'declined';
  const [label, tone] = {
    sent: ['Menunggu jawapan', 'bg-slate-100 text-slate-600'],
    expired: ['Pautan tamat tanpa jawapan', 'bg-rose-50 text-rose-700'],
    agreed: ['Bersetuju menyambung', 'bg-emerald-50 text-emerald-700'],
    declined: ['Tidak menyambung', 'bg-slate-100 text-slate-700'],
  }[state] || ['', ''];

  const markDone = async () => { setBusy(true); setError(''); try { await onHandled(request); } catch (e) { setError(e.message); } setBusy(false); };
  const confirmRenew = async plans => { await onRenew(request, plans); setDialog(false); };

  return <section className="card p-5 sm:p-6" aria-label="Jawapan sambung tajaan">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-sm font-bold">Jawapan Sambung Tajaan</h2><p className="mt-1 text-xs text-slate-400">{answered ? `Dijawab pada ${day(request.respondedAt)}` : state === 'sent' ? `Pautan sah sehingga ${day(String(request.expiresAt).slice(0, 10))}` : `Pautan tamat pada ${day(String(request.expiresAt).slice(0, 10))}`}</p></div>
      <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone}`}>{label}{answered && handled ? ' · selesai' : ''}</span>
    </div>
    <ul className="mt-3 divide-y divide-slate-100 text-xs">{request.children.map(c => <li key={c.code} className="flex items-baseline justify-between gap-3 py-2"><span className="font-medium text-slate-700">{c.name} <span className="font-normal text-slate-400">{c.code}</span>{c.auto_debit && <span className="ml-1.5 rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">AutoInfaq / SI</span>}</span><span className="text-slate-400">tamat {day(c.end_date)}</span></li>)}</ul>
    {request.note && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600"><span className="font-semibold text-slate-700">Catatan penaja:</span> {request.note}</p>}
    {state === 'declined' && hasAuto && !handled && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800"><strong>Hentikan potongan.</strong> Maklumkan AutoInfaq atau pihak bank supaya tiada potongan dibuat selepas tempoh tajaan tamat, kemudian tandakan selesai.</p>}
    {handled && <p className="mt-3 text-[11px] text-slate-400">{state === 'agreed' ? 'Tajaan dilanjutkan' : 'Diuruskan'}{request.handledName ? ` oleh ${request.handledName}` : ''} pada {day(String(request.handledAt).slice(0, 10))}.</p>}
    {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
    {canWrite && answered && !handled && <div className="mt-4 flex flex-wrap gap-2">
      {state === 'agreed' && <button type="button" onClick={() => setDialog(true)} className="btn btn-primary text-xs"><RefreshCw size={14} />Lanjutkan tajaan</button>}
      {state === 'declined' && <button type="button" disabled={busy} onClick={markDone} className="btn btn-primary text-xs disabled:opacity-50">{busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}Tandakan selesai</button>}
      {state === 'agreed' && <button type="button" disabled={busy} onClick={markDone} className="btn btn-light text-xs disabled:opacity-50" title="Jika tajaan sudah dilanjutkan dengan cara lain">Tandakan selesai tanpa melanjutkan</button>}
    </div>}
    {dialog && <RenewDialog request={request} orphans={orphans} today={today} onConfirm={confirmRenew} onClose={() => setDialog(false)} />}
  </section>;
}
