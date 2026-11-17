import { useMemo, useState } from 'react';
import { ArrowUpRight, HandHeart, Handshake, Search, UserCheck, Users } from 'lucide-react';
import ExportMenu from './ExportMenu.jsx';
import AnimatedCounter from './ui/AnimatedCounter.jsx';
import Pagination from './ui/Pagination.jsx';
import EmptyState from './ui/EmptyState.jsx';
import { exportToCSV, exportToExcel, exportFilename, exportErrorText, ORPHAN_COLUMNS } from './export.js';
import { getSponsorshipStatus } from './domain';
import { filterMasterlist, summarize, paginate, statusByNgo, ageHistogram, paidChildrenPerMonth, NO_NGO, STATUS_NAMES } from './masterlistStats';
import { AgeHistogram, BarChart, GENDER_COLORS, StatusByNgoChart, Tip, TrendChart, WaffleChart, BAR, fmt } from './MasterlistCharts.jsx';
import { TODAY } from './domain';

// Chart colours: brand teal for single-series bars; blue/orange are validated categorical slots 1-2; gray = unknown.
const SPONSORSHIP_LABEL = { active: 'Aktif', expiring: 'Hampir tamat', inactive: 'Tidak aktif' };
const INITIAL = { search: '', ngo: 'all', status: 'all', payment: 'all' };

function StatTile({ label, value, note, icon: Icon, tone }) {
  return <div className="card p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="eyebrow">{label}</p><p className="mt-2 text-3xl font-bold leading-none text-slate-900"><AnimatedCounter value={value} /></p><p className="mt-2.5 text-[11px] font-semibold" style={{ color: tone.text }}>{note}</p></div><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: tone.bg, color: tone.text }}><Icon size={21} /></span></div></div>;
}

