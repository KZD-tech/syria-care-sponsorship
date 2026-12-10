import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Loader2, RotateCcw } from 'lucide-react';
import { MESSAGE_DEFS, MAX_BODY, fill, validateBody } from '../supabase/functions/_shared/messageDefs.ts';
import { loadMessageTemplates, resetMessageTemplate, saveMessageTemplate } from './messageTemplatesApi';

const dateText = iso => { try { return new Date(iso).toLocaleString('ms-MY', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return ''; } };

function Editor({ def, saved, canEdit, onSaved, onNotify }) {
  const current = saved?.body ?? def.body;
  const [text, setText] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ref = useRef(null);

  const problem = validateBody(def.key, text);
  const dirty = text !== current;
  const preview = useMemo(() => fill(text, Object.fromEntries(def.vars.map(v => [v.id, v.sample]))), [text, def.vars]);

  const insert = id => {
    const el = ref.current; const tag = `{{${id}}}`;
    if (!el) { setText(t => t + tag); return; }
    const a = el.selectionStart ?? text.length; const b = el.selectionEnd ?? a;
    setText(text.slice(0, a) + tag + text.slice(b));
    setTimeout(() => { el.focus(); el.setSelectionRange(a + tag.length, a + tag.length); }, 0);
  };
  const run = async (fn, done) => {
    setBusy(true); setError('');
    try { await fn(); await onSaved(); onNotify?.(done); } catch (e) { setError(e.message); }
    setBusy(false);
  };

  return <section className="card p-4 sm:p-5" aria-label={def.label}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0"><h2 className="text-sm font-bold text-slate-800">{def.label}</h2><p className="mt-0.5 text-xs text-slate-500">{def.when}</p></div>
      <span className={`status ${saved ? 'status-active' : 'status-inactive'}`}>{saved ? 'Diubah suai' : 'Asal'}</span>
    </div>
    <div className="mt-3 grid gap-4 lg:grid-cols-2">
      <div>
        <textarea ref={ref} aria-label={`Ayat ${def.label}`} className={`input font-mono text-[13px] leading-relaxed ${def.single ? 'min-h-[64px]' : def.channel === 'email' ? 'min-h-[110px]' : 'min-h-[190px]'}`} value={text} onChange={e => setText(e.target.value)} readOnly={!canEdit} />
        <p className="mt-2 text-[11px] text-slate-500">Klik untuk masukkan:</p>
        <div className="mt-1 flex flex-wrap gap-1.5">{def.vars.map(v => <button key={v.id} type="button" disabled={!canEdit} onClick={() => insert(v.id)} title={`${v.label}${v.required ? ' (wajib)' : ''}`} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-teal-700 hover:bg-teal-50 disabled:opacity-60">{`{{${v.id}}}`}{v.required && <span className="text-rose-500"> *</span>}</button>)}</div>
        <ul className="mt-2 space-y-0.5 text-[11px] text-slate-400">{def.vars.map(v => <li key={v.id}><span className="font-mono">{`{{${v.id}}}`}</span> = {v.label}</li>)}</ul>
        {def.linkNote && <p className="mt-2 text-[11px] text-slate-400">{def.linkNote}</p>}
      </div>
      <div>
        <p className="text-xs font-semibold text-slate-600">Pratonton (contoh data)</p>
        <div className={`mt-1.5 whitespace-pre-wrap rounded-xl p-3 ${def.channel === 'email' ? 'border border-slate-200 bg-white' : 'bg-emerald-50'} text-[13px] leading-relaxed text-slate-700`} aria-label={`Pratonton ${def.label}`}>{preview}</div>
        <p className="mt-1 text-right text-[11px] text-slate-400">{text.length}/{MAX_BODY}</p>
      </div>
    </div>
    {dirty && problem && <p role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-700">{problem}</p>}
    {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-600">{error}</p>}
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <p className="text-[11px] text-slate-400">{saved ? `Dikemas kini ${dateText(saved.updated_at)}` : 'Menggunakan ayat asal sistem.'}</p>
      {canEdit && <div className="flex gap-2">
        {saved && <button type="button" disabled={busy} onClick={() => { if (window.confirm('Kembalikan kepada ayat asal sistem?')) run(() => resetMessageTemplate(def.key), 'Ayat dikembalikan kepada asal.'); }} className="btn btn-light !px-3 !py-2 text-xs"><RotateCcw size={14} />Kembali ke asal</button>}
        {dirty && <button type="button" disabled={busy} onClick={() => setText(current)} className="btn btn-light !px-3 !py-2 text-xs">Batal</button>}
        <button type="button" disabled={busy || !dirty || Boolean(problem)} onClick={() => run(() => saveMessageTemplate(def.key, text), 'Ayat disimpan. Mesej seterusnya guna ayat ini.')} className="btn btn-primary !px-3 !py-2 text-xs">{busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}Simpan</button>
      </div>}
    </div>
  </section>;
}

/** Super admin: edit the wording of the WhatsApp messages and emails the system sends (one tab each, one message open at a time). */
export default function MessageTemplates({ canEdit = false, onNotify }) {
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('whatsapp');
  const [open, setOpen] = useState(null);
  const reload = async () => { try { setSaved(await loadMessageTemplates()); setError(''); } catch (e) { setError(e.message); } };
  useEffect(() => { reload(); }, []);

  const tabs = [['whatsapp', 'WhatsApp', MESSAGE_DEFS.filter(d => !d.channel)], ['email', 'Emel', MESSAGE_DEFS.filter(d => d.channel === 'email')]];
  const defs = tabs.find(t => t[0] === tab)[2];

  return <div className="fade-in space-y-5">
    <div><p className="eyebrow mb-2 text-teal-600">Pentadbiran</p><h1 className="text-2xl font-bold sm:text-[28px]">Ayat Notifikasi</h1><p className="mt-1.5 text-sm text-slate-500">Ubah ayat mesej WhatsApp dan emel yang dihantar oleh sistem. Perubahan terpakai pada mesej seterusnya.</p></div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-600">Ayat tidak dapat dimuatkan: {error}</p>}
    {!canEdit && <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">Hanya admin utama boleh mengubah ayat.</p>}
    <div role="tablist" aria-label="Jenis mesej" className="flex gap-1 border-b border-slate-200">
      {tabs.map(([id, label]) => <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => { setTab(id); setOpen(null); }} className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${tab === id ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>{label}</button>)}
    </div>
    {saved === null && !error ? <p role="status" className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={15} className="animate-spin" />Memuatkan…</p>
      : <div role="tabpanel" className="space-y-2">
        {tab === 'email' && <p className="text-xs text-slate-500">Hanya subjek dan perenggan pembuka/penutup boleh diubah. Butang, jadual dan pautan emel kekal tetap supaya emel tidak rosak.</p>}
        {defs.map(def => open === def.key
          ? <div key={`${def.key}:${saved?.[def.key]?.updated_at ?? 'default'}`}>
            <button type="button" onClick={() => setOpen(null)} aria-expanded="true" className="mb-1 flex w-full items-center gap-1 text-left text-xs font-semibold text-teal-700"><ChevronDown size={14} />Tutup</button>
            <Editor def={def} saved={saved?.[def.key]} canEdit={canEdit} onSaved={reload} onNotify={onNotify} />
          </div>
          : <button key={def.key} type="button" onClick={() => setOpen(def.key)} aria-expanded="false" className="card flex w-full items-center justify-between gap-3 p-3.5 text-left hover:bg-slate-50 sm:px-5">
            <span className="min-w-0"><span className="block text-sm font-bold text-slate-800">{def.label}</span><span className="block truncate text-xs text-slate-500">{def.when}</span></span>
            <span className="flex shrink-0 items-center gap-2"><span className={`status ${saved?.[def.key] ? 'status-active' : 'status-inactive'}`}>{saved?.[def.key] ? 'Diubah suai' : 'Asal'}</span><ChevronRight size={16} className="text-slate-400" /></span>
          </button>)}
      </div>}
    <p className="text-[11px] leading-relaxed text-slate-400">Emel jemputan, set semula kata laluan dan kod log masuk mempunyai ayat tetap dan tidak boleh diubah di sini. Mesej yang dihantar secara manual melalui WhatsApp Web juga tidak terjejas.</p>
  </div>;
}
