import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FileText } from 'lucide-react';

/**
 * Butang 'Eksport' dengan dropdown 'Eksport CSV' / 'Eksport Excel'.
 *
 * Props:
 *  - onCsv()   : jalankan eksport CSV (boleh pulangkan Promise)
 *  - onExcel() : jalankan eksport Excel (boleh pulangkan Promise)
 *  - onError(msg) : dipanggil jika eksport gagal (cth. modul Excel gagal dimuatkan)
 *  - label, disabled, className
 */
export default function ExportMenu({ onCsv, onExcel, onError, label = 'Eksport', disabled = false, className = '' }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = event => { if (!box.current?.contains(event.target)) setOpen(false); };
    const onKey = event => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const run = handler => async () => {
    if (!handler) return;
    setOpen(false);
    setBusy(true);
    try {
      await handler();
    } catch (error) {
      onError?.(error?.message || 'Eksport gagal. Sila cuba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return <div className={`relative ${className}`} ref={box}>
    <button
      type="button"
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={label}
      disabled={disabled || busy}
      onClick={() => setOpen(value => !value)}
      className="btn btn-light disabled:opacity-60"
    >
      <Download size={16} />{busy ? 'Mengeksport...' : label}
      <ChevronDown size={14} className={`transition ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && <div role="menu" aria-label="Pilihan eksport" className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
      <button type="button" role="menuitem" onClick={run(onCsv)} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50">
        <FileText size={16} className="text-slate-400" />
        <span>Eksport CSV<span className="mt-0.5 block text-[10px] font-normal text-slate-400">Fail .csv untuk Excel atau Google Sheets</span></span>
      </button>
      <button type="button" role="menuitem" onClick={run(onExcel)} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50">
        <FileSpreadsheet size={16} className="text-emerald-600" />
        <span>Eksport Excel<span className="mt-0.5 block text-[10px] font-normal text-slate-400">Fail .xlsx dengan lebar kolum</span></span>
      </button>
    </div>}
  </div>;
}
