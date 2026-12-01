import { useState } from 'react';
import { Check, MessageSquarePlus, RotateCcw } from 'lucide-react';
import { NOTE_KINDS, followUpState, kindLabel, validateNote } from './sponsorNotes';
import { TODAY } from './domain';

const STATE = {
  overdue: ['Lewat', 'bg-rose-50 text-rose-700'],
  today: ['Hari ini', 'bg-amber-50 text-amber-700'],
  upcoming: ['Akan datang', 'bg-slate-100 text-slate-600'],
  done: ['Selesai', 'bg-emerald-50 text-emerald-700'],
};
const day = iso => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Internal notes and follow-ups for one sponsor. A note's text is kept as written; only its follow-up can be marked done. */
export default function SponsorNotes({ sponsor, notes = [], me, staff = [], canWrite = true, onAdd, onToggle, today = TODAY }) {
  const [kind, setKind] = useState('note');
  const [body, setBody] = useState('');
  const [followUpOn, setFollowUpOn] = useState('');
  const [assignee, setAssignee] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [all, setAll] = useState(false);
  const people = staff.length ? staff.filter(s => s.active !== false) : me ? [me] : [];

  const open = notes.filter(n => ['overdue', 'today', 'upcoming'].includes(followUpState(n, today))).sort((a, b) => a.followUpOn.localeCompare(b.followUpOn));
  const history = [...notes].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const shown = all ? history : history.slice(0, 5);

  const submit = async e => {
    e.preventDefault();
    const problem = validateNote({ body, followUpOn }, today);
    if (problem) { setError(problem); return; }
    setBusy('add'); setError('');
    try {
      await onAdd({ sponsorId: sponsor.id, kind, body, followUpOn, assignee: people.find(p => p.id === assignee) || null });
      setBody(''); setFollowUpOn(''); setAssignee(''); setKind('note');
    } catch (err) { setError(err.message); }
    setBusy('');
  };
  const toggle = async note => { setBusy(note.id); setError(''); try { await onToggle(note, !note.doneAt); } catch (err) { setError(err.message); } setBusy(''); };

  const badge = n => { const state = followUpState(n, today); const [label, tone] = STATE[state] || []; return label ? <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${tone}`}>{label}</span> : null; };
  const meta = n => [kindLabel(n.kind), n.authorName && `oleh ${n.authorName}`, day(n.createdAt)].filter(Boolean).join(' · ');

  return <section className="card p-5 sm:p-6" aria-label="Catatan dan susulan">
    <div className="flex items-start gap-2"><MessageSquarePlus size={18} className="mt-0.5 text-teal-600" /><div><h2 className="text-sm font-bold">Catatan dan Susulan</h2><p className="mt-1 text-xs text-slate-400">Catatan dalaman pasukan. Penaja tidak nampak ruangan ini.</p></div></div>

    {open.length > 0 && <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50/50 p-3">
      <p className="text-xs font-semibold text-amber-800">Susulan terbuka ({open.length})</p>
      <ul className="mt-2 space-y-2">{open.map(n => <li key={n.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 text-xs">
        {badge(n)}<span className="font-semibold text-slate-700">{day(n.followUpOn)}</span>
        <span className="min-w-0 flex-1 text-slate-600">{n.body}{n.assignedName && <span className="text-slate-400"> · {n.assignedName}</span>}</span>
        {canWrite && <button type="button" disabled={busy === n.id} onClick={() => toggle(n)} className="rounded-md px-2 py-0.5 font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"><Check size={12} className="mr-0.5 inline" />Selesai</button>}
      </li>)}</ul>
    </div>}

    {canWrite && <form onSubmit={submit} className="mt-4 space-y-3">
      <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
        <label className="text-xs font-semibold text-slate-600">Jenis<select aria-label="Jenis catatan" className="input mt-1.5" value={kind} onChange={e => setKind(e.target.value)}>{NOTE_KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-600">Catatan<textarea aria-label="Catatan" className="input mt-1.5" rows="2" maxLength={2000} placeholder="Contoh: sudah telefon, akan bayar hujung bulan" value={body} onChange={e => setBody(e.target.value)} /></label>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-semibold text-slate-600">Susulan pada (pilihan)<input aria-label="Tarikh susulan" type="date" min={today} className="input mt-1.5 !w-auto" value={followUpOn} onChange={e => setFollowUpOn(e.target.value)} /></label>
        {followUpOn && <label className="text-xs font-semibold text-slate-600">Tugasan kepada<select aria-label="Tugasan kepada" className="input mt-1.5 !w-auto" value={assignee} onChange={e => setAssignee(e.target.value)}><option value="">Sesiapa dalam pasukan</option>{people.map(p => <option key={p.id} value={p.id}>{p.name}{p.id === me?.id ? ' (saya)' : ''}</option>)}</select></label>}
        <button disabled={busy === 'add'} className="btn btn-primary ml-auto text-xs disabled:opacity-50">Simpan catatan</button>
      </div>
    </form>}
    {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}

    <div className="mt-5">
      {history.length === 0 ? <p className="text-xs text-slate-400">Belum ada catatan.</p> : <ul className="divide-y divide-slate-100">{shown.map(n => <li key={n.id} className="py-3">
        <div className="flex flex-wrap items-center gap-2"><p className="text-[11px] text-slate-400">{meta(n)}</p>{n.followUpOn && <>{badge(n)}<span className="text-[11px] text-slate-400">susulan {day(n.followUpOn)}</span></>}
          {canWrite && n.followUpOn && n.doneAt && <button type="button" disabled={busy === n.id} onClick={() => toggle(n)} className="text-[11px] font-semibold text-slate-400 hover:text-slate-600"><RotateCcw size={11} className="mr-0.5 inline" />Buka semula</button>}</div>
        <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{n.body}</p>
      </li>)}</ul>}
      {history.length > 5 && <button type="button" onClick={() => setAll(!all)} className="mt-2 text-xs font-semibold text-teal-700 hover:text-teal-900">{all ? 'Papar ringkas' : `Papar semua (${history.length})`}</button>}
    </div>
  </section>;
}
