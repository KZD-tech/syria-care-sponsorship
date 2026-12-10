import { useState } from 'react';
import { CalendarClock, CheckCircle2, Clock, Loader2, Sparkles } from 'lucide-react';
import { rm } from './pay';

const STATUS = {
  waiting: ['Menunggu kelulusan bank', 'Bank sedang menyemak kebenaran anda (biasanya 3 hingga 5 hari bekerja). Tiada tindakan lanjut diperlukan.', Clock, 'text-amber-500'],
  active: ['Potongan bulanan aktif', 'Bayaran tajaan akan ditolak secara automatik daripada akaun bank anda setiap bulan.', CheckCircle2, 'text-emerald-600'],
};

/**
 * Monthly Direct Debit (FPX e-mandate) offer. `debit` comes from pay_view / pay_due_mine: { amount, children, has_id, mandate }.
 * `onStart({ idType, idNumber })` starts the enrolment (throws an Error with a readable message on failure).
 */
export default function DebitCard({ debit, onStart, showEmpty = false }) {
  const [open, setOpen] = useState(false);
  const [idType, setIdType] = useState(1);
  const [idNumber, setIdNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!debit || !(Number(debit.amount) > 0)) {
    if (!showEmpty || debit?.mandate?.status === 'waiting' || debit?.mandate?.status === 'active') return null;
    return <section className="card p-6 text-center" aria-label="Potongan bulanan automatik"><p className="text-sm font-semibold text-slate-700">Tiada tajaan aktif untuk didaftarkan</p><p className="mt-1.5 text-xs leading-relaxed text-slate-500">Potongan bulanan hanya boleh didaftarkan untuk anak yang tajaannya masih berjalan. Sila hubungi Syria Care jika anda rasa ini tidak betul.</p></section>;
  }
  const live = STATUS[debit.mandate?.status];
  if (live) {
    const [title, text, Icon, tone] = live;
    return <section className="card flex items-start gap-3 p-4 sm:p-5" aria-label="Potongan bulanan automatik">
      <Icon size={20} className={`mt-0.5 shrink-0 ${tone}`} aria-hidden="true" />
      <div><h2 className="text-sm font-bold text-slate-800">{title}</h2><p className="mt-1 text-xs leading-relaxed text-slate-500">{text} Jumlah bulanan: {rm(debit.mandate.amount)}.</p></div>
    </section>;
  }

  const submit = async () => {
    setBusy(true); setError('');
    try { await onStart({ idType, idNumber }); }
    catch (e) { setError(e.message || 'Pendaftaran tidak dapat dimulakan.'); setBusy(false); }
  };

  return <section className="overflow-hidden rounded-2xl border border-[#135d6f] bg-white shadow-lg shadow-teal-900/10 ring-4 ring-teal-100" aria-label="Potongan bulanan automatik">
    <div className="bg-gradient-to-br from-[#135d6f] to-[#0e4655] p-5 text-white sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide"><Sparkles size={12} aria-hidden="true" />Paling mudah</span>
        <span className="rounded-lg bg-white px-2.5 py-1.5"><img src="/directdebit-logo.png" alt="DirectDebit" width="980" height="200" className="h-5 w-auto sm:h-6" /></span>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <CalendarClock size={26} className="mt-0.5 shrink-0 text-teal-100" aria-hidden="true" />
          <div className="min-w-0"><h2 className="text-lg font-bold leading-tight">Potongan bulanan automatik</h2><p className="mt-1 text-sm leading-relaxed text-teal-50">Daftar sekali, kemudian <strong className="text-white">{rm(debit.amount)}</strong> ditolak setiap bulan. Tidak perlu bayar manual lagi.</p></div>
        </div>
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="inline-flex w-full items-center justify-center rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#135d6f] shadow-md transition hover:bg-teal-50 sm:w-auto">{open ? 'Tutup' : 'Daftar'}</button>
      </div>
    </div>
    <div className="border-t border-teal-100 bg-slate-50/60 px-5 py-3.5 sm:px-6">
      <p className="text-[11px] font-semibold text-slate-500">Menyokong bank-bank utama di Malaysia</p>
      <img src="/bank-logos.png" alt="Logo bank yang menyokong DirectDebit, termasuk Maybank, CIMB, Bank Islam, RHB, Public Bank, AmBank, Bank Rakyat dan BSN" width="641" height="267" loading="lazy" className="mt-2 h-auto w-full max-w-md" />
    </div>
    {open && <div className="space-y-3 p-4 sm:p-5">
      <ul className="divide-y divide-slate-100 text-sm">
        {(debit.children || []).map(c => <li key={c.code || c.name} className="flex justify-between gap-3 py-1.5"><span className="text-slate-700">{c.name}</span><span className="font-semibold text-slate-800">{rm(c.amount)}</span></li>)}
      </ul>
      {!debit.has_id && <div className="space-y-2">
        <div className="flex gap-4 text-xs text-slate-600">
          <label className="flex items-center gap-1.5"><input type="radio" name="idtype" checked={idType === 1} onChange={() => setIdType(1)} className="accent-[#135d6f]" />No. kad pengenalan</label>
          <label className="flex items-center gap-1.5"><input type="radio" name="idtype" checked={idType === 3} onChange={() => setIdType(3)} className="accent-[#135d6f]" />Pasport</label>
        </div>
        <input value={idNumber} onChange={e => setIdNumber(e.target.value)} aria-label={idType === 1 ? 'Nombor kad pengenalan' : 'Nombor pasport'} placeholder={idType === 1 ? '12 digit, cth 900101145678' : 'Nombor pasport'} className="input w-full" autoComplete="off" />
        <p className="text-[11px] text-slate-400">Diperlukan oleh bank untuk kebenaran potongan. Ia dihantar kepada Bayarcash dan tidak disimpan oleh Syria Care.</p>
      </div>}
      <ul className="list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-slate-500">
        <li>Anda akan dibawa ke bank anda untuk memberi kebenaran (e-mandat FPX).</li>
        <li>Caj pendaftaran RM1.00 oleh bank dikenakan sekali dan tidak dikembalikan.</li>
        <li>Kelulusan bank mengambil 3 hingga 5 hari bekerja. Potongan pertama dibuat selepas itu.</li>
        <li>Potongan dibuat secara automatik pada awal setiap bulan dan tarikhnya tidak boleh dipilih. Pastikan baki akaun mencukupi pada waktu itu.</li>
        <li>Jika potongan gagal, bank akan mencuba sekali lagi pada 25 hingga 28 haribulan.</li>
      </ul>
      <p className="rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-800" data-testid="debit-date-note"><strong>Perhatian:</strong> tarikh potongan ditetapkan oleh sistem bank pada awal bulan dan tidak boleh dipilih. Jika gaji anda masuk lewat, kami cadangkan terus membayar secara manual.</p>
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs leading-relaxed text-rose-600">{error}</p>}
      <button type="button" onClick={submit} disabled={busy || (!debit.has_id && !idNumber.trim())} className="btn btn-primary w-full justify-center">{busy ? <><Loader2 size={16} className="animate-spin" />Memproses…</> : `Daftar potongan ${rm(debit.amount)} sebulan`}</button>
    </div>}
  </section>;
}
