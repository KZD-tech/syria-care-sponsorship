import { useEffect, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { respondRenewal, viewRenewal } from './renewalApi';
import { CONTACT } from './consentTerms';

const MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const longDate = d => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : '');
const TODAY = () => new Date().toISOString().slice(0, 10);

const MESSAGES = {
  invalid: ['Pautan tidak sah', 'Pautan ini tidak dikenali. Sila semak bahawa anda menyalin keseluruhan pautan, atau hubungi Syria Care.'],
  expired: ['Pautan telah tamat tempoh', 'Sila hubungi Syria Care dan kami akan hantar pautan baharu.'],
  revoked: ['Pautan telah diganti', 'Syria Care telah menghantar pautan yang lebih baharu. Sila gunakan pautan terkini dalam emel atau mesej anda.'],
};

function Shell({ children }) {
  return <main className="min-h-screen bg-[#f4f8f9] px-4 py-6 sm:py-10">
    <div className="mx-auto max-w-xl">
      <img src="/syria-care-logo.png" alt="Syria Care" className="mx-auto h-auto w-[150px]" />
      {children}
      <p className="mt-6 text-center text-[11px] leading-relaxed text-slate-400">Pautan ini peribadi. Jangan kongsikannya kepada orang lain.<br />Pertanyaan: {CONTACT.email} · {CONTACT.phone}</p>
    </div>
  </main>;
}

/** Public page a sponsor opens from the renewal link: see the sponsorships that are ending, then answer "sambung" or "tidak". No login. */
export default function RenewalPage({ token }) {
  const [view, setView] = useState({ phase: token ? 'loading' : 'invalid', data: null });
  const [choice, setChoice] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Sambung Tajaan - Syria Care';
    const meta = document.createElement('meta');
    meta.name = 'robots'; meta.content = 'noindex, nofollow, noarchive';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    if (!token) return;
    viewRenewal(token).then(data => setView({ phase: data?.status || 'invalid', data })).catch(e => setView({ phase: 'error', data: null, message: e.message }));
  }, [token]);

  const { phase, data } = view;
  const children = data?.snapshot?.children || [];
  const sponsorName = data?.snapshot?.sponsor?.name || '';
  const hasAuto = children.some(c => c.auto_debit);

  const submit = async () => {
    setBusy(true); setError('');
    try {
      const result = await respondRenewal({ token, decision: choice, note });
      if (result?.status === 'agreed' || result?.status === 'declined') setView({ phase: result.status, data: { ...data, responded_at: result.responded_at }, fresh: true });
      else if (result?.status === 'already_answered') setView({ phase: 'already', data });
      else setView({ phase: result?.status || 'invalid', data: null });
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  if (phase === 'loading') return <Shell><p role="status" className="mt-10 flex items-center justify-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" />Memuatkan...</p></Shell>;
  if (MESSAGES[phase]) return <Shell><div className="card mt-6 p-6 text-center"><h1 className="text-lg font-bold text-slate-800">{MESSAGES[phase][0]}</h1><p className="mt-2 text-sm leading-relaxed text-slate-500">{MESSAGES[phase][1]}</p></div></Shell>;
  if (phase === 'error') return <Shell><div className="card mt-6 p-6 text-center"><h1 className="text-lg font-bold text-slate-800">Halaman tidak dapat dimuatkan</h1><p role="alert" className="mt-2 text-sm text-slate-500">{view.message || 'Sila cuba lagi sebentar lagi.'}</p></div></Shell>;

  if (phase === 'agreed' || phase === 'declined' || phase === 'already') {
    const agreed = phase === 'agreed' || (phase === 'already' && data?.status === 'agreed');
    return <Shell><div className="card mt-6 p-6">
      <span className={`grid h-11 w-11 place-items-center rounded-xl ${agreed ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>{agreed ? <Check size={22} /> : <X size={22} />}</span>
      <h1 className="mt-4 text-xl font-bold text-slate-800">{view.fresh ? 'Jawapan anda telah diterima' : 'Jawapan anda telah direkodkan'}</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{agreed
        ? 'Jazakallahu khairan atas kesediaan menyambung tajaan. Pasukan Syria Care akan menghubungi anda untuk menyelesaikan kontrak baharu.'
        : 'Terima kasih atas sokongan dan kebaikan tuan/puan selama ini. Semoga Allah membalas dengan sebaik-baik balasan.'}</p>
      {!agreed && hasAuto && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">Bagi tajaan yang dibayar melalui potongan automatik (AutoInfaq atau Arahan Tetap), kami akan memaklumkan pihak berkenaan supaya tiada potongan dibuat selepas tempoh tajaan tamat.</p>}
      {phase === 'already' && <p className="mt-3 text-xs text-slate-400">Jika anda mahu mengubah jawapan, sila hubungi kami di {CONTACT.phone}.</p>}
    </div></Shell>;
  }

  return <Shell>
    <div className="card mt-6 p-6">
      <h1 className="text-xl font-bold text-slate-800">Sambung tajaan anak yatim?</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">Assalamualaikum{sponsorName ? ` ${sponsorName}` : ''}. Tempoh tajaan berikut {children.some(c => c.ended) ? 'telah atau akan tamat' : 'akan tamat tidak lama lagi'}. Adakah tuan/puan ingin menyambungnya dengan kontrak baharu?</p>
      <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-100">
        {children.map(c => <li key={c.code} className="flex items-baseline justify-between gap-3 px-4 py-3"><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800">{c.name}</span><span className="text-[11px] text-slate-400">{c.code}</span></span><span className={`shrink-0 text-xs ${c.end_date < TODAY() ? 'font-semibold text-rose-600' : 'text-slate-500'}`}>{c.end_date < TODAY() ? 'telah tamat' : 'tamat'} {longDate(c.end_date)}</span></li>)}
      </ul>
      {hasAuto && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800"><strong>Potongan automatik.</strong> Sebahagian tajaan ini dibayar melalui AutoInfaq atau Arahan Tetap. Jawapan anda memastikan tiada potongan dibuat selepas tempoh tajaan tamat.</p>}

      <div role="radiogroup" aria-label="Jawapan anda" className="mt-5 grid gap-3 sm:grid-cols-2">
        {[['agree', 'Ya, saya mahu menyambung'], ['decline', 'Tidak, saya tidak menyambung']].map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={choice === value} onClick={() => setChoice(value)}
          className={`rounded-xl border-2 px-4 py-4 text-left text-sm font-semibold transition ${choice === value ? (value === 'agree' ? 'border-[#135d6f] bg-teal-50 text-[#135d6f]' : 'border-slate-500 bg-slate-100 text-slate-700') : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label}</button>)}
      </div>

      {choice && <>
        <label className="mt-4 block text-xs font-semibold text-slate-600">Catatan (pilihan)<textarea aria-label="Catatan" className="input mt-1.5" rows="3" maxLength={300} placeholder={choice === 'agree' ? 'Contoh: sambung 12 bulan' : 'Contoh: sebab atau pesanan kepada pasukan'} value={note} onChange={e => setNote(e.target.value)} /></label>
        {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
        <button type="button" disabled={busy} onClick={submit} className="btn btn-primary mt-4 w-full justify-center disabled:opacity-60">{busy ? <Loader2 size={16} className="animate-spin" /> : null}Hantar jawapan</button>
        <p className="mt-2 text-center text-[11px] text-slate-400">Jawapan hanya boleh dihantar sekali. Anda boleh menghubungi kami jika perlu mengubahnya.</p>
      </>}
    </div>
  </Shell>;
}
