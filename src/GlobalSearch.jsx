import { useEffect, useMemo, useRef, useState } from 'react';
import { HeartHandshake, Search, Users, X } from 'lucide-react';
import { searchEntities } from './globalSearch';

/** Ctrl/Cmd+K (or "/") opens a box to jump straight to any sponsor or child. Arrow keys move, Enter opens, Esc closes. */
export default function GlobalSearch({ open, onClose, sponsors, orphans, onOpenSponsor, onOpenOrphan }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef(null);
  const results = useMemo(() => searchEntities({ sponsors, orphans, query }), [sponsors, orphans, query]);
  const flat = useMemo(() => [...results.sponsors.map(s => ({ type: 'sponsor', item: s })), ...results.orphans.map(o => ({ type: 'orphan', item: o }))], [results]);

  useEffect(() => { if (open) { setQuery(''); setActive(0); setTimeout(() => input.current?.focus(), 0); } }, [open]);
  useEffect(() => { setActive(0); }, [query]);
  if (!open) return null;

  const choose = entry => { if (!entry) return; onClose(); if (entry.type === 'sponsor') onOpenSponsor(entry.item); else onOpenOrphan(entry.item); };
  const onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => (flat.length ? (i + 1) % flat.length : 0)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => (flat.length ? (i - 1 + flat.length) % flat.length : 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(flat[active]); }
  };
  const row = (entry, index) => {
    const isSponsor = entry.type === 'sponsor';
    const it = entry.item;
    const Icon = isSponsor ? HeartHandshake : Users;
    const sub = isSponsor ? [it.phone, it.email].filter(Boolean).join(' · ') : [it.id, it.scCode, it.location].filter(Boolean).join(' · ');
    return <li key={`${entry.type}-${it.id}`} role="option" aria-selected={active === index}>
      <button type="button" onMouseEnter={() => setActive(index)} onClick={() => choose(entry)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left ${active === index ? 'bg-teal-50' : 'hover:bg-slate-50'}`}>
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${isSponsor ? 'bg-teal-50 text-teal-700' : 'bg-sky-50 text-sky-700'}`}><Icon size={15} /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{it.name}</span>{sub && <span className="block truncate text-[11px] text-slate-400">{sub}</span>}</span>
      </button>
    </li>;
  };

  return <div className="fixed inset-0 z-[70] grid place-items-start bg-slate-900/40 px-4 pt-[12vh] backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Carian global" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="mx-auto w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
      <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
        <Search size={18} className="text-slate-400" />
        <input ref={input} aria-label="Cari penaja atau anak yatim" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={onKey} placeholder="Cari nama, kod, nombor telefon atau emel..." className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400" autoComplete="off" />
        <button type="button" onClick={onClose} aria-label="Tutup carian" className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X size={16} /></button>
      </div>
      <div className="max-h-[55vh] overflow-y-auto p-2" role="listbox" aria-label="Hasil carian">
        {query.trim().length < 2 && <p className="px-3 py-6 text-center text-xs text-slate-400">Taip sekurang-kurangnya 2 aksara. Contoh: nama penaja, AY-1001 atau 012-345...</p>}
        {query.trim().length >= 2 && flat.length === 0 && <p className="px-3 py-6 text-center text-sm text-slate-500">Tiada hasil untuk "{query.trim()}".</p>}
        {results.sponsors.length > 0 && <><p className="eyebrow px-3 pb-1 pt-2">Penaja</p><ul>{results.sponsors.map((s, i) => row({ type: 'sponsor', item: s }, i))}</ul></>}
        {results.orphans.length > 0 && <><p className="eyebrow px-3 pb-1 pt-3">Anak yatim</p><ul>{results.orphans.map((o, i) => row({ type: 'orphan', item: o }, results.sponsors.length + i))}</ul></>}
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-400"><span>↑↓ untuk bergerak · Enter untuk buka</span><span>Esc untuk tutup</span></div>
    </div>
  </div>;
}
