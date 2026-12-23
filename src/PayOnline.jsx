import { useEffect, useState } from 'react';
import { CreditCard, Loader2 } from 'lucide-react';
import { loadMyDue, oneOffEnabled, onlinePaymentsEnabled, startDebit, startPayment } from './payApi';
import DebitCard from './DebitCard.jsx';
import PayPanel from './PayPanel.jsx';
import { rm } from './pay';

/** Sponsor portal: pay the months still owed online. Shows nothing until online payments are switched on. */
export default function PayOnline() {
  const [state, setState] = useState({ phase: onlinePaymentsEnabled() ? 'loading' : 'off', due: [], error: '' });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!onlinePaymentsEnabled()) return;
    loadMyDue().then(r => setState({ phase: r?.status === 'ok' ? 'ready' : 'off', due: r?.due || [], debit: r?.debit, error: '' })).catch(e => setState({ phase: 'error', due: [], error: e.message }));
  }, []);

  const pay = async (items, channel) => {
    const result = await startPayment({ via: 'portal', items, channel });
    if (result?.configured === false) throw new Error('Bayaran dalam talian belum dibuka. Sila hubungi Syria Care.');
    if (!result?.url) throw new Error('Pintu bayaran tidak dapat dihubungi. Sila cuba lagi.');
    window.location.assign(result.url);
    return new Promise(() => {});
  };

  const startMandate = async ({ idType, idNumber }) => {
    const result = await startDebit({ via: 'portal', idType, idNumber });
    if (result?.configured === false) throw new Error('Pendaftaran dalam talian belum dibuka. Sila hubungi Syria Care.');
    if (!result?.url) throw new Error('Pintu pendaftaran tidak dapat dihubungi. Sila cuba lagi.');
    window.location.assign(result.url);
    return new Promise(() => {});
  };

  if (state.phase === 'off') return null;
  if (state.phase === 'loading') return <div className="card flex items-center gap-2 p-4 text-sm text-slate-500" role="status"><Loader2 size={15} className="animate-spin" />Menyemak bayaran tertunggak…</div>;
  if (state.phase === 'error') return <div className="card p-4 text-xs text-slate-500">Bayaran dalam talian tidak dapat dimuatkan sekarang. {state.error}</div>;

  const total = state.due.reduce((s, d) => s + Number(d.amount), 0);
  if (!oneOffEnabled()) return <DebitCard debit={state.debit} onStart={startMandate} />;
  const debitCard = <DebitCard debit={state.debit} onStart={startMandate} />;
  if (!state.due.length) return <div className="space-y-4">{debitCard}<div className="card flex items-center gap-3 p-4"><CreditCard size={20} className="text-emerald-600" /><p className="text-sm text-slate-600">Tiada bayaran tertunggak. Jazakallahu khairan atas sokongan anda.</p></div></div>;
  return <div className="space-y-4">{debitCard}<section className="card p-4 sm:p-5" aria-label="Bayar dalam talian">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-3"><CreditCard size={20} className="mt-0.5 text-[#135d6f]" /><div><h2 className="text-sm font-bold text-slate-800">Bayar dalam talian</h2><p className="mt-0.5 text-xs text-slate-500">{state.due.length} bulan belum dibayar, jumlah {rm(total)}.</p></div></div>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="btn btn-primary">{open ? 'Tutup' : 'Bayar sekarang'}</button>
    </div>
    {open && <div className="mt-4 border-t border-slate-100 pt-4"><PayPanel due={state.due} onPay={pay} /></div>}
  </section></div>;
}
