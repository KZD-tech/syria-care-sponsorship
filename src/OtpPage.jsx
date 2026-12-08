import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MailCheck } from 'lucide-react';
import { sendLoginOtp, verifyLoginOtp } from './auth';

const RESEND_SECONDS = 45;

/** Second step of sign-in: the 6-digit code emailed to the account. `onVerified` runs once the server accepts it. */
export default function OtpPage({ onVerified, onLogout }) {
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(true);
  const [wait, setWait] = useState(0);
  const started = useRef(false);

  const send = useCallback(async () => {
    setSending(true); setError('');
    const r = await sendLoginOtp();
    setSending(false);
    if (r.success && r.required === false) { onVerified(); return; }
    if (!r.success) { setError(r.error); return; }
    setSentTo(r.sent_to || ''); setWait(RESEND_SECONDS); setCode('');
  }, [onVerified]);

  useEffect(() => { if (started.current) return; started.current = true; send(); }, [send]);
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait(w => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = async e => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) { setError('Masukkan kod 6 digit.'); return; }
    setBusy(true); setError('');
    const r = await verifyLoginOtp(code);
    setBusy(false);
    if (r.success) onVerified(); else setError(r.error);
  };

  return <main className="grid min-h-screen place-items-center bg-gradient-to-br from-[#f4f8f9] via-[#eaf3f5] to-[#d9eaee] p-4">
    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200/70 sm:p-8">
      <img src="/syria-care-logo.png" alt="Syria Care" className="mx-auto mb-5 h-auto w-[150px]" />
      <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-teal-50 text-[#135d6f]"><MailCheck size={24} /></div>
      <h1 className="text-xl font-bold text-slate-800">Sahkan log masuk</h1>
      <p className="mt-1 text-sm text-slate-500">{sending && !sentTo ? 'Menghantar kod ke emel anda…' : sentTo ? `Kami hantar kod 6 digit ke ${sentTo}. Kod sah 10 minit.` : 'Kod 6 digit akan dihantar ke emel akaun anda.'}</p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <label className="block text-xs font-semibold text-slate-600">Kod pengesahan
          <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="Kod pengesahan" className="input mt-1.5 text-center font-mono text-2xl tracking-[0.5em]" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="······" />
        </label>
        {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        <button className="btn btn-primary w-full justify-center" disabled={busy || code.length !== 6}>{busy ? <><Loader2 size={16} className="animate-spin" />Mengesahkan…</> : 'Sahkan'}</button>
      </form>
      <div className="mt-4 flex items-center justify-between text-xs">
        <button type="button" onClick={send} disabled={sending || wait > 0} className="font-semibold text-teal-700 hover:underline disabled:text-slate-400 disabled:no-underline">{wait > 0 ? `Hantar semula kod (${wait}s)` : 'Hantar semula kod'}</button>
        <button type="button" onClick={onLogout} className="font-semibold text-slate-500 hover:underline">Log keluar</button>
      </div>
    </div>
  </main>;
}
