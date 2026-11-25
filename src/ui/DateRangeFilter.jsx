import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronDown } from 'lucide-react';
import { ALL_DATES, DATE_PRESETS, customRangeError, isRangeActive, rangeLabel, resolveRange } from '../dateRange';
import { TODAY } from '../domain';

/**
 * Date filter: quick presets on the left, a custom range on the right (stacked on phones).
 * Controlled: `value` is { preset, from, to } (see dateRange.js); `onChange` receives the new value.
 */
export default function DateRangeFilter({ value = ALL_DATES, onChange, label = 'Tarikh', today = TODAY, align = 'left' }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const root = useRef(null);
  const panel = useRef(null);
  const id = useId();
  const active = isRangeActive(value, today);

  const openPanel = () => {
    const range = resolveRange(value, today);
    setFrom(value?.preset === 'custom' ? range?.from || '' : '');
    setTo(value?.preset === 'custom' ? range?.to || '' : '');
    setError('');
    setOpen(true);
  };
  const close = () => setOpen(false);
  const choose = next => { onChange(next); close(); };

  // Keep the panel inside the window: a trigger near the right edge would push it off screen, so shift it back (no re-render needed).
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    el.style.transform = '';
    const box = el.getBoundingClientRect();
    const margin = 8;
    let dx = 0;
    if (box.right > window.innerWidth - margin) dx = window.innerWidth - margin - box.right;
    if (box.left + dx < margin) dx = margin - box.left;
    if (dx) el.style.transform = `translateX(${Math.round(dx)}px)`;
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = e => { if (root.current && !root.current.contains(e.target)) close(); };
    const onKey = e => { if (e.key === 'Escape') { close(); root.current?.querySelector('[data-trigger]')?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const apply = () => {
    const message = customRangeError(from, to);
    if (message) { setError(message); return; }
    choose({ preset: 'custom', from, to });
  };

  return <div ref={root} className="relative inline-block">
    <button type="button" data-trigger onClick={() => (open ? close() : openPanel())} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`${label}: ${rangeLabel(value, today)}`}
      className={`flex items-center gap-2 rounded-[10px] border px-3 py-2 text-xs font-medium transition ${active ? 'border-teal-300 bg-teal-50 text-teal-800' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white'}`}>
      <CalendarDays size={15} className={active ? 'text-teal-600' : 'text-slate-400'} />
      <span className="text-slate-400">{label}</span>
      <span className={active ? 'font-semibold' : ''}>{rangeLabel(value, today)}</span>
      <ChevronDown size={14} className={`text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>

    {open && <div ref={panel} id={id} role="dialog" aria-label={`Pilih ${label.toLowerCase()}`}
      className={`absolute z-50 mt-2 w-[min(92vw,540px)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_20px_50px_-12px_rgba(15,23,42,.3)] ${align === 'right' ? 'right-0' : 'left-0'}`}>
      <div className="grid max-h-[min(80vh,440px)] overflow-y-auto sm:grid-cols-[190px_1fr] sm:overflow-visible">
        <ul className="border-b border-slate-100 p-2 sm:border-b-0 sm:border-r" role="listbox" aria-label="Julat pantas">
          {DATE_PRESETS.map(p => {
            const selected = (value?.preset || 'all') === p.id;
            return <li key={p.id}><button type="button" role="option" aria-selected={selected} onClick={() => choose(p.id === 'all' ? ALL_DATES : { preset: p.id, from: '', to: '' })}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] transition ${selected ? 'bg-teal-50 font-semibold text-teal-800' : 'text-slate-700 hover:bg-slate-50'}`}>{p.label}{selected && <Check size={14} />}</button></li>;
          })}
        </ul>
        <div className="p-4">
          <p className="eyebrow">Julat sendiri</p>
          <label className="mt-3 block text-xs font-semibold text-slate-600">Dari<input type="date" aria-label={`${label} dari`} value={from} max={to || undefined} onChange={e => { setFrom(e.target.value); setError(''); }} className="input mt-1.5 !py-2.5" /></label>
          <label className="mt-3 block text-xs font-semibold text-slate-600">Hingga<input type="date" aria-label={`${label} hingga`} value={to} min={from || undefined} onChange={e => { setTo(e.target.value); setError(''); }} className="input mt-1.5 !py-2.5" /></label>
          {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2.5 text-[11px] text-red-600">{error}</p>}
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={apply} className="btn btn-primary flex-1 !py-2.5 text-xs">Terapkan</button>
            <button type="button" onClick={() => choose(ALL_DATES)} className="btn btn-light !py-2.5 text-xs">Kosongkan</button>
          </div>
        </div>
      </div>
    </div>}
  </div>;
}
