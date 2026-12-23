import { useState } from 'react';
import PayOnline from './PayOnline.jsx';
import { ArrowLeft, ArrowUpRight, Check, FileSignature, FileDown, GraduationCap, HeartHandshake, Mail, Pencil, Phone, UserRoundX, WalletCards, MapPin, History } from 'lucide-react';
import { SponsorshipHistory } from './History.jsx';
import { PaymentForm } from './Payments.jsx';
import { getMonthPayment, getOrphanLedger, getMonthlyAmount, monthLabel, paymentSummary } from './payments';
import { TODAY, getSponsorshipStatus } from './domain';
import { downloadProfilePDF, previewProfilePDF } from './lazyPdf.js';
import { signedConsent } from './consent';
import { formerChildren, reasonLabel } from './sponsorshipEnd';
import { sponsorCode, sponsorStanding } from './sponsorRows';
import { openPdfInNewTab } from './openPdf.js';
import SponsorPayments from './SponsorPayments.jsx';
import DevelopmentReports from './DevelopmentReports.jsx';
import SponsorLedgerGrid from './SponsorLedgerGrid.jsx';
import SponsorPortalAccess from './SponsorPortalAccess.jsx';
import SponsorManage from './SponsorManage.jsx';
import SponsorNotes from './SponsorNotes.jsx';
import SponsorTimeline from './SponsorTimeline.jsx';
import RenewalAnswers from './RenewalAnswers.jsx';
import PayLinkCard from './PayLinkCard.jsx';
import ProfileTabs from './ui/ProfileTabs.jsx';
import { openFollowUps } from './sponsorNotes';

const RECORD_STATUS = { active: 'Aktif', tabung_yatim: 'Tabung Yatim', inactive: 'Tidak aktif' };
// One labelled value of the profile; empty values show a dash so missing data is visible.
const Field = ({ label, wide = false, children }) => <div className={wide ? 'col-span-2' : ''}><dt className="text-[11px] text-slate-400">{label}</dt><dd className="mt-0.5 break-words font-semibold text-slate-700">{children || <span className="font-normal text-slate-300">—</span>}</dd></div>;

const formatDate = d => d ? new Date(`${d}T00:00:00`).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Belum ditetapkan';

