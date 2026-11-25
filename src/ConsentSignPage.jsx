import { useEffect, useState } from 'react';
import { Check, Download, FileText, Loader2, ShieldCheck } from 'lucide-react';
import SignatureField from './SignatureField.jsx';
import { viewConsent, signConsent } from './consentApi';
import { agreementIntro, amountLabel, CONTACT, sponsorTerms, TERMS_LEAD } from './consentTerms';
import { longDate, validateSignature } from './consent';
import { downloadProfilePDF, previewProfilePDF } from './lazyPdf.js';
import { openPdfInNewTab } from './openPdf.js';

const dayText = iso => (iso ? longDate(`${iso}T00:00:00`) : '');
const rich = (segments, key) => segments.map((s, i) => (typeof s === 'string' ? s : <strong key={`${key}-${i}`} className="font-semibold text-slate-800">{s.t}</strong>));

const MESSAGES = {
  invalid: ['Pautan tidak sah', 'Pautan ini tidak dikenali. Sila semak bahawa anda menyalin keseluruhan pautan, atau minta pautan baharu daripada Syria Care.'],
  expired: ['Pautan telah tamat tempoh', 'Sila minta pautan baharu daripada Syria Care.'],
  revoked: ['Pautan telah dibatalkan', 'Syria Care telah menggantikan pautan ini. Sila gunakan pautan terkini yang dihantar kepada anda, atau minta yang baharu.'],
};

function Shell({ children }) {
  return <main className="min-h-screen bg-[#f4f8f9] px-4 py-6 sm:py-10">
    <div className="mx-auto max-w-xl">
      <img src="/syria-care-logo.png" alt="Syria Care" className="mx-auto h-auto w-[150px]" />
      {children}
      <p className="mt-6 text-center text-[11px] leading-relaxed text-slate-400">Maklumat anak tajaan adalah sulit. Jangan kongsikan pautan ini kepada orang lain.<br />Pertanyaan: {CONTACT.email} · {CONTACT.phone}</p>
    </div>
  </main>;
}

