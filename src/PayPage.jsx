import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react';
import { debitStatus, oneOffEnabled, paymentStatus, startDebit, startPayment, viewPay } from './payApi';
import DebitCard from './DebitCard.jsx';
import PayPanel from './PayPanel.jsx';
import { rm } from './pay';
import { CONTACT } from './consentTerms';

const MESSAGES = {
  invalid: ['Pautan tidak sah', 'Pautan ini tidak dikenali. Sila semak bahawa anda menyalin keseluruhan pautan, atau hubungi Syria Care.'],
  expired: ['Pautan telah tamat tempoh', 'Sila hubungi Syria Care dan kami akan hantar pautan baharu.'],
  revoked: ['Pautan telah diganti', 'Syria Care telah menghantar pautan yang lebih baharu. Sila gunakan pautan terkini dalam emel atau mesej anda.'],
};

function useNoIndex(title) {
  useEffect(() => {
    document.title = title;
    const meta = document.createElement('meta');
    meta.name = 'robots'; meta.content = 'noindex, nofollow, noarchive';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [title]);
}

function Shell({ children }) {
  return <main className="min-h-screen bg-[#f4f8f9] px-4 py-6 sm:py-10">
    <div className="mx-auto max-w-xl">
      <img src="/syria-care-logo.png" alt="Syria Care" className="mx-auto h-auto w-[150px]" />
      {children}
      <p className="mt-6 text-center text-[11px] leading-relaxed text-slate-400">Pautan ini peribadi. Jangan kongsikannya kepada orang lain.<br />Pertanyaan: {CONTACT.email} · {CONTACT.phone}</p>
    </div>
  </main>;
}

/** Public page opened from the pay link in a reminder: the months still owed, then on to Bayarcash. No login. */
export default function PayPage({ token }) {
  useNoIndex('Bayar Tajaan - Syria Care');
  const [view, setView] = useState({ phase: token ? 'loading' : 'invalid', data: null });

  useEffect(() => {
    if (!token) return;
    viewPay(token).then(data => setView({ phase: data?.status || 'invalid', data })).catch(e => setView({ phase: 'error', data: null, message: e.message }));
  }, [token]);

  const pay = async (items, channel) => {
    let result;
    try { result = await startPayment({ via: 'link', token, items, channel }); }
    catch (e) {
      // The list changed meanwhile (a month was paid): show the fresh list.
      if (/telah berubah/i.test(e.message)) viewPay(token).then(data => setView({ phase: data?.status || 'invalid', data, key: Date.now() })).catch(() => {});
      throw e;
    }
    if (result?.configured === false) throw new Error('Bayaran dalam talian belum dibuka. Sila hubungi Syria Care.');
    if (!result?.url) throw new Error('Pintu bayaran tidak dapat dihubungi. Sila cuba lagi.');
    window.location.assign(result.url);
    return new Promise(() => {}); // stays busy while the browser leaves the page
  };

  const startMandate = async ({ idType, idNumber }) => {
    const result = await startDebit({ via: 'link', token, idType, idNumber });
    if (result?.configured === false) throw new Error('Pendaftaran dalam talian belum dibuka. Sila hubungi Syria Care.');
    if (!result?.url) throw new Error('Pintu pendaftaran tidak dapat dihubungi. Sila cuba lagi.');
    window.location.assign(result.url);
    return new Promise(() => {});
  };

  const { phase, data } = view;
  if (phase === 'loading') return <Shell><p className="mt-10 flex items-center justify-center gap-2 text-sm text-slate-500" role="status"><Loader2 size={16} className="animate-spin" />Memuatkan…</p></Shell>;
  if (phase === 'error') return <Shell><div className="card mt-6 p-6 text-center"><h1 className="text-lg font-bold">Tidak dapat dimuatkan</h1><p className="mt-2 text-sm text-slate-500">{view.message || 'Sila cuba lagi sebentar lagi.'}</p></div></Shell>;
  if (phase !== 'ok') { const [title, text] = MESSAGES[phase] || MESSAGES.invalid; return <Shell><div className="card mt-6 p-6 text-center"><h1 className="text-lg font-bold">{title}</h1><p className="mt-2 text-sm leading-relaxed text-slate-500">{text}</p></div></Shell>; }

  return <Shell>
    <div className="mt-6">
      <p className="eyebrow mb-2 text-teal-600">Tajaan anak yatim</p>
      <h1 className="text-2xl font-bold">Bayar tajaan</h1>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-500">Assalamualaikum {data?.sponsor?.name}. {oneOffEnabled() ? 'Pilih bulan yang ingin dibayar, kemudian pilih kaedah pembayaran.' : 'Daftar potongan bulanan automatik daripada akaun bank anda.'}</p>
    </div>
    <div className="mt-5 space-y-4">
      {oneOffEnabled()
        ? <PayPanel key={view.key || 'first'} due={data?.due || []} onPay={pay} methods={<DebitCard debit={data?.debit} onStart={startMandate} />} />
        : <DebitCard debit={data?.debit} onStart={startMandate} showEmpty />}
    </div>
  </Shell>;
}

const POLL_MS = 4000;
const POLL_TRIES = 15;

/** Where Bayarcash sends the payer back. The page never trusts the address: it asks the server, which asks Bayarcash. */
export function PayResultPage({ order }) {
  useNoIndex('Keputusan Bayaran - Syria Care');
  const [state, setState] = useState({ status: order ? 'checking' : 'unknown', amount: null, tries: 0 });
  const [again, setAgain] = useState(0);

  useEffect(() => {
    if (!order) return undefined;
    let stop = false;
    let timer;
    const check = async tries => {
      try {
        const r = await paymentStatus(order);
        if (stop) return;
        const status = r?.configured === false ? 'unknown' : r?.status || 'unknown';
        setState({ status: status === 'pending' && tries >= POLL_TRIES ? 'slow' : status, amount: r?.amount ?? null, tries });
        if (status === 'pending' && tries < POLL_TRIES) timer = setTimeout(() => check(tries + 1), POLL_MS);
      } catch { if (!stop) setState({ status: 'error', amount: null, tries }); }
    };
    setState({ status: 'checking', amount: null, tries: 0 });
    check(0);
    return () => { stop = true; clearTimeout(timer); };
  }, [order, again]);

  const { status, amount } = state;
  const body = {
    checking: [Clock, 'text-slate-400', 'Mengesahkan bayaran…', 'Sila tunggu sebentar. Jangan tutup halaman ini.'],
    pending: [Clock, 'text-amber-500', 'Menunggu pengesahan bank', 'Bank sedang memproses bayaran anda. Halaman ini akan dikemas kini sendiri.'],
    slow: [Clock, 'text-amber-500', 'Pengesahan mengambil masa', 'Jika wang telah ditolak daripada akaun anda, bayaran akan direkodkan secara automatik apabila bank mengesahkannya. Anda tidak perlu membayar semula.'],
    paid: [CheckCircle2, 'text-emerald-600', 'Bayaran diterima', `Jazakallahu khairan.${amount ? ` Sumbangan ${rm(amount)} telah direkodkan.` : ''} Resit rasmi akan dihantar oleh pasukan Syria Care.`],
    review: [CheckCircle2, 'text-emerald-600', 'Bayaran diterima, sedang disemak', 'Terima kasih. Pasukan Syria Care akan menyemak bayaran anda dan menghubungi anda jika perlu.'],
    failed: [XCircle, 'text-rose-500', 'Bayaran tidak berjaya', 'Tiada bayaran direkodkan. Anda boleh mencuba semula menggunakan pautan dalam emel atau mesej Syria Care.'],
    cancelled: [XCircle, 'text-rose-500', 'Bayaran dibatalkan', 'Tiada bayaran direkodkan. Anda boleh mencuba semula menggunakan pautan dalam emel atau mesej Syria Care.'],
    error: [XCircle, 'text-rose-500', 'Tidak dapat mengesahkan', 'Sambungan terputus. Jika wang telah ditolak, bayaran akan direkodkan secara automatik; sila cuba semak semula sebentar lagi.'],
    unknown: [XCircle, 'text-slate-400', 'Pesanan tidak dijumpai', 'Sila semak pautan, atau hubungi Syria Care jika anda telah membuat bayaran.'],
  }[status] || [];
  const [Icon, tone, title, text] = body;
  return <Shell>
    <div className="card mt-6 p-6 text-center" role="status">
      {Icon && <Icon size={40} className={`mx-auto ${tone} ${status === 'checking' ? 'animate-pulse' : ''}`} aria-hidden="true" />}
      <h1 className="mt-3 text-lg font-bold">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">{text}</p>
      {(status === 'slow' || status === 'error') && <button type="button" onClick={() => setAgain(n => n + 1)} className="btn btn-light mt-4">Semak semula</button>}
      {(status === 'paid' || status === 'review') && <a href="/" className="btn btn-primary mt-4 inline-flex">Kembali</a>}
    </div>
  </Shell>;
}

/** Where Bayarcash sends the payer back after the bank e-mandate. The page asks the server, never the address. */
export function MandateResultPage({ order }) {
  useNoIndex('Pendaftaran Potongan - Syria Care');
  const [state, setState] = useState({ status: order ? 'checking' : 'unknown' });
  const [again, setAgain] = useState(0);

  useEffect(() => {
    if (!order) return undefined;
    let stop = false;
    let timer;
    const check = async tries => {
      try {
        const r = await debitStatus(order);
        if (stop) return;
        const status = r?.configured === false ? 'unknown' : r?.status || 'unknown';
        setState({ status: status === 'created' && tries >= POLL_TRIES ? 'slow' : status, amount: r?.amount ?? null });
        if (status === 'created' && tries < POLL_TRIES) timer = setTimeout(() => check(tries + 1), POLL_MS);
      } catch { if (!stop) setState({ status: 'error' }); }
    };
    setState({ status: 'checking' });
    check(0);
    return () => { stop = true; clearTimeout(timer); };
  }, [order, again]);

  const { status, amount } = state;
  const body = {
    checking: [Clock, 'text-slate-400', 'Mengesahkan pendaftaran…', 'Sila tunggu sebentar. Jangan tutup halaman ini.'],
    created: [Clock, 'text-amber-500', 'Menunggu pengesahan bank', 'Halaman ini akan dikemas kini sendiri.'],
    slow: [Clock, 'text-amber-500', 'Pengesahan mengambil masa', 'Jika anda telah memberi kebenaran di bank, pendaftaran akan direkodkan secara automatik. Anda tidak perlu mendaftar semula.'],
    waiting: [CheckCircle2, 'text-emerald-600', 'Kebenaran diterima', `Jazakallahu khairan. Bank akan meluluskan dalam 3 hingga 5 hari bekerja${amount ? `, kemudian ${rm(amount)} akan ditolak setiap bulan` : ''}. Tiada tindakan lanjut diperlukan.`],
    active: [CheckCircle2, 'text-emerald-600', 'Potongan bulanan aktif', `Jazakallahu khairan.${amount ? ` ${rm(amount)} akan ditolak setiap bulan.` : ''}`],
    failed: [XCircle, 'text-rose-500', 'Pendaftaran tidak berjaya', 'Tiada potongan akan dibuat. Anda boleh mencuba semula menggunakan pautan dalam emel atau mesej Syria Care.'],
    ended: [XCircle, 'text-rose-500', 'Mandat tidak aktif', 'Bank tidak meluluskan atau mandat telah ditamatkan. Anda boleh mendaftar semula atau membayar secara manual.'],
    error: [XCircle, 'text-rose-500', 'Tidak dapat mengesahkan', 'Sambungan terputus. Sila semak semula sebentar lagi.'],
    unknown: [XCircle, 'text-slate-400', 'Pendaftaran tidak dijumpai', 'Sila semak pautan, atau hubungi Syria Care.'],
  }[status] || [];
  const [Icon, tone, title, text] = body;
  return <Shell>
    <div className="card mt-6 p-6 text-center" role="status">
      {Icon && <Icon size={40} className={`mx-auto ${tone} ${status === 'checking' ? 'animate-pulse' : ''}`} aria-hidden="true" />}
      <h1 className="mt-3 text-lg font-bold">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">{text}</p>
      {(status === 'slow' || status === 'error') && <button type="button" onClick={() => setAgain(n => n + 1)} className="btn btn-light mt-4">Semak semula</button>}
      {(status === 'waiting' || status === 'active') && <a href="/" className="btn btn-primary mt-4 inline-flex">Kembali</a>}
    </div>
  </Shell>;
}
