import { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp, HeartHandshake, Pencil, Plus, Search } from 'lucide-react';
import ExportMenu from './ExportMenu.jsx';
import SegmentedControl from './ui/SegmentedControl.jsx';
import Pagination from './ui/Pagination.jsx';
import PageSizeSelect from './ui/PageSizeSelect.jsx';
import FilterDisclosure from './ui/FilterDisclosure.jsx';
import { usePersistentState } from './usePersistentState';
import { modeLabel } from './orphanFilters';
import EmptyState from './ui/EmptyState.jsx';
import { paginate } from './masterlistStats';
import { exportToCSV, exportToExcel, exportFilename, exportErrorText, SPONSOR_COLUMNS } from './export.js';
import { buildSponsorRows, filterSponsorRows, sortSponsorRows, sponsorCode } from './sponsorRows';

const STATUS_CHIPS = [{ value: 'all', label: 'Semua' }, { value: 'active', label: 'Aktif' }, { value: 'expiring', label: 'Hampir tamat' }, { value: 'inactive', label: 'Tiada tajaan aktif' }];
const CHILD_OPTIONS = [{ value: 'all', label: 'Semua' }, { value: 'none', label: 'Tiada anak' }, { value: '1', label: '1 anak' }, { value: '2', label: '2 anak' }, { value: '3+', label: '3 anak atau lebih' }];
const CONTACT_OPTIONS = [{ value: 'all', label: 'Semua' }, { value: 'no-email', label: 'Tiada emel' }, { value: 'no-phone', label: 'Tiada telefon' }, { value: 'complete', label: 'Lengkap' }];
const SORT_OPTIONS = [{ value: 'name', label: 'Nama' }, { value: 'unpaid', label: 'Belum bayar bulan ini' }, { value: 'children', label: 'Bilangan anak' }, { value: 'commitment', label: 'Komitmen bulanan' }, { value: 'nextEnd', label: 'Tarikh tamat terdekat' }];

const formatDate = date => date ? new Date(`${date}T00:00:00`).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const INITIAL = { search: '', status: 'all', children: 'all', ngo: 'all', mode: 'all', contact: 'all', type: 'all', paid: 'all', followUp: 'all', archived: false };