/** Public page a sponsor opens from the link: read the profile and terms, then sign. No login. */
export default function ConsentSignPage({ token }) {
  const [view, setView] = useState({ phase: token ? 'loading' : 'invalid', data: null });
  const [name, setName] = useState('');
  const [signature, setSignature] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pdfError, setPdfError] = useState('');

  useEffect(() => {
    document.title = 'Persetujuan Penaja - Syria Care';
    const meta = document.createElement('meta');
    meta.name = 'robots'; meta.content = 'noindex, nofollow, noarchive';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  const load = async () => {
    try {
      const data = await viewConsent(token);
      setView({ phase: data?.status || 'invalid', data });
      if (data?.snapshot?.sponsor?.name) setName(current => current || data.snapshot.sponsor.name);
    } catch (e) { setView({ phase: 'error', data: null, message: e.message }); }
  };
  useEffect(() => { if (token) load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const { phase, data } = view;
  const orphan = data?.snapshot?.orphan || {};
  const sponsor = data?.snapshot?.sponsor || {};
  const rm = amountLabel(orphan.monthlyAmount || sponsor.monthly);

  const openPdf = async withSignature => {
    setPdfError('');
    const sig = withSignature ? { dataUrl: data.signature, name: data.signer_name, signedAt: data.signed_at } : null;
    try {
      await openPdfInNewTab({ title: `Profil ${orphan.name || ''}`, filename: `Profil-${orphan.scCode || orphan.id || 'anak'}.pdf`, makeUrl: () => previewProfilePDF(orphan, sponsor, sig), download: () => downloadProfilePDF(orphan, sponsor, sig) });
    } catch { setPdfError('PDF tidak dapat dijana. Sila cuba lagi.'); }
  };

  const submit = async e => {
    e.preventDefault();
    const problem = validateSignature({ agreed, signature, name });
    if (problem) { setError(problem); return; }
    setBusy(true); setError('');
    try {
      const res = await signConsent({ token, name: name.trim(), signature });
      if (res?.status === 'signed' || res?.status === 'already_signed') await load();
      else if (res?.status === 'bad_name') setError('Sila masukkan nama penuh yang sah.');
      else if (res?.status === 'bad_signature') setError('Tandatangan tidak dapat diterima. Sila padam dan cuba lagi.');
      else setView({ phase: res?.status || 'invalid', data: null });
    } catch (err) { setError(`${err.message} Sila cuba lagi.`); }
    setBusy(false);
  };

  if (phase === 'loading') return <Shell><div role="status" className="mt-10 flex flex-col items-center gap-3 text-sm text-slate-500"><Loader2 className="animate-spin text-teal-600" />Memuatkan dokumen...</div></Shell>;
  if (phase === 'error') return <Shell><div role="alert" className="card mt-8 p-6 text-center"><h1 className="text-lg font-bold">Tidak dapat dimuatkan</h1><p className="mt-2 text-sm text-slate-500">{view.message}</p><button onClick={() => { setView({ phase: 'loading', data: null }); load(); }} className="btn btn-primary mt-4">Cuba lagi</button></div></Shell>;
  if (MESSAGES[phase]) return <Shell><div className="card mt-8 p-6 text-center"><h1 className="text-lg font-bold">{MESSAGES[phase][0]}</h1><p className="mt-2 text-sm leading-relaxed text-slate-500">{MESSAGES[phase][1]}</p></div></Shell>;

  const summary = [
    ['Anak tajaan', `${orphan.name || ''}${orphan.scCode || orphan.id ? ` (${orphan.scCode || orphan.id})` : ''}`],
    ['Lokasi', orphan.location],
    ['Tempoh tajaan', orphan.startDate && orphan.endDate ? `${dayText(orphan.startDate)} hingga ${dayText(orphan.endDate)}` : ''],
    ['Bayaran bulanan', Number(orphan.monthlyAmount || sponsor.monthly) > 0 ? `RM ${Number(orphan.monthlyAmount || sponsor.monthly).toLocaleString('ms-MY')}` : ''],
    ['Penaja', sponsor.name],
  ].filter(([, v]) => v);

  const header = <div className="mt-6 text-center"><p className="eyebrow text-teal-600">Program tajaan anak yatim</p><h1 className="mt-1 text-2xl font-bold">Persetujuan Penaja</h1></div>;
  const summaryCard = <section className="card mt-5 p-5"><dl className="space-y-3">{summary.map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5"><dt className="text-xs text-slate-400">{k}</dt><dd className="text-sm font-semibold text-slate-800">{v}</dd></div>)}</dl>
    <button type="button" onClick={() => openPdf(phase === 'signed')} className="btn btn-light mt-4 w-full text-xs"><FileText size={15} />{phase === 'signed' ? 'Lihat salinan bertandatangan (PDF)' : 'Lihat profil penuh (PDF)'}</button>
    {pdfError && <p role="alert" className="mt-2 text-xs text-red-600">{pdfError}</p>}</section>;

  if (phase === 'signed') return <Shell>
    <div className="mt-6 rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200/70">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-600"><Check size={28} /></div>
      <h1 className="mt-4 text-xl font-bold">Terima kasih, persetujuan diterima</h1>
      <p className="mt-2 text-sm text-slate-500">Ditandatangani oleh <strong className="text-slate-700">{data.signer_name}</strong> pada {new Date(data.signed_at).toLocaleString('ms-MY', { dateStyle: 'long', timeStyle: 'short' })}.</p>
      <button type="button" onClick={() => openPdf(true)} className="btn btn-primary mt-5 w-full"><Download size={16} />Muat turun salinan bertandatangan</button>
    </div>
    {summaryCard}
  </Shell>;

  return <Shell>
    {header}
    <p className="mt-2 text-center text-sm text-slate-500">Sila semak maklumat di bawah, kemudian sahkan persetujuan anda dengan tandatangan.</p>
    {summaryCard}
    <section className="card mt-4 p-5">
      <h2 className="text-sm font-bold">Syarat tajaan</h2>
      <p className="mt-3 text-[13px] leading-relaxed text-slate-600">{rich(agreementIntro(sponsor.name || 'penaja'), 'intro')}</p>
      <p className="mt-3 text-[13px] text-slate-600">{TERMS_LEAD}</p>
      <ol className="mt-2 list-decimal space-y-2 pl-5 text-[13px] leading-relaxed text-slate-600">{sponsorTerms(rm).map((t, i) => <li key={i}>{rich(t, `t${i}`)}</li>)}</ol>
    </section>
    <form onSubmit={submit} className="card mt-4 p-5" noValidate>
      <h2 className="text-sm font-bold">Tandatangan</h2>
      <label className="mt-3 block text-xs font-semibold text-slate-600">Nama penuh penaja<input aria-label="Nama penuh penaja" className="input mt-1.5" value={name} onChange={e => setName(e.target.value)} maxLength={120} autoComplete="name" /></label>
      <div className="mt-4"><SignatureField name={name} onChange={setSignature} /></div>
      <label className="mt-4 flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-600"><input type="checkbox" aria-label="Saya bersetuju" checked={agreed} onChange={e => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#135d6f]" /><span>Saya telah membaca profil dan syarat di atas, dan bersetuju menaja anak yatim ini serta memberi kebenaran kepada Syria Care memproses maklumat saya bagi tujuan pengurusan tajaan.</span></label>
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-600">{error}</p>}
      <button disabled={busy} className="btn btn-primary mt-4 w-full">{busy ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}{busy ? 'Menghantar...' : 'Setuju & Tandatangan'}</button>
      <p className="mt-3 text-center text-[11px] text-slate-400">Pautan ini sah sehingga {dayText(data?.expires_at?.slice(0, 10))}.</p>
    </form>
  </Shell>;
}
