import { useEffect, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { supabase } from './supabase';
import { setNewPassword, validateNewPassword, MIN_PASSWORD } from './auth';

/** Opened from the invitation / reset email: supabase-js turns the link into a session, then the person chooses a password. */
export default function SetPasswordPage() {
  const [state, setState] = useState('checking'); // checking | ready | missing | done
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!supabase) { setState('missing'); return undefined; }
    let alive = true;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => { if (alive && session) setState(s => (s === 'done' ? s : 'ready')); });
    supabase.auth.getSession().then(({ data: { session } }) => { if (alive) setState(s => (session ? (s === 'done' ? s : 'ready') : s)); });
    const timer = setTimeout(() => { if (alive) setState(s => (s === 'checking' ? 'missing' : s)); }, 4000);
    return () => { alive = false; clearTimeout(timer); data.subscription.unsubscribe(); };
  }, []);

  const submit = async e => {
    e.preventDefault();
    const problem = validateNewPassword(password, confirm);
    if (problem) { setError(problem); return; }
    setSaving(true); setError('');
    const result = await setNewPassword(password);
    setSaving(false);
    if (!result.success) { setError(result.error); return; }
    setState('done');
    setTimeout(() => { window.location.assign('/'); }, 1200);
  };

  const shell = body => <main className="grid min-h-screen place-items-center bg-[#f4f8f9] p-4"><div className="card w-full max-w-md p-6 sm:p-8">
    <img src="/syria-care-logo.png" alt="Syria Care" className="mx-auto h-auto w-[150px]" />{body}</div></main>;

  if (state === 'checking') return shell(<p role="status" className="mt-8 flex items-center justify-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" />Menyemak pautan...</p>);
  if (state === 'missing') return shell(<><h1 className="mt-6 text-lg font-bold text-slate-800">Pautan tidak sah atau telah tamat tempoh</h1>
    <p className="mt-2 text-sm leading-relaxed text-slate-500">Minta pautan baharu daripada Syria Care, atau gunakan "Lupa kata laluan" di halaman log masuk.</p>
    <a href="/" className="btn btn-primary mt-5 w-full justify-center">Ke halaman log masuk</a></>);
  if (state === 'done') return shell(<p role="status" className="mt-8 flex items-center justify-center gap-2 text-sm font-semibold text-emerald-700"><ShieldCheck size={18} />Kata laluan disimpan. Membawa anda masuk...</p>);
  return shell(<form onSubmit={submit} className="mt-6 space-y-4">
    <div><h1 className="text-lg font-bold text-slate-800">Tetapkan kata laluan</h1><p className="mt-1 text-sm text-slate-500">Pilih kata laluan untuk log masuk ke portal penaja Syria Care.</p></div>
    {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    <label className="block text-xs font-semibold text-slate-600">Kata laluan baharu<input type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} className="input mt-1.5 w-full" value={password} onChange={e => setPassword(e.target.value)} /></label>
    <label className="block text-xs font-semibold text-slate-600">Sahkan kata laluan<input type="password" autoComplete="new-password" required className="input mt-1.5 w-full" value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
    <p className="text-[11px] text-slate-400">Sekurang-kurangnya {MIN_PASSWORD} aksara, gabungan huruf dan nombor.</p>
    <button disabled={saving} className="btn btn-primary w-full justify-center">{saving ? 'Menyimpan...' : 'Simpan kata laluan'}</button>
  </form>);
}
