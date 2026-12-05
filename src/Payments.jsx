import { Fragment, useMemo, useState } from 'react';
import { Banknote, CalendarDays, Check, ChevronDown, FileText, Mail, MessageCircle, Plus, Receipt, Search, WalletCards } from 'lucide-react';
import { createPayment, getMonthPayment, getOrphanLedger, getMonthlyAmount, monthLabel, paymentSummary, receiptSource } from './payments';
import { TODAY } from './domain';
import ExportMenu from './ExportMenu.jsx';
import { exportToCSV, exportToExcel, exportFilename, exportErrorText, PAYMENT_COLUMNS } from './export.js';
import { downloadReceipt, receiptAttachment, receiptBlobUrl, sendReceiptEmail } from './lazyPdf.js';
import { emailApiEnabled, sendEmails } from './emailApi';
import { sendWhatsapp, whatsappResultText } from './whatsappApi';
import { whatsappApiEnabled } from './reminderApi';
import { openPdfInNewTab } from './openPdf.js';
import ProofPicker from './ProofPicker.jsx';
import ProofLink from './ProofLink.jsx';
import { removeProof, uploadProof } from './dbWrite';

const money = value => `RM ${Number(value).toLocaleString('ms-MY')}`;
const PAYMENT_STATUS_LABEL = { paid: 'Sudah Bayar', due: 'Belum Bayar', overdue: 'Tertunggak', upcoming: 'Akan Datang' };
function PaymentStatus({ status }) {
  const label = PAYMENT_STATUS_LABEL[status];
  const color = status === 'paid' ? 'bg-emerald-50 text-emerald-700' : status === 'overdue' ? 'bg-red-50 text-red-600' : status === 'due' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${color}`}>{label}</span>;
}

/** Recorded payment for the month: money received, or a prepaid month covered by an earlier lump sum. */
function PaymentCell({ payment }) {
  const date = payment.dateKnown === false ? 'Diimport' : payment.paidAt;
  if (payment.prepaid) return <><p className="font-semibold text-teal-700">Prabayar</p><p className="mt-1 text-slate-400">Baki {money(payment.balance)}</p></>;
  return <><p>{date}</p><p className="mt-1 text-slate-400">{money(payment.amount)}{payment.reference ? ` · ${payment.reference}` : ''}</p></>;
}

/** Month-by-month ledger of one sponsorship, shown under its row. */
function LedgerPanel({ orphan, sponsor, payments, onClose }) {
  const rows = getOrphanLedger(orphan, sponsor, payments, TODAY.slice(0, 7));
  return <div className="rounded-xl border border-slate-200 bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-bold">Ledger: {orphan.name}</h3><p className="mt-1 text-xs text-slate-400">{sponsor?.name} · {orphan.startDate || '?'} hingga {orphan.endDate || '?'} · {money(getMonthlyAmount(orphan, sponsor))}/bulan</p></div><button onClick={onClose} className="text-xs font-semibold text-slate-400 hover:text-slate-600">Tutup ledger</button></div>
    {rows.length ? <div className="mt-3 max-h-80 overflow-y-auto"><table className="w-full min-w-[550px] text-left"><tbody className="divide-y divide-slate-100">{rows.map(row => <tr key={row.month}>
      <td className="py-2.5 text-xs font-semibold">{monthLabel(row.month)}</td><td className="py-2.5 text-xs text-slate-500">Bil {row.dueDate}</td><td className="py-2.5 text-xs font-semibold">{money(row.amount)}</td><td className="py-2.5"><PaymentStatus status={row.status} /></td>
      <td className="py-2.5 text-right text-xs text-slate-500">{row.payment ? (row.payment.prepaid ? `Prabayar · baki ${money(row.payment.balance)}` : `${row.payment.dateKnown === false ? 'Diimport' : row.payment.paidAt} · ${money(row.payment.amount)}${row.payment.reference ? ` · ${row.payment.reference}` : ''}`) : '—'}</td></tr>)}</tbody></table></div>
      : <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Tarikh mula atau tamat tajaan belum diisi, jadi ledger tidak dapat dikira. Kemas kini tarikh tajaan dalam profil anak.</p>}
  </div>;
}

export default function Payments({ orphans, sponsors, payments, onAdd, actor, onNotify }) {
  const [month, setMonth] = useState(TODAY.slice(0, 7));
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [checkedIds, setCheckedIds] = useState([]);
  const [showBulk, setShowBulk] = useState(false);
  const [notice, setNotice] = useState('');
  const [receiptBusy, setReceiptBusy] = useState(null);
  const [emailBusy, setEmailBusy] = useState(null);
  const summary = paymentSummary(orphans, sponsors, payments, month);
  const rows = useMemo(() => orphans.filter(o => o.sponsorId && `${o.name} ${o.id} ${sponsors.find(s => s.id === o.sponsorId)?.name}`.toLowerCase().includes(query.toLowerCase())), [orphans, sponsors, query]);
  const selected = orphans.find(o => o.id === selectedId);
  // Eksport ikut paparan semasa: baris yang sama dengan jadual (selepas carian) + bulan dipilih.
  const exportRows = () => rows.map(o => {
    const owner = sponsors.find(s => s.id === o.sponsorId);
    const payment = getMonthPayment(payments, o.id, month);
    const status = payment ? 'paid' : getOrphanLedger(o, owner, payments, TODAY.slice(0, 7)).find(row => row.month === month)?.status || 'upcoming';
    return {
      monthLabel: monthLabel(month),
      sponsorName: owner?.name || '',
      orphanName: o.name,
      orphanId: o.id,
      monthlyAmount: getMonthlyAmount(o, owner),
      statusLabel: PAYMENT_STATUS_LABEL[status],
      paidAt: payment?.paidAt || '',
      paidAmount: payment?.amount ?? '',
      reference: payment?.reference || '',
      method: payment?.method || ''
    };
  });
  const notifyExport = count => onNotify?.(`Data dieksport: ${count} rekod`);
  const notifyExportError = error => onNotify?.(`Eksport gagal: ${exportErrorText(error)}`);
  const exportPaymentsCsv = () => notifyExport(exportToCSV(exportRows(), exportFilename('bayaran-bulanan', 'csv'), PAYMENT_COLUMNS));
  const exportPaymentsExcel = async () => notifyExport(await exportToExcel(exportRows(), exportFilename('bayaran-bulanan', 'xlsx'), 'Bayaran Bulanan', PAYMENT_COLUMNS));
  const rowIds = rows.map(o => o.id);
  const checkedRows = rowIds.filter(id => checkedIds.includes(id));
  const allChecked = rowIds.length > 0 && checkedRows.length === rowIds.length;
  const someChecked = checkedRows.length > 0 && !allChecked;
  const chosen = checkedRows.map(id => orphans.find(o => o.id === id)).filter(Boolean);
  const toggleRow = id => setCheckedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  const toggleAll = () => setCheckedIds(allChecked ? [] : rowIds);
  const changeMonth = value => { setMonth(value); setCheckedIds([]); };
  // Opens the receipt in a new tab; prepaid months use the payment that covered them.
  const handleReceipt = async (payment, orphan, sponsor) => {
    const source = receiptSource(payments, payment);
    if (!source) { onNotify?.('Tiada bayaran asal direkod untuk bulan ini.'); return; }
    setReceiptBusy(payment.id);
    try {
      await openPdfInNewTab({ title: `Resit ${monthLabel(source.month)} · ${orphan.name}`, filename: `Resit-${orphan.id}-${source.month}.pdf`, makeUrl: () => receiptBlobUrl(source, orphan, sponsor, { payments, orphans }), download: () => downloadReceipt(source, orphan, sponsor, { payments, orphans }) });
    } catch {
      onNotify?.('Resit tidak dapat dijana. Sila cuba lagi.');
    } finally {
      setReceiptBusy(null);
    }
  };
  const handleEmail = async (payment, orphan, sponsor) => {
    const source = receiptSource(payments, payment);
    if (!source) { onNotify?.('Tiada bayaran asal direkod untuk bulan ini.'); return; }
    setEmailBusy(payment.id);
    try {
      if (emailApiEnabled()) {
        // Real email: the official receipt (PDF) is attached to a branded email sent from the system.
        const file = await receiptAttachment(source, orphan, sponsor, { payments });
        const { configured, results } = await sendEmails([{ kind: 'receipt', sponsorId: sponsor.id, attachment: { filename: file.filename, base64: file.base64 },
          data: { receiptNo: file.receiptNo, orphanName: orphan.name, month: source.month, amount: Number(source.amount), paidAt: source.paidAt, method: source.method, reference: source.reference } }]);
        const sent = results[0];
        onNotify?.(configured === false ? 'Penghantaran emel belum disambungkan di pelayan.' : sent?.ok ? `Resit dihantar kepada ${sponsor.email}.` : `Resit tidak dihantar: ${sent?.error || 'ralat tidak diketahui'}`);
      } else {
        await sendReceiptEmail(source, orphan, sponsor, { payments, notify: onNotify });
      }
    } catch {
      onNotify?.('Resit tidak dapat dijana. Sila cuba lagi.');
    } finally {
      setEmailBusy(null);
    }
  };
  const handleWhatsapp = async (payment, orphan, sponsor) => {
    const source = receiptSource(payments, payment);
    if (!source) { onNotify?.('Tiada bayaran asal direkod untuk bulan ini.'); return; }
    setEmailBusy(payment.id);
    try {
      const file = await receiptAttachment(source, orphan, sponsor, { payments });
      const result = await sendWhatsapp({ kind: 'receipt', sponsorId: sponsor.id, attachment: { filename: file.filename, base64: file.base64 },
        data: { receiptNo: file.receiptNo, orphanName: orphan.name, month: source.month, amount: Number(source.amount), paidAt: source.paidAt } });
      onNotify?.(whatsappResultText(result, sponsor.name));
    } catch (e) {
      onNotify?.(e.message || 'Resit tidak dapat dihantar.');
    } finally {
      setEmailBusy(null);
    }
  };
  return <div className="fade-in space-y-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="eyebrow mb-2 text-teal-600">Kewangan tajaan</p><h1 className="text-2xl font-bold sm:text-[28px]">Bayaran Bulanan</h1><p className="mt-1.5 text-sm text-slate-500">Pantau ansuran bulanan, kutipan dan tunggakan setiap penaja.</p></div><div className="flex flex-wrap gap-2"><ExportMenu onCsv={exportPaymentsCsv} onExcel={exportPaymentsExcel} onError={notifyExportError} /><button onClick={() => setShowForm(true)} className="btn btn-primary"><Plus size={17} />Rekod Bayaran</button></div></div>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-100 bg-teal-50/60 p-4"><div className="flex items-center gap-2 text-xs text-teal-800"><CalendarDays size={17} /><span className="font-semibold">Tempoh pemantauan: {monthLabel(month)}</span></div><label className="flex items-center gap-2 text-xs text-slate-500">Pilih bulan<input aria-label="Bulan pemantauan" type="month" className="input !w-auto !py-2" value={month} onChange={e => changeMonth(e.target.value)} /></label></div>
    {notice && <p role="status" className="rounded-xl border border-teal-100 bg-teal-50 px-4 py-3 text-xs font-semibold text-teal-800">{notice}</p>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[{ label: 'Jangkaan Bulan Ini', value: money(summary.expected), icon: WalletCards }, { label: 'Sudah Dikutip', value: money(summary.collected), icon: Banknote }, { label: 'Belum Dikutip', value: money(summary.outstanding), icon: FileText }, { label: 'Belum Selesai', value: `${summary.unpaidCount} tajaan`, icon: CalendarDays }].map(({ label, value, icon: Icon }) => <div className="card p-4 sm:p-5" key={label}><Icon size={19} className="text-teal-600" /><p className="mt-4 text-xl font-bold sm:text-2xl">{value}</p><p className="mt-1 text-xs text-slate-500">{label}</p></div>)}</div>
    <div className="card overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-sm font-bold">Status Ansuran Penaja</h2><p className="mt-1 text-[11px] text-slate-400">Tertunggak selepas 7 hari daripada tarikh bil bulanan. Tanda kotak untuk rekod pukal.</p></div><div className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Cari bayaran" className="input w-64 pl-9" placeholder="Cari anak atau penaja..." value={query} onChange={e => setQuery(e.target.value)} /></div></div>{chosen.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-teal-100 bg-teal-50 px-5 py-3"><p className="text-xs font-semibold text-teal-800">{chosen.length} dipilih</p><div className="flex items-center gap-2"><button onClick={() => setCheckedIds([])} className="btn btn-light !px-3 !py-2 text-xs">Kosongkan</button><button onClick={() => setShowBulk(true)} className="btn btn-primary !px-3 !py-2 text-xs"><Banknote size={15} />Rekod Bayaran Pukal</button></div></div>}<div className="overflow-x-auto"><table className="w-full min-w-[840px] text-left"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400"><tr><th className="w-10 py-3 pl-5 pr-0"><input type="checkbox" aria-label="Pilih Semua" title="Pilih semua" className="h-4 w-4 cursor-pointer accent-teal-700" checked={allChecked} ref={el => { if (el) el.indeterminate = someChecked; }} onChange={toggleAll} /></th><th className="px-5 py-3">Penaja / Anak</th><th className="px-5 py-3">Ansuran Bulanan</th><th className="px-5 py-3">Status {monthLabel(month)}</th><th className="px-5 py-3">Bayaran Direkod</th><th className="px-5 py-3 text-right">Tindakan</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map(o => { const s = sponsors.find(s => s.id === o.sponsorId); const payment = getMonthPayment(payments, o.id, month); const ledger = getOrphanLedger(o, s, payments, TODAY.slice(0, 7)); const status = payment ? 'paid' : ledger.find(x => x.month === month)?.status || 'upcoming'; const isChecked = checkedIds.includes(o.id); const open = selectedId === o.id; return <Fragment key={o.id}><tr className={isChecked || open ? 'bg-teal-50/40' : 'hover:bg-slate-50/50'}><td className="py-4 pl-5 pr-0"><input type="checkbox" aria-label={`Pilih bayaran ${o.name}`} className="h-4 w-4 cursor-pointer accent-teal-700" checked={isChecked} onChange={() => toggleRow(o.id)} /></td><td className="px-5 py-4"><p className="text-sm font-semibold">{s.name}</p><p className="mt-1 text-[11px] text-slate-400">{o.name} · {o.id}</p></td><td className="px-5 py-4 text-sm font-semibold text-teal-700">{money(getMonthlyAmount(o, s))}</td><td className="px-5 py-4"><PaymentStatus status={status} /></td><td className="px-5 py-4 text-xs text-slate-500">{payment ? <PaymentCell payment={payment} /> : '—'}</td><td className="px-5 py-4"><div className="flex justify-end gap-2">{payment && <><ProofLink path={payment.proofPath} onError={onNotify} /><button onClick={() => handleReceipt(payment, o, s)} disabled={receiptBusy === payment.id} title="Muat turun resit PDF" className="btn btn-light !px-3 !py-2 text-xs"><Receipt size={14} className={receiptBusy === payment.id ? 'animate-pulse' : ''} />Resit</button><button onClick={() => handleEmail(payment, o, s)} disabled={emailBusy === payment.id} title="Emel resit kepada penaja" aria-label={`Emel resit ${o.name}`} className="btn btn-light !px-2 !py-2 text-xs"><Mail size={14} className={emailBusy === payment.id ? 'animate-pulse' : ''} /></button>{whatsappApiEnabled() && <button onClick={() => handleWhatsapp(payment, o, s)} disabled={emailBusy === payment.id} title="Hantar resit melalui WhatsApp (sistem)" aria-label={`WhatsApp resit ${o.name}`} className="btn btn-light !px-2 !py-2 text-xs"><MessageCircle size={14} /></button>}</>}<button onClick={() => setSelectedId(open ? null : o.id)} aria-expanded={open} className={`btn !px-3 !py-2 text-xs ${open ? 'btn-primary' : 'btn-light'}`}>Ledger<ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} /></button>{!payment && <button onClick={() => { setSelectedId(o.id); setShowForm(true); }} className="btn btn-primary !px-3 !py-2 text-xs">Rekod</button>}</div></td></tr>{open && <tr><td colSpan={6} className="bg-slate-50/70 px-5 pb-5 pt-1"><LedgerPanel orphan={o} sponsor={s} payments={payments} onClose={() => setSelectedId(null)} /></td></tr>}</Fragment>; })}</tbody></table></div></div>
    {showForm && <PaymentForm orphans={orphans} sponsors={sponsors} payments={payments} initialOrphan={selected} actor={actor} onClose={() => setShowForm(false)} onNotify={onNotify} onSave={async payment => { const saved = await onAdd(payment); if (saved) setShowForm(false); return saved; }} />}
    {showBulk && <BulkPaymentForm orphans={chosen} sponsors={sponsors} payments={payments} month={month} actor={actor} onAdd={onAdd} onClose={() => setShowBulk(false)} onSaved={(created, skipped) => { setShowBulk(false); setCheckedIds([]); setNotice(`${created.length} bayaran direkod untuk ${monthLabel(month)}${skipped > 0 ? `, ${skipped} dilangkau kerana sudah dibayar` : ''}.`); }} />}
  </div>;
}

export function BulkPaymentForm({ orphans, sponsors, payments, month, actor, onAdd, onClose, onSaved }) {
  const [amounts, setAmounts] = useState(() => Object.fromEntries(orphans.map(o => [o.id, String(getMonthlyAmount(o, sponsors.find(s => s.id === o.sponsorId)))])));
  const [paidAt, setPaidAt] = useState(TODAY);
  const [reference, setReference] = useState('');
  const [proof, setProof] = useState(null);
  const [error, setError] = useState('');
  const entries = orphans.map(o => ({ orphan: o, sponsor: sponsors.find(s => s.id === o.sponsorId), existing: getMonthPayment(payments, o.id, month) }));
  const pending = entries.filter(entry => !entry.existing);
  const skipped = entries.length - pending.length;
  const total = pending.reduce((sum, entry) => sum + (Number(amounts[entry.orphan.id]) || 0), 0);
  const [saving, setSaving] = useState(false);
  const submit = async event => {
    event.preventDefault();
    if (saving) return;
    if (pending.length === 0) return setError('Semua tajaan yang dipilih sudah ada bayaran untuk bulan ini.');
    const blank = pending.find(entry => !(Number(amounts[entry.orphan.id]) > 0));
    if (blank) return setError(`Jumlah untuk ${blank.orphan.name} mesti lebih daripada RM0.`);
    const usedIds = new Set(payments.map(payment => payment.id));
    let proofPath = '';
    try {
      setSaving(true);
      proofPath = proof ? await uploadProof(proof) : '';
      const created = pending.map(entry => {
        const payment = createPayment({ orphan: entry.orphan, sponsor: entry.sponsor, month, amount: amounts[entry.orphan.id], paidAt, reference, actor, proofPath });
        let id = payment.id; let suffix = 1;
        while (usedIds.has(id)) id = `PAY-${Date.now()}-${suffix++}`;
        usedIds.add(id);
        return { ...payment, id };
      });
      const results = await Promise.all(created.map(payment => onAdd(payment)));
      setSaving(false);
      const saved = results.filter(Boolean);
      if (!saved.length && proofPath) await removeProof(proofPath);
      if (saved.length < created.length) return setError(`${saved.length} daripada ${created.length} bayaran disimpan. Yang gagal masih dalam senarai; semak mesej ralat dan cuba lagi.`);
      onSaved(saved, skipped);
    } catch (err) { setSaving(false); if (proofPath) removeProof(proofPath); setError(err.message); }
  };
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true"><form onSubmit={submit} className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold">Rekod Bayaran Pukal</h2><p className="mt-1 text-xs text-slate-400">{pending.length} tajaan akan direkod untuk {monthLabel(month)}.</p></div><p className="rounded-lg bg-teal-50 px-3 py-1.5 text-sm font-bold text-teal-700">{money(total)}</p></div>
    <div className="mt-5 max-h-64 space-y-2 overflow-y-auto pr-1">{entries.map(entry => <div key={entry.orphan.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${entry.existing ? 'border-amber-100 bg-amber-50/60' : 'border-slate-100'}`}><div className="min-w-0"><p className="text-sm font-semibold">{entry.orphan.name}</p><p className="mt-0.5 text-[11px] text-slate-400">{entry.sponsor?.name} · {entry.orphan.id}</p>{entry.existing && <p className="mt-1 text-[11px] font-semibold text-amber-700">Amaran: sudah dibayar {money(entry.existing.amount)} pada {entry.existing.paidAt} — akan dilangkau.</p>}</div><input aria-label={`Jumlah bayaran ${entry.orphan.name}`} type="number" min="1" className="input !w-28 text-right" disabled={!!entry.existing} value={amounts[entry.orphan.id]} onChange={e => setAmounts({ ...amounts, [entry.orphan.id]: e.target.value })} /></div>)}</div>
    {skipped > 0 && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-700">{skipped} tajaan dilangkau kerana bayaran {monthLabel(month)} sudah direkod. Semak ledger untuk elak bayaran berganda.</p>}
    <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Tarikh bayaran diterima<input aria-label="Tarikh bayaran pukal" required type="date" className="input mt-1.5" value={paidAt} onChange={e => setPaidAt(e.target.value)} /></label><label className="text-xs font-semibold text-slate-600">No. resit / rujukan (pilihan)<input aria-label="Rujukan bayaran pukal" className="input mt-1.5" value={reference} onChange={e => setReference(e.target.value)} placeholder="Contoh: BA-2026-001" /></label></div>
    <div className="mt-4"><ProofPicker file={proof} onChange={setProof} disabled={saving} hint="Satu bukti dikongsi oleh semua bayaran dalam kumpulan ini." /></div>
    {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-600">{error}</p>}
    <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={onClose} className="btn btn-light">Batal</button><button className="btn btn-primary" disabled={pending.length === 0 || saving}><Check size={16} />Rekod {pending.length} Bayaran</button></div></form></div>;
}


export function PaymentForm({ orphans, sponsors, payments, initialOrphan, actor, onClose, onSave, onNotify, fixedSponsorId = null, initialMonth = TODAY.slice(0, 7) }) {
  const available = orphans.filter(o => o.sponsorId && (!fixedSponsorId || o.sponsorId === fixedSponsorId));
  const [orphanId, setOrphanId] = useState(initialOrphan?.id || available[0]?.id || '');
  const orphan = orphans.find(o => o.id === orphanId);
  const sponsor = sponsors.find(s => s.id === orphan?.sponsorId);
  const [month, setMonth] = useState(initialMonth);
  const [amount, setAmount] = useState(getMonthlyAmount(orphan, sponsor));
  const [paidAt, setPaidAt] = useState(TODAY);
  const [reference, setReference] = useState('');
  const [proof, setProof] = useState(null);
  const [error, setError] = useState('');
  const existing = getMonthPayment(payments, orphanId, month);
  const changeOrphan = id => { const o = orphans.find(o => o.id === id); setOrphanId(id); setAmount(getMonthlyAmount(o, sponsors.find(s => s.id === o.sponsorId))); };
  const [saving, setSaving] = useState(false);
  const submit = async event => { event.preventDefault(); if (saving) return; if (existing) return setError(`Bayaran ${monthLabel(month)} telah direkodkan. Semak ledger untuk mengelakkan bayaran berganda.`);
    let payment;
    try { payment = createPayment({ orphan, sponsor, month, amount, paidAt, reference, actor }); } catch (err) { return setError(err.message); }
    setSaving(true);
    let proofPath = '';
    try { if (proof) proofPath = await uploadProof(proof); } catch (err) { setSaving(false); return setError(err.message); }
    const saved = await onSave({ ...payment, proofPath });
    setSaving(false);
    // Receipt only once the payment is really stored (a failed save shows its own error toast and keeps the form open).
    if (!saved) { if (proofPath) removeProof(proofPath); return setError('Bayaran tidak disimpan. Semak mesej ralat dan cuba lagi.'); }
    downloadReceipt(saved, orphan, sponsor, { payments: [...payments, saved] })
      .then(filename => onNotify?.(`Bayaran direkod & resit ${filename} dijana.`))
      .catch(() => onNotify?.('Bayaran direkod, tetapi resit gagal dijana.'));
  };
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true"><form onSubmit={submit} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"><div><h2 className="text-lg font-bold">Rekod Bayaran Bulanan</h2><p className="mt-1 text-xs text-slate-400">Setiap rekod disimpan mengikut anak, penaja dan bulan ansuran.</p></div><div className="mt-5 space-y-4"><label className="block text-xs font-semibold text-slate-600">Anak / Penaja<select aria-label="Pilih tajaan bayaran" required disabled={!!fixedSponsorId} className="input mt-1.5" value={orphanId} onChange={e => changeOrphan(e.target.value)}>{available.map(o => <option key={o.id} value={o.id}>{o.name} — {sponsors.find(s => s.id === o.sponsorId)?.name}</option>)}</select></label><div className="grid grid-cols-2 gap-3"><label className="text-xs font-semibold text-slate-600">Bulan ansuran<input aria-label="Bulan bayaran" required type="month" className="input mt-1.5" value={month} onChange={e => setMonth(e.target.value)} /></label><label className="text-xs font-semibold text-slate-600">Jumlah (RM)<input aria-label="Jumlah bayaran" required min="1" type="number" className="input mt-1.5" value={amount} onChange={e => setAmount(e.target.value)} /></label></div><label className="block text-xs font-semibold text-slate-600">Tarikh bayaran diterima<input aria-label="Tarikh bayaran" required type="date" className="input mt-1.5" value={paidAt} onChange={e => setPaidAt(e.target.value)} /></label><label className="block text-xs font-semibold text-slate-600">No. resit / rujukan (pilihan)<input aria-label="Rujukan bayaran" className="input mt-1.5" value={reference} onChange={e => setReference(e.target.value)} placeholder="Contoh: INV-2026-001" /></label><ProofPicker file={proof} onChange={setProof} disabled={saving} />{existing && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-700">Bayaran bulan ini sudah wujud: {money(existing.amount)} pada {existing.paidAt}.</p>}{error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-600">{error}</p>}</div><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={onClose} className="btn btn-light">Batal</button><button disabled={saving} className="btn btn-primary"><Check size={16} />{saving ? 'Menyimpan...' : 'Simpan Bayaran'}</button></div></form></div>;
}