export default function SponsorList({ sponsors, orphans, notes = [], onAdd, onEdit, onHistory, onNotify }) {
  const [f, setF] = usePersistentState('sponsors.filters', INITIAL);
  const [sortKey, setSortKey] = usePersistentState('sponsors.sortKey', 'name');
  const [sortDir, setSortDir] = usePersistentState('sponsors.sortDir', 'asc');
  const set = patch => setF(current => ({ ...current, ...patch }));
  const rows = useMemo(() => buildSponsorRows(sponsors, orphans, notes), [sponsors, orphans, notes]);
  const ngoOptions = useMemo(() => [...new Set(rows.flatMap(r => r.ngos))].sort(), [rows]);
  const modeOptions = useMemo(() => [...new Set(rows.flatMap(r => r.modes))].sort(), [rows]);
  const visible = useMemo(() => sortSponsorRows(filterSponsorRows(rows, f), sortKey, sortDir), [rows, f, sortKey, sortDir]);
  const filtered = JSON.stringify(f) !== JSON.stringify(INITIAL);
  const statusCounts = useMemo(() => rows.reduce((acc, r) => { acc[r.status] = (acc[r.status] || 0) + 1; return acc; }, {}), [rows]);
  const [pageSize, setPageSize] = usePersistentState('sponsors.pageSize', 25);
  const pageKey = JSON.stringify([f, sortKey, sortDir, pageSize]);
  const [pageState, setPageState] = usePersistentState('sponsors.page', { key: pageKey, page: 1 });
  const view = paginate(visible, pageState.key === pageKey ? pageState.page : 1, pageSize);

  const exportRows = () => visible.map(({ sponsor, children, commitment }) => ({ ...sponsor, monthly: commitment || sponsor.monthly, childrenCount: children.length, childrenIds: children.map(o => o.id).join(' ') }));
  const notifyExport = count => onNotify?.(`Data dieksport: ${count} rekod`);
  const notifyError = error => onNotify?.(`Eksport gagal: ${exportErrorText(error)}`);

  const th = 'px-3 py-3.5 font-semibold 2xl:px-4';
  return <div className="fade-in space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="eyebrow mb-2 text-teal-600">Rakan kebajikan</p><h1 className="text-2xl font-bold sm:text-[28px]">Pengurusan Penaja</h1><p className="mt-1.5 text-sm text-slate-500">Maklumat penaja dan komitmen bulanan mereka.</p></div>
      <div className="flex flex-wrap gap-2"><ExportMenu onCsv={() => notifyExport(exportToCSV(exportRows(), exportFilename('penaja', 'csv'), SPONSOR_COLUMNS))} onExcel={async () => notifyExport(await exportToExcel(exportRows(), exportFilename('penaja', 'xlsx'), 'Penaja', SPONSOR_COLUMNS))} onError={notifyError} /><button onClick={onAdd} className="btn btn-primary"><Plus size={17} />Tambah Penaja</button></div></div>

    <div className="card p-4"><div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center"><div className="relative flex-1"><Search size={17} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Cari penaja" value={f.search} onChange={e => set({ search: e.target.value })} className="input !pl-10" placeholder="Cari nama, emel, telefon, alamat atau anak ditaja..." /></div>
        <SegmentedControl label="Status tajaan penaja" value={f.status} onValueChange={status => set({ status })} options={STATUS_CHIPS.map(c => ({ ...c, count: c.value === 'all' ? rows.length : statusCounts[c.value] || 0 }))} /></div>
      <FilterDisclosure storageKey="sponsors.filtersOpen" chips={[
        f.children !== 'all' && { id: 'children', label: `Anak ditaja: ${CHILD_OPTIONS.find(o => o.value === f.children)?.label}`, onClear: () => set({ children: 'all' }) },
        f.ngo !== 'all' && { id: 'ngo', label: `NGO: ${f.ngo}`, onClear: () => set({ ngo: 'all' }) },
        f.mode !== 'all' && { id: 'mode', label: `Mod bayaran: ${modeLabel(f.mode)}`, onClear: () => set({ mode: 'all' }) },
        f.paid !== 'all' && { id: 'paid', label: `Bayaran bulan ini: ${f.paid === 'unpaid' ? 'ada yang belum dibayar' : 'lengkap'}`, onClear: () => set({ paid: 'all' }) },
        f.followUp !== 'all' && { id: 'followUp', label: 'Ada susulan terbuka', onClear: () => set({ followUp: 'all' }) },
        f.type !== 'all' && { id: 'type', label: `Jenis: ${f.type}`, onClear: () => set({ type: 'all' }) },
        f.contact !== 'all' && { id: 'contact', label: `Hubungan: ${CONTACT_OPTIONS.find(o => o.value === f.contact)?.label}`, onClear: () => set({ contact: 'all' }) },
        f.archived && { id: 'archived', label: 'Termasuk dinyahaktif', onClear: () => set({ archived: false }) },
      ].filter(Boolean)}>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500">Anak ditaja<select aria-label="Tapis bilangan anak" value={f.children} onChange={e => set({ children: e.target.value })} className="input !w-auto !py-2 text-xs">{CHILD_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500">NGO<select aria-label="Tapis NGO penaja" value={f.ngo} onChange={e => set({ ngo: e.target.value })} className="input !w-auto !py-2 text-xs"><option value="all">Semua NGO</option>{ngoOptions.map(v => <option key={v} value={v}>{v}</option>)}</select></label>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500">Mod bayaran<select aria-label="Tapis mod bayaran penaja" value={f.mode} onChange={e => set({ mode: e.target.value })} className="input !w-auto !py-2 text-xs"><option value="all">Semua mod</option>{modeOptions.map(v => <option key={v} value={v}>{v}</option>)}</select></label>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500">Bayaran bulan ini<select aria-label="Tapis bayaran bulan ini" value={f.paid} onChange={e => set({ paid: e.target.value })} className="input !w-auto !py-2 text-xs"><option value="all">Semua</option><option value="unpaid">Ada yang belum dibayar</option><option value="complete">Lengkap</option></select></label>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500">Susulan<select aria-label="Tapis susulan" value={f.followUp} onChange={e => set({ followUp: e.target.value })} className="input !w-auto !py-2 text-xs"><option value="all">Semua</option><option value="open">Ada susulan terbuka</option></select></label>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500">Jenis penaja<select aria-label="Tapis jenis penaja" value={f.type} onChange={e => set({ type: e.target.value })} className="input !w-auto !py-2 text-xs"><option value="all">Semua</option><option value="Individu">Individu</option><option value="Berkumpulan">Berkumpulan</option></select></label>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500">Hubungan<select aria-label="Tapis maklumat hubungan" value={f.contact} onChange={e => set({ contact: e.target.value })} className="input !w-auto !py-2 text-xs">{CONTACT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500"><input type="checkbox" checked={f.archived} onChange={e => set({ archived: e.target.checked })} />Tunjuk penaja dinyahaktifkan</label>
      </FilterDisclosure>
      {filtered && <div className="flex justify-end"><button onClick={() => setF(INITIAL)} className="text-xs font-semibold text-teal-600 hover:text-teal-800">Set semula penapis</button></div>}</div></div>

    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><p className="text-sm font-semibold">Senarai penaja <span className="ml-1 font-normal text-slate-400">({visible.length})</span></p>
        <div className="flex flex-wrap items-center gap-3"><label className="text-xs font-medium text-slate-500">Susun ikut:<select aria-label="Susun penaja" value={sortKey} onChange={e => setSortKey(e.target.value)} className="input ml-1 !w-auto !py-2 text-xs">{SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          <button aria-label="Tukar arah susunan" onClick={() => setSortDir(sortDir === 'asc' ? 'desc' : 'asc')} className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-50">{sortDir === 'asc' ? <><ChevronUp size={14} />Menaik</> : <><ChevronDown size={14} />Menurun</>}</button></div></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[880px] text-left">
        <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400"><tr><th className={th}>Penaja</th><th className={th}>Hubungan</th><th className={th}>Anak ditaja</th><th className={th}>Komitmen bulanan</th><th className={th}>Tamat terdekat</th><th className={th}>Status</th><th className={`${th} text-right`}>Tindakan</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{view.rows.map(({ sponsor: s, children, nextEnd, commitment, standing, followUps, followUpsLate }) => <tr key={s.id} className="hover:bg-slate-50/70">
          <td className="px-3 py-3.5 2xl:px-4"><button onClick={() => onHistory(s)} className="flex items-center gap-3 text-left"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-600"><HeartHandshake size={17} /></span><span className="min-w-0"><span className="block max-w-[190px] truncate 2xl:max-w-[260px] text-sm font-semibold text-slate-800 hover:text-teal-600" title={s.name}>{s.name}</span><span className="mt-0.5 block text-[11px] text-slate-400">{sponsorCode(s.id)} · {s.type}{s.active === false && <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">Dinyahaktif</span>}</span></span></button></td>
          <td className="px-3 py-3.5 2xl:px-4 text-xs text-slate-500">{s.email ? <p className="max-w-[160px] truncate 2xl:max-w-[210px]" title={s.email}>{s.email}</p> : <p className="text-amber-600">Tiada emel</p>}<p className="mt-0.5">{s.phone || <span className="text-amber-600">Tiada telefon</span>}</p></td>
          <td className="px-3 py-3.5 2xl:px-4"><p className="text-sm font-semibold text-slate-700">{children.length} orang</p>{children.length > 0 && <p className="mt-0.5 max-w-[150px] truncate 2xl:max-w-[200px] text-[11px] text-slate-400" title={children.map(o => o.name).join(', ')}>{children.map(o => o.name).join(', ')}</p>}</td>
          <td className="px-3 py-3.5 2xl:px-4 text-sm font-semibold text-slate-700">{commitment ? <span className="whitespace-nowrap">RM {commitment.toLocaleString()}</span> : <span className="font-normal text-slate-300">—</span>}</td>
          <td className="px-3 py-3.5 2xl:px-4 text-xs text-slate-600">{formatDate(nextEnd)}</td>
          <td className="px-3 py-3.5 2xl:px-4"><div className="flex flex-col items-start gap-1"><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${standing.tone}`}>{standing.label}</span>{standing.payment && <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${standing.payment.tone}`}>{standing.payment.label}</span>}{followUps > 0 && <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${followUpsLate ? 'bg-rose-50 text-rose-700' : 'bg-sky-50 text-sky-700'}`}>{followUps} susulan{followUpsLate ? ` (${followUpsLate} lewat)` : ''}</span>}</div></td>
          <td className="px-3 py-3.5 2xl:px-4"><div className="flex justify-end gap-1"><button aria-label={`Lihat profil ${s.name}`} title="Lihat profil dan sejarah" onClick={() => onHistory(s)} className="rounded-lg p-2 text-slate-400 hover:bg-teal-50 hover:text-teal-600"><ArrowUpRight size={16} /></button><button aria-label={`Kemas kini penaja ${s.name}`} title="Kemas kini maklumat penaja" onClick={() => onEdit(s)} className="rounded-lg p-2 text-slate-400 hover:bg-teal-50 hover:text-teal-700"><Pencil size={15} /></button></div></td>
        </tr>)}</tbody></table></div>
      {!visible.length && <EmptyState icon={<HeartHandshake size={22} strokeWidth={1.6} />} title="Tiada penaja ditemui" description={f.search ? `Tiada penaja sepadan dengan "${f.search}".` : 'Cuba tukar carian atau penapis.'} action={filtered && <button onClick={() => setF(INITIAL)} className="btn btn-light text-xs">Set semula penapis</button>} />}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3"><p className="text-[11px] text-slate-400">Menunjukkan {visible.length} daripada {rows.length} penaja</p><div className="flex flex-wrap items-center gap-4"><PageSizeSelect value={pageSize} onChange={setPageSize} total={visible.length} /><Pagination page={view.page} pageCount={view.pages} onPageChange={next => setPageState({ key: pageKey, page: next })} label="Halaman senarai penaja" /></div></div>
    </div>
  </div>;
}
