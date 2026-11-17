import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, GraduationCap, ImagePlus, X } from 'lucide-react';
import { REPORT_PHOTO_LIMIT, signedPhotoUrls, validateReportPhotos } from './dbWrite';

const formatDate = d => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('ms-MY', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

/** A child's development reports: add a report with up to four photos, and a newest-first history with the photos. */
export default function DevelopmentReports({ orphan, canEdit, onAddReport }) {
  const reports = useMemo(() => orphan.reports || [], [orphan.reports]);
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [urls, setUrls] = useState({});
  const [viewer, setViewer] = useState(null);
  const input = useRef(null);

  // Local previews for picked files; revoked when the selection changes.
  const previews = useMemo(() => files.map(f => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach(u => URL.revokeObjectURL(u)), [previews]);

  // Photos live in a private bucket: fetch short-lived links for this child's report photos.
  const paths = useMemo(() => reports.flatMap(r => r.photos), [reports]);
  useEffect(() => {
    let cancelled = false;
    const missing = paths.filter(p => !urls[p]);
    if (!missing.length) return undefined;
    signedPhotoUrls(missing).then(next => { if (!cancelled) setUrls(current => ({ ...current, ...next })); }).catch(() => {});
    return () => { cancelled = true; };
  }, [paths]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = e => {
    const next = [...files, ...Array.from(e.target.files || [])];
    e.target.value = '';
    const err = validateReportPhotos(next);
    setError(err);
    if (!err) setFiles(next);
  };
  const submit = async e => {
    e.preventDefault();
    if (!text.trim()) return setError('Tulis perkembangan terkini dahulu.');
    setBusy(true);
    setError('');
    const ok = await onAddReport(text, files);
    setBusy(false);
    if (ok) { setText(''); setFiles([]); }
  };

  return <section className="card p-5 sm:p-6">
    <div className="flex items-center justify-between"><div><h2 className="text-base font-bold">Perkembangan Anak</h2><p className="mt-1 text-xs text-slate-400">Laporan dan gambar perkembangan, terbaru di atas.</p></div><GraduationCap size={20} className="text-teal-600" /></div>

    {canEdit && <form onSubmit={submit} className="mt-4 rounded-xl border border-slate-100 bg-slate-50/60 p-4">
      <label className="text-xs font-semibold text-slate-600">Laporan baharu<textarea aria-label="Perkembangan anak" maxLength={1000} rows="4" className="input mt-2 bg-white leading-relaxed" value={text} onChange={e => setText(e.target.value)} placeholder="Contoh: kehadiran sekolah, pencapaian akademik, kesihatan atau aktiviti terkini..." /></label>
      <div className="mt-3 flex flex-wrap gap-2">
        {previews.map((src, i) => <div key={src} className="relative h-20 w-20 overflow-hidden rounded-lg ring-1 ring-slate-200"><img src={src} alt={`Gambar dipilih ${i + 1}`} className="h-full w-full object-cover" /><button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Buang gambar ${i + 1}`} className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-slate-900/70 text-white hover:bg-slate-900"><X size={12} /></button></div>)}
        {files.length < REPORT_PHOTO_LIMIT && <button type="button" onClick={() => input.current?.click()} className="grid h-20 w-20 place-items-center rounded-lg border border-dashed border-slate-300 bg-white text-slate-400 hover:border-teal-400 hover:text-teal-600"><span className="flex flex-col items-center gap-1 text-[10px] font-semibold"><ImagePlus size={18} />Tambah gambar</span></button>}
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={pick} />
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-600">{error}</p>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-[11px] text-slate-400">Sehingga {REPORT_PHOTO_LIMIT} gambar (JPG, PNG, WebP). Gambar dikecilkan sebelum dimuat naik.</p>
        <button disabled={busy} className="btn btn-primary text-xs"><Check size={15} />{busy ? (files.length ? 'Memuat naik...' : 'Menyimpan...') : 'Simpan Laporan'}</button></div>
    </form>}

    {reports.length ? <ol className="mt-5 space-y-5">{reports.map((r, index) => <li key={r.id} className="relative flex gap-3">
      {index < reports.length - 1 && <span className="absolute bottom-[-20px] left-[5px] top-4 w-px bg-slate-200" aria-hidden="true" />}
      <span className={`relative z-10 mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ring-white ${index === 0 ? 'bg-teal-600' : 'bg-slate-300'}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold text-slate-400">{formatDate(r.date)}{index === 0 && <span className="ml-2 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] text-teal-700">Terkini</span>}</p>
        {r.content && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">{r.content}</p>}
        {r.photos.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{r.photos.map((p, i) => <button key={p} type="button" onClick={() => urls[p] && setViewer(urls[p])} aria-label={`Lihat gambar ${i + 1}, ${formatDate(r.date)}`} className="h-24 w-24 overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200 hover:ring-teal-400">
          {urls[p] ? <img src={urls[p]} alt={`Gambar perkembangan ${i + 1}`} loading="lazy" className="h-full w-full object-cover" /> : <span className="block h-full w-full animate-pulse bg-slate-100" />}</button>)}</div>}
      </div>
    </li>)}</ol>
      : <p className="mt-5 rounded-lg bg-slate-50 p-4 text-xs text-slate-400">Belum ada laporan perkembangan untuk {orphan.name}.</p>}

    {viewer && <div role="dialog" aria-modal="true" aria-label="Gambar perkembangan" className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/80 p-4" onClick={() => setViewer(null)}>
      <img src={viewer} alt="Gambar perkembangan" className="max-h-[90vh] max-w-full rounded-lg shadow-2xl" />
      <button type="button" onClick={() => setViewer(null)} aria-label="Tutup gambar" className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"><X size={18} /></button>
    </div>}
  </section>;
}