export default function MasterlistDashboard({ orphans, payments = [], monthlyCounts = [], onSelectOrphan, onNotify }) {
  const [f, setF] = useState(INITIAL);
  const [page, setPage] = useState(1);
  const [tip, setTip] = useState(null);
  const set = patch => { setF(current => ({ ...current, ...patch })); setPage(1); };

  const ngoOptions = useMemo(() => [...new Set(orphans.map(o => String(o.ngo || '').trim() || NO_NGO))].sort(), [orphans]);
  const paymentOptions = useMemo(() => [...new Set(orphans.map(o => String(o.typeOfPayment || '').trim() || NO_NGO))].sort(), [orphans]);
  const rows = useMemo(() => filterMasterlist(orphans, f), [orphans, f]);
  const stats = useMemo(() => summarize(rows), [rows]);
  const byNgo = useMemo(() => statusByNgo(rows), [rows]);
  const ages = useMemo(() => ageHistogram(rows, Number(TODAY.slice(0, 4))), [rows]);
  const paid = useMemo(() => paidChildrenPerMonth(payments, rows.map(o => o.id), TODAY.slice(0, 7)), [payments, rows]);
  const view = paginate(rows, page, 25);
  const filtered = JSON.stringify(f) !== JSON.stringify(INITIAL);

  const exportRows = () => rows.map(o => ({ ...o, statusLabel: STATUS_NAMES[o.status] || o.status || '', sponsorshipLabel: SPONSORSHIP_LABEL[getSponsorshipStatus(o)], sponsorLabel: o.sponsorName || '' }));
  const done = count => onNotify?.(`Data dieksport: ${count} rekod`);
  const failed = error => onNotify?.(`Eksport gagal: ${exportErrorText(error)}`);

  const th = 'px-4 py-3 font-semibold';
  const select = 'input !w-full !py-2 text-xs';
  return <div className="fade-in space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="eyebrow mb-2 text-teal-600">Ringkasan & metrik</p><h1 className="text-2xl font-bold sm:text-[28px]">Analisis Masterlist</h1><p className="mt-1.5 text-sm text-slate-500">Menunjukkan {fmt(rows.length)} daripada {fmt(orphans.length)} rekod. Semua kad, carta dan jadual mengikut penapis di bawah.</p></div>
      <ExportMenu onCsv={() => done(exportToCSV(exportRows(), exportFilename('masterlist', 'csv'), ORPHAN_COLUMNS))} onExcel={async () => done(await exportToExcel(exportRows(), exportFilename('masterlist', 'xlsx'), 'Masterlist', ORPHAN_COLUMNS))} onError={failed} label="Muat turun" /></div>

    <div className="card p-4"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end">
      <label className="text-[11px] font-semibold text-slate-500">Carian kata kunci<div className="relative mt-1"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Carian kata kunci" value={f.search} onChange={e => set({ search: e.target.value })} className="input !py-2 !pl-9 text-xs" placeholder="Nama, kod, penaja, lokasi..." /></div></label>
      <label className="text-[11px] font-semibold text-slate-500">Tapis NGO<select aria-label="Tapis NGO" value={f.ngo} onChange={e => set({ ngo: e.target.value })} className={`${select} mt-1`}><option value="all">Semua NGO</option>{ngoOptions.map(v => <option key={v} value={v}>{v}</option>)}</select></label>
      <label className="text-[11px] font-semibold text-slate-500">Tapis status<select aria-label="Tapis status" value={f.status} onChange={e => set({ status: e.target.value })} className={`${select} mt-1`}><option value="all">Semua status</option>{Object.entries(STATUS_NAMES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="text-[11px] font-semibold text-slate-500">Jenis pembayaran<select aria-label="Jenis pembayaran" value={f.payment} onChange={e => set({ payment: e.target.value })} className={`${select} mt-1`}><option value="all">Semua jenis</option>{paymentOptions.map(v => <option key={v} value={v}>{v}</option>)}</select></label>
      <button onClick={() => { setF(INITIAL); setPage(1); }} disabled={!filtered} className="btn btn-light !py-2 text-xs disabled:opacity-40">Set semula</button></div></div>

    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile label="Jumlah keseluruhan" value={stats.total} note="Anak yatim berdaftar" icon={Users} tone={{ bg: '#eef2ff', text: '#4f46e5' }} />
      <StatTile label="Status aktif" value={stats.active} note="Dalam penjagaan & tajaan" icon={UserCheck} tone={{ bg: '#ecfdf5', text: '#047857' }} />
      <StatTile label="Rangkaian NGO" value={stats.ngoCount} note="Rakan kerjasama utama" icon={Handshake} tone={{ bg: '#fff7ed', text: '#c2410c' }} />
      <StatTile label="Jumlah penyumbang" value={stats.donorCount} note="Individu & organisasi" icon={HandHeart} tone={{ bg: '#fff1f2', text: '#be123c' }} />
    </div>

    <TrendChart title="Trend tajaan bulanan" subtitle={`Bilangan anak ditaja setiap bulan. Garis laporan ialah angka rasmi dan tidak terjejas oleh penapis; garis bayaran mengikut penapis di atas.`}
      primary={{ label: 'Laporan bulanan', color: BAR, points: monthlyCounts }} secondary={paid.length ? { label: 'Anak dengan bayaran direkod', color: '#898781', points: paid } : null} />

    <div className="grid gap-4 lg:grid-cols-3">
      <StatusByNgoChart className="lg:col-span-2" items={byNgo} onTip={setTip} />
      <WaffleChart title="Demografi jantina" subtitle="Nisbah anak yatim lelaki dan perempuan." items={stats.byGender} colors={GENDER_COLORS} onTip={setTip} />
      <BarChart className="lg:col-span-2" title="Pecahan mengikut lokasi" subtitle={`${fmt(stats.locationCount)} lokasi. Lokasi terkecil digabungkan sebagai Lain-lain.`} items={stats.byLocation} total={stats.total} onTip={setTip} />
      <AgeHistogram bins={ages.bins} unknown={ages.unknown} onTip={setTip} />
    </div>

    <div className="card overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5"><p className="text-sm font-semibold">Menampilkan {fmt(view.from)} - {fmt(view.to)} daripada {fmt(rows.length)} rekod</p><p className="text-[11px] text-slate-400">Klik pada baris untuk perincian penuh</p></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[920px] text-left"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400"><tr><th className={th}>Kod / SC</th><th className={th}>Nama anak yatim</th><th className={th}>Jantina / umur</th><th className={th}>NGO</th><th className={th}>Lokasi</th><th className={th}>Penyumbang</th><th className={th}>Status</th><th className={`${th} text-right`}>Tindakan</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{view.rows.map(o => <tr key={o.id} onClick={() => onSelectOrphan?.(o)} className="cursor-pointer hover:bg-slate-50/70">
          <td className="px-4 py-3 text-xs font-semibold text-slate-700">{o.id}{o.scCode && <p className="mt-0.5 text-[10px] font-normal text-slate-400">{o.scCode}</p>}</td>
          <td className="px-4 py-3 text-sm font-semibold text-slate-800">{o.name}</td>
          <td className="px-4 py-3 text-xs text-slate-500">{o.gender}{o.age ? ` · ${o.age} tahun` : ''}</td>
          <td className="px-4 py-3">{o.ngo ? <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold tracking-wide text-slate-600">{o.ngo}</span> : <span className="text-xs text-slate-300">—</span>}</td>
          <td className="px-4 py-3 text-xs text-slate-500">{o.location || <span className="text-slate-300">—</span>}</td>
          <td className="px-4 py-3 text-xs text-slate-500">{o.sponsorName || <span className="text-amber-600">Belum ditaja</span>}</td>
          <td className="px-4 py-3">{o.status === 'tabung_yatim' ? <span className="rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-700">Tabung Yatim</span> : <span className={`status status-${o.status === 'active' ? 'active' : 'inactive'}`}>{STATUS_NAMES[o.status] || 'Tidak aktif'}</span>}</td>
          <td className="px-4 py-3 text-right"><button aria-label={`Lihat ${o.name}`} onClick={e => { e.stopPropagation(); onSelectOrphan?.(o); }} className="rounded-lg p-2 text-slate-400 hover:bg-teal-50 hover:text-teal-600"><ArrowUpRight size={16} /></button></td></tr>)}</tbody></table></div>
      {!rows.length && <EmptyState title="Tiada rekod ditemui" description="Cuba tukar carian atau penapis." action={<button onClick={() => { setF(INITIAL); setPage(1); }} className="btn btn-light text-xs">Set semula penapis</button>} />}
      <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3"><p className="text-[11px] text-slate-400">Halaman {view.page} daripada {view.pages}</p>
        <Pagination page={view.page} pageCount={view.pages} onPageChange={setPage} label="Halaman masterlist" /></div></div>
    <Tip tip={tip} />
  </div>;
}
