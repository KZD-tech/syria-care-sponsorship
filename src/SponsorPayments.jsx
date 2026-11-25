import { useMemo, useRef, useState } from 'react';
import { FileDown, Paperclip, Receipt } from 'lucide-react';
import ExportMenu from './ExportMenu.jsx';
import Pagination from './ui/Pagination.jsx';
import SegmentedControl from './ui/SegmentedControl.jsx';
import DateRangeFilter from './ui/DateRangeFilter.jsx';
import { ALL_DATES, isRangeActive } from './dateRange';
import EmptyState from './ui/EmptyState.jsx';
import { monthLabel, receiptSource, sponsorPaymentHistory } from './payments';
import { paginate } from './masterlistStats';
import { downloadReceipt, receiptBlobUrl } from './lazyPdf.js';
import { openPdfInNewTab } from './openPdf.js';
import ProofLink from './ProofLink.jsx';
import { validateProofFile } from './dbWrite';
import { exportToCSV, exportToExcel, exportFilename, exportErrorText } from './export.js';

const rm = n => `RM ${Number(n).toLocaleString('ms-MY')}`;
const formatDate = d => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const COLUMNS = [
  { key: 'month', label: 'Bulan', value: p => monthLabel(p.month) },
  { key: 'orphanName', label: 'Anak yatim' },
  { key: 'orphanId', label: 'ID anak' },
  { key: 'amount', label: 'Diterima (RM)' },
  { key: 'balance', label: 'Baki prabayar (RM)', value: p => (p.prepaid ? p.balance : '') },
  { key: 'paidAt', label: 'Tarikh diterima', value: p => (p.dateKnown === false ? 'Diimport (tiada tarikh)' : p.paidAt) },
  { key: 'method', label: 'Kaedah' },
  { key: 'reference', label: 'No. rujukan' },
  { key: 'proof', label: 'Bukti', value: p => (p.proofPath ? 'Ada' : '') },
];

const REAL_PAYMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Staff-only: attach a proof to a payment that has none yet. Only real payment rows (not imported ledger months) can carry one. */
function AttachProof({ payment, onAttach, onNotify }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const choose = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateProofFile(file);
    if (err) { onNotify?.(err); return; }
    setBusy(true);
    await onAttach(payment.id, file);
    setBusy(false);
  };
  return <><button type="button" onClick={() => input.current?.click()} disabled={busy} aria-label={`Tambah bukti ${monthLabel(payment.month)} ${payment.orphanName}`} title="Lampirkan bukti pembayaran" className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"><Paperclip size={13} className={busy ? 'animate-pulse' : ''} />{busy ? 'Memuat naik' : 'Tambah'}</button><input ref={input} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden onChange={choose} aria-label="Fail bukti pembayaran" /></>;
}

