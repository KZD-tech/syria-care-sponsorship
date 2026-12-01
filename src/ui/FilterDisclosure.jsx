import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { usePersistentState } from '../usePersistentState';

/**
 * Keeps the less-used filters out of the way. One button opens them; the filters that are switched on stay visible as small chips
 * (each with an x to clear it), so a short list is never a mystery and nothing has to be opened to see why.
 */
export default function FilterDisclosure({ chips = [], children, label = 'Lagi penapis', storageKey = 'filters.open' }) {
  const [open, setOpen] = usePersistentState(storageKey, false);
  return <div>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">
        <SlidersHorizontal size={14} />{label}
        {chips.length > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#135d6f] px-1.5 text-[10px] font-bold text-white">{chips.length}</span>}
        <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {chips.map(chip => <span key={chip.id} className="inline-flex items-center gap-1 rounded-full bg-teal-50 py-1 pl-3 pr-1.5 text-[11px] font-semibold text-[#135d6f]">{chip.label}
        <button type="button" onClick={chip.onClear} aria-label={`Buang penapis ${chip.label}`} className="grid h-4 w-4 place-items-center rounded-full hover:bg-teal-100"><X size={11} /></button></span>)}
    </div>
    <div className={`${open ? 'flex' : 'hidden'} mt-3 flex-wrap items-center gap-3 border-t border-slate-100 pt-3`}>{children}</div>
  </div>;
}
