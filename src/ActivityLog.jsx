import { useEffect, useMemo, useState } from 'react';
import { Download, History, Search } from 'lucide-react';
import DateRangeFilter from './ui/DateRangeFilter.jsx';
import Pagination from './ui/Pagination.jsx';
import EmptyState from './ui/EmptyState.jsx';
import { ALL_DATES, isRangeActive, resolveRange } from './dateRange';
import { CATEGORIES, boundsFor, describeEvent, formatEventTime } from './activityLog';
import { ACTIVITY_PAGE_SIZE, fetchActivity, fetchActivityForExport } from './activityApi';
import { ACTIVITY_COLUMNS, exportErrorText, exportFilename, exportToCSV } from './export.js';

const INITIAL = { range: ALL_DATES, category: '', actor: '', search: '' };

/** Super admin only: who did what and when. Rows come from the append-only audit trail, newest first. */
export default function ActivityLog({ staff = [], onNotify, load = fetchActivity, loadAll = fetchActivityForExport }) {
  const [f, setF] = useState(INITIAL);
  const [term, setTerm] = useState('');
  const [state, setState] = useState({ page: 1, key: '' });
  const [result, setResult] = useState({ rows: [], total: 0, loading: true, error: '' });
  const actors = useMemo(() => new Map(staff.map(s => [s.id, s.name])), [staff]);

  const filters = useMemo(() => ({ ...boundsFor(resolveRange(f.range)), category: f.category, actor: f.actor, search: f.search }), [f]);
  const key = JSON.stringify(filters);
  const page = state.key === key ? state.page : 1;

  useEffect(() => {
    let alive = true;
    load({ ...filters, page, pageSize: ACTIVITY_PAGE_SIZE })
      .then(r => { if (alive) setResult({ ...r, loading: false, error: '' }); })
      .catch(e => { if (alive) setResult({ rows: [], total: 0, loading: false, error: e.message }); });
    return () => { alive = false; };
  }, [filters, page, load]);

  // Typing in the search box applies after a short pause, so each key press does not query the database.
  useEffect(() => { const t = setTimeout(() => setF(cur => (cur.search === term ? cur : { ...cur, search: term })), 350); return () => clearTimeout(t); }, [term]);

  const events = result.rows.map(r => describeEvent(r, actors));
  const pages = Math.max(1, Math.ceil(result.total / ACTIVITY_PAGE_SIZE));
  const filtered = isRangeActive(f.range) || f.category || f.actor || f.search;
  const reset = () => { setF(INITIAL); setTerm(''); };

  const exportCsv = async () => {
    try {
      const rows = (await loadAll(filters)).map(r => { const e = describeEvent(r, actors); return { time: formatEventTime(e.at), actor: e.actor, title: e.title, detail: e.detail, target: e.target }; });
      exportToCSV(rows, exportFilename('log-aktiviti', 'csv'), ACTIVITY_COLUMNS);
      onNotify?.(`Data dieksport: ${rows.length} rekod`);
    } catch (e) { onNotify?.(`Eksport gagal: ${exportErrorText(e)}`); }
  };

  return <div className="fade-in space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="eyebrow mb-2 text-teal-600">Pentadbiran</p><h1 className="text-2xl font-bold sm:text-[28px]">Log Aktiviti</h1><p className="mt-1.5 text-sm text-slate-500">Siapa buat apa dan bila. Rekod ini tidak boleh diubah atau dipadam.</p></div>
      <button type="button" onClick={exportCsv} className="btn btn-light text-xs"><Download size={15} />Eksport CSV</button>
    </div>

    <div className="card p-4"><div className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <div className="relative flex-1"><Search size={17} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Cari log" value={term} onChange={e => setTerm(e.target.value)} placeholder="Cari tindakan atau ID rekod" className="input !pl-9" /></div>
      <DateRangeFilter label="Tarikh" value={f.range} onChange={range => setF({ ...f, range })} />
      <label className="flex items-center gap-2 text-xs font-medium text-slate-500">Jenis<select aria-label="Tapis jenis" value={f.category} onChange={e => setF({ ...f, category: e.target.value })} className="input !w-auto !py-2 text-xs"><option value="">Semua</option>{CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      <label className="flex items-center gap-2 text-xs font-medium text-slate-500">Pengguna<select aria-label="Tapis pengguna" value={f.actor} onChange={e => setF({ ...f, actor: e.target.value })} className="input !w-auto !py-2 text-xs"><option value="">Semua</option>{staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}<option value="none">Tanpa log masuk</option></select></label>
      {filtered && <button type="button" onClick={reset} className="text-xs font-semibold text-teal-600 hover:text-teal-800">Set semula penapis</button>}
    </div></div>

    <div className="card overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4"><p className="text-sm font-semibold">Aktiviti <span className="ml-1 font-normal text-slate-400">({result.total})</span></p></div>
      {result.error && <p role="alert" className="m-4 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{result.error}</p>}
      {!result.error && !result.loading && !events.length && <EmptyState icon={<History size={22} strokeWidth={1.6} />} title="Tiada aktiviti ditemui" description={filtered ? 'Cuba tukar atau set semula penapis.' : 'Aktiviti akan dipaparkan di sini.'} action={filtered ? <button type="button" onClick={reset} className="btn btn-light text-xs">Set semula penapis</button> : null} />}
      {events.length > 0 && <ul className="divide-y divide-slate-100">{events.map(e => <li key={e.id} className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-baseline sm:gap-4">
        <time dateTime={e.at} className="w-44 shrink-0 text-[11px] text-slate-400">{formatEventTime(e.at)}</time>
        <div className="min-w-0 flex-1"><p className="text-sm"><span className="font-semibold text-slate-800">{e.actor}</span> <span className="text-slate-600">{e.title.charAt(0).toLowerCase() + e.title.slice(1)}</span></p>{e.detail && <p className="mt-0.5 text-xs text-slate-400">{e.detail}</p>}</div>
        {e.target && <code className="max-w-[180px] shrink-0 truncate text-[10px] text-slate-300" title={e.target}>{e.target}</code>}
      </li>)}</ul>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3"><p className="text-[11px] text-slate-400">{result.total} rekod</p><Pagination page={page} pageCount={pages} onPageChange={next => setState({ key, page: next })} label="Halaman log aktiviti" /></div>
    </div>
  </div>;
}