/** Full payment history of one sponsor, with totals, filters, receipts and export. */
export default function SponsorPayments({ sponsor, orphans, payments, onNotify, onAttachProof }) {
  const [year, setYear] = useState('all');
  const [orphanId, setOrphanId] = useState('all');
  const [range, setRange] = useState(ALL_DATES);
  const [page, setPage] = useState({ key: '', n: 1 });
  const [busy, setBusy] = useState(null);
  const h = useMemo(() => sponsorPaymentHistory(payments, sponsor.id, { year, orphanId, range }), [payments, sponsor.id, year, orphanId, range]);
  const key = `${year}|${orphanId}|${JSON.stringify(range)}`;
  const filtered = year !== 'all' || orphanId !== 'all' || isRangeActive(range);
  const view = paginate(h.rows, page.key === key ? page.n : 1, 12);

  // Prepaid months open the receipt of the payment that covered them (the start of the prepaid block).
  const receipt = async payment => {
    const source = receiptSource(payments, payment);
    if (!source) { onNotify?.('Tiada bayaran asal direkod untuk bulan ini.'); return; }
    const orphan = orphans.find(o => o.id === source.orphanId) || { id: source.orphanId, name: source.orphanName };
    setBusy(payment.id);
    try {
      await openPdfInNewTab({ title: `Resit ${monthLabel(source.month)} · ${orphan.name}`, filename: `Resit-${orphan.id}-${source.month}.pdf`, makeUrl: () => receiptBlobUrl(source, orphan, sponsor, { payments, orphans }), download: () => downloadReceipt(source, orphan, sponsor, { payments, orphans }) });
    } catch { onNotify?.('Resit gagal dijana. Sila cuba lagi.'); }
    setBusy(null);
  };
  const filename = ext => exportFilename(`bayaran-${String(sponsor.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, ext);
  const done = count => onNotify?.(`Data dieksport: ${count} rekod`);
  const tiles = [
    { label: 'Jumlah diterima', value: rm(h.allTimeTotal) },
    { label: 'Bayaran / bulan dilindungi', value: `${h.receivedCount.toLocaleString('ms-MY')} / ${h.count.toLocaleString('ms-MY')}` },
    { label: `Tahun ${new Date().getFullYear()}`, value: rm(h.thisYearTotal) },
    { label: 'Bayaran terakhir', value: h.latest ? monthLabel(h.latest.month) : '—' },
  ];
  const th = 'px-4 py-3 font-semibold';

  return <section className="card overflow-hidden">
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5">
      <div><div className="flex items-center gap-2"><Receipt size={18} className="text-teal-600" /><h2 className="text-base font-bold">Sejarah Pembayaran</h2></div><p className="mt-1 text-xs text-slate-400">Semua bayaran yang direkod untuk penaja ini, termasuk anak yang pernah ditaja.</p></div>
      {h.count > 0 && <ExportMenu onCsv={() => done(exportToCSV(h.rows, filename('csv'), COLUMNS))} onExcel={async () => done(await exportToExcel(h.rows, filename('xlsx'), 'Bayaran', COLUMNS))} onError={e => onNotify?.(`Eksport gagal: ${exportErrorText(e)}`)} />}
    </div>
    <div className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-4">{tiles.map(t => <div key={t.label} className="bg-white p-4"><p className="text-[11px] text-slate-400">{t.label}</p><p className="mt-1 text-lg font-bold text-slate-800">{t.value}</p></div>)}</div>
    {h.count > 0 && <div className="flex flex-wrap items-center gap-3 border-y border-slate-100 px-5 py-3">
      <SegmentedControl label="Tahun bayaran" value={year} onValueChange={setYear} options={[{ value: 'all', label: 'Semua' }, ...h.years.map(y => ({ value: y, label: y }))]} />
      {h.children.length > 1 && <label className="flex items-center gap-2 text-xs font-medium text-slate-500">Anak<select aria-label="Tapis anak" value={orphanId} onChange={e => setOrphanId(e.target.value)} className="input !w-auto !py-2 text-xs"><option value="all">Semua anak</option>{h.children.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      <DateRangeFilter label="Tarikh bayaran" value={range} onChange={setRange} />
      {filtered && <p className="ml-auto text-xs text-slate-500">Jumlah ditapis: <span className="font-bold text-slate-800">{rm(h.total)}</span> ({h.rows.length} bayaran)</p>}
    </div>}
    {h.rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left">
      <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400"><tr><th className={th}>Bulan</th><th className={th}>Anak yatim</th><th className={`${th} text-right`}>Diterima</th><th className={th}>Tarikh diterima</th><th className={th}>Kaedah</th><th className={th}>Rujukan</th><th className={th}>Bukti</th><th className={`${th} text-right`}>Resit</th></tr></thead>
      <tbody className="divide-y divide-slate-100">{view.rows.map(p => <tr key={p.id} className="hover:bg-slate-50/70">
        <td className="px-4 py-3 text-xs font-semibold text-slate-700">{monthLabel(p.month)}</td>
        <td className="px-4 py-3 text-xs text-slate-600">{p.orphanName}<p className="text-[10px] text-slate-400">{p.orphanId}</p></td>
        <td className="px-4 py-3 text-right text-sm tabular-nums">{p.prepaid ? <span className="text-xs text-slate-400" title="Bulan ini dilindungi bayaran pendahuluan">Prabayar · baki {rm(p.balance)}</span> : <span className="font-semibold text-slate-800">{rm(p.amount)}</span>}</td>
        <td className="px-4 py-3 text-xs text-slate-500">{p.dateKnown === false ? <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500" title="Dari masterlist: tarikh terima sebenar tidak direkod">Diimport</span> : formatDate(p.paidAt)}</td>
        <td className="px-4 py-3 text-xs text-slate-500">{p.method || '—'}</td>
        <td className="px-4 py-3 text-xs text-slate-500">{p.reference || '—'}</td>
        <td className="px-4 py-3">{p.proofPath ? <ProofLink path={p.proofPath} onError={onNotify} /> : onAttachProof && REAL_PAYMENT.test(String(p.id)) && !p.prepaid ? <AttachProof payment={p} onAttach={onAttachProof} onNotify={onNotify} /> : <span className="text-xs text-slate-300">—</span>}</td>
        <td className="px-4 py-3 text-right">{<button onClick={() => receipt(p)} disabled={busy === p.id} aria-label={`Resit ${monthLabel(p.month)} ${p.orphanName}`} title={p.prepaid ? 'Buka resit bayaran asal yang melindungi bulan ini' : 'Buka resit'} className="rounded-lg p-2 text-slate-400 hover:bg-teal-50 hover:text-teal-700 disabled:opacity-40"><FileDown size={15} /></button>}{p.prepaid && <span className="sr-only"> (resit bayaran asal)</span>}</td>
      </tr>)}</tbody></table></div>
      : <EmptyState icon={<Receipt size={22} strokeWidth={1.6} />} title="Tiada bayaran direkod" description={h.count ? 'Tiada bayaran untuk penapis ini.' : 'Bayaran yang direkod untuk penaja ini akan dipaparkan di sini.'} />}
    {h.rows.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3"><p className="text-[11px] text-slate-400">Menunjukkan {view.from}–{view.to} daripada {h.rows.length} bayaran</p><Pagination page={view.page} pageCount={view.pages} onPageChange={n => setPage({ key, n })} label="Halaman sejarah pembayaran" /></div>}
  </section>;
}
