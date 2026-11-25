import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Paperclip, X } from 'lucide-react';
import { validateProofFile } from './dbWrite';

const size = bytes => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Optional proof-of-payment file (photo or PDF) for a payment form. `file` is held by the parent. */
export default function ProofPicker({ file, onChange, hint = 'Gambar (JPG, PNG, WebP) atau PDF. Gambar dikecilkan sebelum dimuat naik.', disabled = false }) {
  const input = useRef(null);
  const [error, setError] = useState('');
  const preview = useMemo(() => (file && file.type.startsWith('image/') ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = e => {
    const next = e.target.files?.[0];
    e.target.value = '';
    if (!next) return;
    const err = validateProofFile(next);
    setError(err);
    if (!err) onChange(next);
  };

  return <div>
    <p className="text-xs font-semibold text-slate-600">Bukti pembayaran <span className="font-normal text-slate-400">(pilihan)</span></p>
    {file
      ? <div className="mt-1.5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        {preview ? <img src={preview} alt="Pratonton bukti" className="h-12 w-12 rounded-lg object-cover ring-1 ring-slate-200" /> : <span className="grid h-12 w-12 place-items-center rounded-lg bg-white text-slate-400 ring-1 ring-slate-200"><FileText size={20} /></span>}
        <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-slate-700">{file.name}</p><p className="text-[11px] text-slate-400">{size(file.size)}</p></div>
        <button type="button" onClick={() => onChange(null)} disabled={disabled} aria-label="Buang bukti" className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-40"><X size={16} /></button>
      </div>
      : <button type="button" onClick={() => input.current?.click()} disabled={disabled} className="mt-1.5 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-3 text-xs font-semibold text-slate-500 hover:border-teal-400 hover:text-teal-700 disabled:opacity-40"><Paperclip size={15} />Lampirkan bukti</button>}
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden onChange={pick} aria-label="Fail bukti pembayaran" />
    {error ? <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2.5 text-[11px] text-red-600">{error}</p> : <p className="mt-1.5 text-[11px] text-slate-400">{hint}</p>}
  </div>;
}