export function OrphanProfilePage({ orphan, sponsors, role, onBack, onEdit, onAssign, onEnd, onConsent, onAddReport, onSponsor }) {
  const sponsor = sponsors.find(s => s.id === orphan.sponsorId);
  const sponsorship = getSponsorshipStatus(orphan);
  const status = { active: 'Aktif', expiring: 'Hampir tamat', inactive: 'Tidak aktif' }[sponsorship];
  const statusClass = `status-${sponsorship}`;
  const daysLeft = orphan.endDate ? Math.ceil((new Date(`${orphan.endDate}T00:00:00`) - new Date(`${TODAY}T00:00:00`)) / 86400000) : null;
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState('');
  // Opens the profile PDF in a new tab (falls back to a download if the browser blocks the tab).
  const handleProfilePDF = async () => {
    setPdfBusy(true);
    setPdfError('');
    try {
      const r = await openPdfInNewTab({ title: `Profil ${orphan.name}`, filename: `Profil-${orphan.id}.pdf`, makeUrl: () => previewProfilePDF(orphan, sponsor), download: () => downloadProfilePDF(orphan, sponsor) });
      if (!r.opened) setPdfError('Tab baharu disekat oleh pelayar, jadi PDF dimuat turun.');
    } catch (e) {
      setPdfError(`Profil PDF gagal dijana: ${e?.message || 'ralat tidak diketahui'}`);
    }
    setPdfBusy(false);
  };
  return <div className="fade-in space-y-5"><button onClick={onBack} className="flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-teal-700"><ArrowLeft size={16} />Kembali ke {role === 'admin' ? 'senarai anak yatim' : 'anak tajaan saya'}</button>
    <section className="card p-5 sm:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 gap-4">
          {orphan.image || orphan.photo?.startsWith('data:image/')
            ? <img src={orphan.image || orphan.photo} alt={`Gambar ${orphan.name}`} className="h-20 w-20 shrink-0 rounded-2xl object-cover ring-1 ring-slate-200 sm:h-24 sm:w-24" />
            : <div className={`grid h-20 w-20 shrink-0 place-items-center rounded-2xl text-2xl font-bold ring-1 sm:h-24 sm:w-24 ${orphan.gender === 'Perempuan' ? 'bg-orange-50 text-orange-700 ring-orange-100' : 'bg-teal-50 text-teal-700 ring-teal-100'}`}>{orphan.name.split(' ').map(n => n[0]).join('').slice(0, 2)}</div>}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h1 className="text-xl font-bold leading-tight text-slate-900 sm:text-2xl">{orphan.name}</h1><span className={`status ${statusClass}`}>{status}</span>{orphan.status === 'tabung_yatim' && <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700">Tabung Yatim</span>}</div>
            {orphan.arabicName && <p dir="rtl" lang="ar" className="mt-1 text-right text-base text-slate-500 sm:text-left" style={{ unicodeBidi: 'plaintext' }}>{orphan.arabicName}</p>}
            <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
              <span className="rounded-md bg-slate-900 px-2 py-1 font-mono font-semibold text-white">{orphan.id}</span>
              {orphan.scCode && <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-slate-600">{orphan.scCode}</span>}
              {orphan.ngo && <span className="rounded-md bg-slate-100 px-2 py-1 font-semibold text-slate-600">{orphan.ngo}</span>}
              <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600">{orphan.age ? `${orphan.age} tahun` : 'Umur —'} · {orphan.gender}</span>
              {orphan.location && <span className="flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-slate-600"><MapPin size={12} />{orphan.location}</span>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 lg:justify-end">{role === 'admin' && <button onClick={() => onEdit(orphan)} className="btn btn-light text-xs"><Pencil size={15} />Kemas Kini Profil</button>}{role === 'admin' && <button onClick={() => onAssign(orphan)} className="btn btn-light text-xs"><HeartHandshake size={15} />Tetapkan Penaja</button>}{role === 'admin' && orphan.sponsorId && <button onClick={() => onEnd(orphan)} className="btn btn-light text-xs"><UserRoundX size={15} />Henti Tajaan</button>}<button onClick={handleProfilePDF} disabled={pdfBusy} className="btn btn-primary text-xs"><FileDown size={15} />{pdfBusy ? 'Menjana...' : 'Profil PDF'}</button></div>
      </div>
      {pdfError && <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-700">{pdfError}</p>}
      <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-100 bg-slate-100 text-xs lg:grid-cols-4">
        <div className="bg-white p-4"><dt className="text-[11px] text-slate-400">Penaja</dt><dd className="mt-1 font-semibold text-slate-800">{sponsor ? (role === 'admin' && onSponsor ? <button type="button" onClick={() => onSponsor(sponsor)} className="text-left underline decoration-slate-300 underline-offset-4 hover:text-teal-700 hover:decoration-teal-500">{sponsor.name}</button> : sponsor.name) : <span className="text-amber-600">Belum ditaja</span>}</dd>{sponsor?.phone && <dd className="mt-0.5 text-[11px] text-slate-400">{sponsor.phone}</dd>}</div>
        <div className="bg-white p-4"><dt className="text-[11px] text-slate-400">Tempoh tajaan</dt><dd className="mt-1 font-semibold text-slate-800">{orphan.endDate ? `${formatDate(orphan.startDate)} – ${formatDate(orphan.endDate)}` : 'Belum ditetapkan'}</dd>{daysLeft !== null && <dd className={`mt-0.5 text-[11px] ${sponsorship === 'expiring' ? 'font-semibold text-amber-600' : sponsorship === 'inactive' ? 'text-rose-600' : 'text-slate-400'}`}>{daysLeft >= 0 ? `${daysLeft} hari lagi` : `Tamat ${-daysLeft} hari lalu`}</dd>}</div>
        <div className="bg-white p-4"><dt className="text-[11px] text-slate-400">Bayaran bulanan</dt><dd className="mt-1 font-semibold text-slate-800">RM {Number(orphan.monthlyAmount || 0).toLocaleString('ms-MY')}</dd><dd className="mt-0.5 text-[11px] text-slate-400">{orphan.modeOfPayment || '—'}{orphan.typeOfPayment ? ` · ${orphan.typeOfPayment}` : ''}</dd></div>
        <div className="bg-white p-4"><dt className="text-[11px] text-slate-400">Bayaran terakhir</dt><dd className="mt-1 font-semibold text-slate-800">{orphan.lastPaymentDate ? monthLabel(orphan.lastPaymentDate.slice(0, 7)) : '—'}</dd><dd className="mt-0.5 text-[11px] text-slate-400">{orphan.toSend ? `Hantar: ${orphan.toSend}` : ''}</dd></div>
      </dl>
    </section>
    <div className="grid gap-5 lg:grid-cols-3"><div className="space-y-5"><section className="card p-5"><h2 className="eyebrow text-slate-500">Maklumat Asas</h2><dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3.5 text-xs">
        <Field label="No. kod">{orphan.id}</Field><Field label="Kod SC">{orphan.scCode}</Field>
        <Field label="Nama penuh" wide>{orphan.name}</Field>
        <Field label="Nama Arab" wide>{orphan.arabicName && <span dir="rtl" lang="ar" className="text-sm">{orphan.arabicName}</span>}</Field>
        <Field label="Jantina">{orphan.gender}</Field><Field label="Tahun lahir">{orphan.yearOfBirth}</Field>
        <Field label="Umur">{orphan.age ? `${orphan.age} tahun` : ''}</Field><Field label="Status">{RECORD_STATUS[orphan.status] || orphan.status}</Field>
      </dl></section>
      <section className="card p-5"><h2 className="eyebrow text-slate-500">Keluarga & Lokasi</h2><dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3.5 text-xs">
        <Field label="Nama bapa">{orphan.fatherName}</Field><Field label="Nama ibu">{orphan.motherName}</Field>
        <Field label="Lokasi (Syria)" wide>{orphan.location}</Field>
        <Field label="NGO" wide>{orphan.ngo && <>{orphan.ngo}{orphan.ngoCode && orphan.ngoCode !== orphan.ngo && <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">{orphan.ngoCode}</span>}</>}</Field>
        {orphan.school && <Field label="Sekolah" wide>{orphan.school}</Field>}
      </dl>

      {orphan.notes && <div className="mt-4 rounded-xl bg-slate-50 p-4 text-xs"><p className="font-semibold text-slate-600">Catatan</p><p className="mt-2 leading-relaxed text-slate-500">{orphan.notes}</p></div>}</section>
      <section className="card p-5"><div className="flex items-center gap-2"><WalletCards size={18} className="text-teal-600" /><h2 className="text-sm font-bold">Tempoh & Dokumen</h2></div><div className="mt-4 rounded-xl bg-teal-50 p-4 text-xs"><p className="font-semibold text-teal-700">Pakej {orphan.durationMonths} bulan · Bayaran bulanan</p><p className="mt-2 text-teal-700">{formatDate(orphan.startDate)} — {formatDate(orphan.endDate)}</p></div>{!orphan.sponsorId ? <p className="mt-4 text-xs text-slate-400">Surat persetujuan tersedia selepas penaja dipadankan.</p> : role === 'admin' ? <button onClick={() => onConsent(orphan)} className="btn btn-primary mt-4 w-full text-xs"><FileSignature size={16} />Urus Surat Persetujuan</button> : signedConsent(orphan) ? <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">Persetujuan ditandatangani pada {formatDate(signedConsent(orphan).signedAt.slice(0, 10))}.</p> : null}</section></div>
      <div className="space-y-5 lg:col-span-2"><DevelopmentReports orphan={orphan} canEdit={role === 'admin'} onAddReport={(content, files) => onAddReport(orphan, content, files)} /><section className="card p-5 sm:p-6"><SponsorshipHistory orphan={orphan} sponsors={sponsors} compact onSponsor={role === 'admin' ? onSponsor : undefined} /></section></div></div>
  </div>;
}

export function SponsorProfilePage({ sponsor, orphans, onBack, onEdit, onOrphan, self = false, payments = [], ledgerCells = [], onAddPayment, onAttachProof, actor, onNotify, canDelete = false, onSetActive, onDelete, notes = [], me = null, staff = [], canWrite = false, onAddNote, onToggleNote, actors, renewals = [], onRenew, onRenewalHandled, onPayLink, onWhatsapp, whatsappEnabled = false, onEmail, emailEnabled = false }) {
  const [month, setMonth] = useState(TODAY.slice(0, 7));
  const [tab, setTab] = useState('ringkasan');
  const [paymentChild, setPaymentChild] = useState(null);
  const [ledgerChild, setLedgerChild] = useState(null);
  const children = orphans.filter(o => o.sponsorId === sponsor.id);
  const former = formerChildren(orphans, sponsor.id);
  const standing = sponsorStanding(sponsor, children);
  const show = id => self || tab === id;
  const openFollow = openFollowUps(notes).length;
  const tabs = [
    { id: 'ringkasan', label: 'Ringkasan' },
    { id: 'bayaran', label: 'Bayaran', badge: payments.filter(p => p.sponsorId === sponsor.id && !p.prepaid).length },
    { id: 'catatan', label: 'Catatan dan Garis Masa', badge: openFollow, alert: openFollow > 0 },
    { id: 'tajaan', label: 'Tajaan', badge: children.length },
    { id: 'akses', label: 'Akses dan Urus' },
  ];
  const summary = paymentSummary(children, [sponsor], payments, month);
  const history = orphans.flatMap(o => (o.history?.length ? o.history : o.sponsorId ? [{ id: `initial-${o.id}`, sponsorId: o.sponsorId, startDate: o.startDate, endDate: o.endDate, durationMonths: o.durationMonths, date: o.startDate, action: 'assigned' }] : []).map(h => ({ ...h, orphan: orphans.find(o => o.id === h.orphanId) || o }))).filter(h => h.sponsorId === sponsor.id && h.action !== 'removed').map(h => { const stop = (h.orphan.history || []).find(x => x.action === 'removed' && x.sponsorId === sponsor.id && x.date >= h.date); return stop ? { ...h, stoppedOn: stop.effectiveDate || stop.date } : h; }).sort((a, b) => b.date.localeCompare(a.date));
  return <div className="fade-in space-y-5"><button onClick={onBack} className="flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-teal-700"><ArrowLeft size={16} />Kembali ke {self ? 'papan pemuka' : 'senarai penaja'}</button><div className="card p-5 sm:p-7"><div className="flex flex-wrap items-start gap-4"><div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-700"><HeartHandshake size={30} /></div><div className="min-w-0 flex-1"><h1 className="text-2xl font-bold">{sponsor.name}</h1><p className="mt-1 text-xs text-slate-400">{sponsor.type} · ID {sponsorCode(sponsor.id)}</p><div className="mt-2 flex flex-wrap items-center gap-2" aria-label="Status penaja"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${standing.tone}`}>{standing.label}</span>{standing.payment && <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${standing.payment.tone}`}>{standing.payment.label}</span>}{standing.nextEnd && standing.key !== 'disabled' && <span className="text-[11px] text-slate-400">Tamat terdekat {new Date(`${standing.nextEnd}T00:00:00`).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}</div><div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500"><span className="flex items-center gap-1.5"><Mail size={14} />{sponsor.email}</span><span className="flex items-center gap-1.5"><Phone size={14} />{sponsor.phone}</span></div></div><button onClick={() => onEdit(sponsor)} className="btn btn-primary text-xs"><Pencil size={15} />{self ? 'Kemas Kini Profil Saya' : 'Kemas Kini Penaja'}</button></div><div className="mt-6 grid grid-cols-2 gap-4"><div className="rounded-xl bg-teal-50 p-4"><p className="text-xs text-teal-700">Anak sedang ditaja</p><p className="mt-2 text-2xl font-bold text-teal-800">{children.length} orang</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-400">Komitmen bulanan</p><p className="mt-2 text-2xl font-bold">RM {sponsor.monthly.toLocaleString()}</p></div></div></div>
{!self && <ProfileTabs tabs={tabs} value={tab} onChange={setTab} />}
{self && <section className="card p-5 sm:p-6"><div className="flex items-center gap-2"><GraduationCap size={19} className="text-teal-600" /><div><h2 className="text-base font-bold">Perkembangan Anak Tajaan</h2><p className="mt-1 text-xs text-slate-400">Ikuti laporan terkini anak di bawah tajaan anda.</p></div></div><div className="mt-4 grid gap-4 md:grid-cols-2">{children.map(o => <button key={o.id} onClick={() => onOrphan(o)} className="rounded-xl border border-slate-100 p-4 text-left transition hover:border-teal-200 hover:bg-teal-50/30"><div className="flex items-center gap-2"><p className="text-sm font-semibold">{o.name}</p><ArrowUpRight size={14} className="ml-auto text-teal-600" /></div><p className="mt-1 text-[11px] text-slate-400">{o.location}</p><p className="mt-3 text-sm leading-relaxed text-slate-600">{o.update}</p><p className="mt-3 text-[10px] text-teal-600">Lihat profil & perkembangan penuh →</p></button>)}</div></section>}
{show('ringkasan') && !self && onPayLink && <PayLinkCard sponsor={sponsor} canWrite={canWrite} onCreate={onPayLink} onWhatsapp={onWhatsapp} whatsappEnabled={whatsappEnabled} onEmail={onEmail} emailEnabled={emailEnabled} />}{show('ringkasan') && !self && onRenew && <RenewalAnswers sponsor={sponsor} renewals={renewals} orphans={orphans} canWrite={canWrite} onRenew={onRenew} onHandled={onRenewalHandled} />}
{show('ringkasan') && <section className="card overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-base font-bold">Pemantauan Bayaran Bulanan</h2><p className="mt-1 text-xs text-slate-400">Status setiap anak untuk {monthLabel(month)}.</p></div><label className="text-xs font-semibold text-slate-500">Pilih bulan<input aria-label="Bulan bayaran penaja" type="month" value={month} onChange={e => setMonth(e.target.value)} className="input mt-1 !w-auto !py-2" /></label></div><div className="grid grid-cols-3 divide-x divide-slate-100 bg-slate-50/50 text-center"><div className="p-4"><p className="text-xs text-slate-400">Dijangka</p><p className="mt-1 text-lg font-bold">RM {summary.expected.toLocaleString()}</p></div><div className="p-4"><p className="text-xs text-emerald-600">Diterima</p><p className="mt-1 text-lg font-bold text-emerald-700">RM {summary.collected.toLocaleString()}</p></div><div className="p-4"><p className="text-xs text-amber-600">Belum dibayar</p><p className="mt-1 text-lg font-bold text-amber-700">RM {summary.outstanding.toLocaleString()}</p></div></div><div className="divide-y divide-slate-100">{children.map(o => { const payment = getMonthPayment(payments, o.id, month); const row = getOrphanLedger(o, sponsor, payments, TODAY.slice(0, 7)).find(x => x.month === month); const status = row?.status || 'upcoming'; return <div key={o.id} className="flex flex-wrap items-center gap-3 p-4"><button onClick={() => onOrphan(o)} className="min-w-0 flex-1 text-left"><p className="text-sm font-semibold hover:text-teal-700">{o.name}</p><p className="mt-1 text-[11px] text-slate-400">RM {getMonthlyAmount(o, sponsor)}/bulan · Bil {row?.dueDate || 'Tiada bil'}</p></button><div><p className={`text-xs font-semibold ${payment ? 'text-emerald-700' : status === 'overdue' ? 'text-red-600' : 'text-amber-700'}`}>{payment ? 'Sudah Bayar' : status === 'upcoming' ? 'Akan Datang' : status === 'overdue' ? 'Tertunggak' : 'Belum Bayar'}</p><p className="mt-1 text-[10px] text-slate-400">{payment ? `${payment.paidAt} · ${payment.reference || 'Tiada rujukan'}` : 'Tiada rekod bayaran bulan ini'}</p></div><button onClick={() => setLedgerChild(ledgerChild?.id === o.id ? null : o)} className="btn btn-light !px-3 !py-2 text-xs">Semua Bulan</button>{!self && !payment && <button onClick={() => setPaymentChild(o)} className="btn btn-primary !px-3 !py-2 text-xs">Rekod Bayaran</button>}</div>; })}</div></section>}
{show('ringkasan') && ledgerChild && <section className="card p-5"><div className="flex items-center justify-between"><div><h2 className="text-sm font-bold">Rekod Setiap Bulan: {ledgerChild.name}</h2><p className="mt-1 text-xs text-slate-400">Sejarah ansuran sepanjang pakej {ledgerChild.durationMonths} bulan.</p></div><button onClick={() => setLedgerChild(null)} className="text-xs text-slate-400">Tutup</button></div><div className="mt-3 divide-y divide-slate-100">{getOrphanLedger(ledgerChild, sponsor, payments, TODAY.slice(0, 7)).map(row => <div key={row.month} className="grid grid-cols-2 items-center gap-3 py-3 text-xs sm:grid-cols-4"><span className="font-semibold">{monthLabel(row.month)}</span><span className="text-slate-500">RM {row.amount}</span><span className={row.payment ? 'font-semibold text-emerald-700' : row.status === 'overdue' ? 'font-semibold text-red-600' : 'text-amber-700'}>{row.payment ? 'Sudah Bayar' : row.status === 'upcoming' ? 'Akan Datang' : row.status === 'overdue' ? 'Tertunggak' : 'Belum Bayar'}</span><span className="col-span-2 text-slate-400 sm:col-span-1 sm:text-right">{row.payment ? `${row.payment.paidAt} · ${row.payment.reference || 'Tiada rujukan'}` : row.dueDate}</span></div>)}</div></section>}
    {!self && tab === 'catatan' && onAddNote && <SponsorNotes sponsor={sponsor} notes={notes} me={me} staff={staff} canWrite={canWrite} onAdd={onAddNote} onToggle={onToggleNote} />}
    {!self && tab === 'catatan' && onAddNote && <SponsorTimeline sponsor={sponsor} orphans={orphans} payments={payments} notes={notes} renewals={renewals} actors={actors} />}
    {!self && tab === 'akses' && <SponsorPortalAccess sponsor={sponsor} onNotify={onNotify} />}
    {!self && tab === 'akses' && onSetActive && <SponsorManage sponsor={sponsor} canDelete={canDelete} onSetActive={onSetActive} onDelete={onDelete} />}
    {show('ringkasan') && <SponsorLedgerGrid sponsor={sponsor} orphans={orphans} cells={ledgerCells} />}
    {show('bayaran') && <SponsorPayments sponsor={sponsor} orphans={orphans} payments={payments} onNotify={onNotify} onAttachProof={self ? undefined : onAttachProof} />}
    {show('tajaan') && <div className="grid gap-5 lg:grid-cols-2"><section className="card overflow-hidden"><div className="border-b border-slate-100 p-5"><h2 className="text-sm font-bold">Anak Tajaan Semasa</h2></div><div className="divide-y divide-slate-100">{children.map(o => <button key={o.id} onClick={() => onOrphan(o)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-slate-50"><div className="grid h-9 w-9 place-items-center rounded-full bg-teal-100 text-xs font-bold text-teal-700">{o.photo || o.name[0]}</div><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{o.name}</p><p className="mt-1 text-[11px] text-slate-400">{o.id} · Tamat {formatDate(o.endDate)}</p></div><ArrowUpRight size={16} className="text-slate-400" /></button>)}{!children.length && <p className="p-6 text-center text-xs text-slate-400">Tiada anak sedang ditaja.</p>}</div></section><section className="card p-5"><div className="flex items-center gap-2"><History size={18} className="text-teal-600" /><h2 className="text-sm font-bold">Sejarah Penajaan</h2><span className="ml-auto text-xs text-slate-400">{history.length} rekod</span></div><div className="mt-4 space-y-3">{history.map(h => <button key={h.id} onClick={() => onOrphan(h.orphan)} className="w-full rounded-xl border border-slate-100 p-4 text-left hover:border-teal-200 hover:bg-teal-50/40"><p className="text-sm font-semibold">{h.orphan.name}</p><p className="mt-1 text-[11px] text-slate-400">{h.orphan.id} · {h.durationMonths} bulan</p><p className="mt-2 text-xs text-slate-500">{formatDate(h.startDate)} — {h.stoppedOn ? `${formatDate(h.stoppedOn)} (dihentikan)` : formatDate(h.endDate)}</p></button>)}{!history.length && <p className="rounded-xl bg-slate-50 p-5 text-center text-xs text-slate-400">Belum ada sejarah penajaan.</p>}</div></section></div>}
    {show('tajaan') && !self && former.length > 0 && <section className="card overflow-hidden"><div className="border-b border-slate-100 p-5"><h2 className="text-sm font-bold">Bekas Anak Tajaan</h2><p className="mt-1 text-xs text-slate-400">Anak yang pernah ditaja dan tajaannya telah dihentikan.</p></div><ul className="divide-y divide-slate-100">{former.map(({ orphan: o, entry }) => <li key={entry.id}><button onClick={() => onOrphan(o)} className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left hover:bg-slate-50"><span><span className="block text-sm font-semibold text-slate-800">{o.name}</span><span className="block text-[11px] text-slate-400">{o.scCode || o.id}{entry.reason ? ` · ${reasonLabel(entry.reason)}` : ''}</span>{entry.notes && <span className="mt-1 block text-[11px] text-slate-400">{entry.notes}</span>}</span><span className="text-right text-[11px] text-slate-500">Berhenti {formatDate(entry.effectiveDate || entry.date)}</span></button></li>)}</ul></section>}
    {paymentChild && <PaymentForm orphans={children} sponsors={[sponsor]} payments={payments} initialOrphan={paymentChild} fixedSponsorId={sponsor.id} initialMonth={month} actor={actor} onClose={() => setPaymentChild(null)} onSave={async payment => { const saved = await onAddPayment(payment); if (saved) setPaymentChild(null); return saved; }} />}
  </div>;
}

/** Sponsor-only page: the sponsor's own payment ledger and transaction history (read-only). */
export function SponsorPaymentsPage({ sponsor, orphans, payments = [], ledgerCells = [], onNotify }) {
  if (!sponsor) return null;
  return <div className="fade-in space-y-5">
    <div><p className="eyebrow mb-2 text-teal-600">Kewangan</p><h1 className="text-2xl font-bold sm:text-[28px]">Sejarah Transaksi</h1><p className="mt-1.5 text-sm text-slate-500">Rekod bayaran tajaan anda, resit dan bukti bayaran.</p></div>
    <PayOnline />
    <SponsorLedgerGrid sponsor={sponsor} orphans={orphans} cells={ledgerCells} />
    <SponsorPayments sponsor={sponsor} orphans={orphans} payments={payments} onNotify={onNotify} />
  </div>;
}
