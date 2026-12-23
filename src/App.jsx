import { useEffect, useMemo, useRef, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { motion, useReducedMotion } from 'motion/react';
import AnimatedCounter from './ui/AnimatedCounter.jsx';
import Pagination from './ui/Pagination.jsx';
import SegmentedControl from './ui/SegmentedControl.jsx';
import EmptyState from './ui/EmptyState.jsx';
import ToastStack from './ui/ToastStack.jsx';
import { WorkspaceSkeleton } from './ui/Skeleton.jsx';
import { motionTokens } from './ui/motionTokens';
import Sidebar from './Sidebar.jsx';
import DateRangeFilter from './ui/DateRangeFilter.jsx';
import { ALL_DATES, inDateRange, isRangeActive } from './dateRange';
import { useSidebarCollapsed, SIDEBAR_WIDTH } from './sidebarState';
import { paginate } from './masterlistStats';
import { canOpen, pathFor, routeFrom, signTokenFrom, isPasswordSetupPath, isPortalEntry, renewalTokenFrom, payTokenFrom, payResultFrom, mandateResultFrom } from './router';
import { HeartHandshake, Users, Bell, Search, Plus, ChevronDown, ChevronUp, Menu, X, LogOut, CalendarDays, ArrowUpRight, Pencil, Check, Clock3, HandHeart, Camera, Trash2, BarChart3, MapPin, Upload } from 'lucide-react';
import { getSponsorshipStatus, sortOrphans, TODAY } from './domain';
import { addMonths, getReminders } from './reminders';
import Reminders from './Reminders.jsx';
import { loadWorkspace, mapOrphan, mapHistory, mapReport, ledgerLabel } from './db';
import { saveNgoRecord, deleteNgoRecord, saveOrphanRecord, upsertOrphanRecords, saveSponsorRecord, insertPaymentRecord, insertHistoryRecord, insertReportRecord, insertNoteRecord, setFollowUpDone, logRemindersBulk, deleteSponsorRecord, setSponsorActiveRecord, updateStaffRecord, logReminder, uploadProof, removeProof, attachProofToPayments, createConsentLink, revokeConsentLink, fetchConsentRequest } from './dbWrite';
import { supabaseConfigured } from './supabase';
import { readPhoto } from './photo';
import { StaffCenter, StaffForm } from './Staff.jsx';
import { OrphanProfilePage, SponsorProfilePage, SponsorPaymentsPage } from './ProfilePages.jsx';
import { canManageStaff } from './staff';
import ConsentCenter from './ConsentCenter.jsx';
import EndSponsorshipForm from './EndSponsorship.jsx';
import { downloadProfilePDF, previewProfilePDF } from './lazyPdf.js';
import { openPdfInNewTab } from './openPdf.js';
import ConsentSignPage from './ConsentSignPage.jsx';
import SetPasswordPage from './SetPasswordPage.jsx';
import RenewalPage from './RenewalPage.jsx';
import PayPage, { PayResultPage, MandateResultPage } from './PayPage.jsx';
import PayOnline from './PayOnline.jsx';
import { createPayLink, onlinePaymentsEnabled } from './payApi';
import { payLink } from './pay';
import PageSizeSelect from './ui/PageSizeSelect.jsx';
import TodayActions from './TodayActions.jsx';
import GlobalSearch from './GlobalSearch.jsx';
import FilterDisclosure from './ui/FilterDisclosure.jsx';
import { usePersistentState } from './usePersistentState';
import { canonicalMode, matchesPaidFilter, matchesPaymentFilter, modeLabel, monthPaid, paymentFilterOptions, typeLabel } from './orphanFilters';
import ActivityLog from './ActivityLog.jsx';
import Payments from './Payments.jsx';
import ExportMenu from './ExportMenu.jsx';
import SponsorList from './SponsorList.jsx';
import MasterlistDashboard from './MasterlistDashboard.jsx';
import NgoList from './NgoList.jsx';
import { exportToCSV, exportToExcel, exportFilename, exportErrorText, ORPHAN_COLUMNS, SPONSOR_COLUMNS } from './export.js';
import { buildAnnualReport, REPORT_MONTHS, REPORT_MONTH_SHORT } from './annualReport.js';
import { createPayment, getMonthPayment } from './payments';
import { getSession, logout, onAuthChange, otpStatus } from './auth';
import OtpPage from './OtpPage.jsx';
import MessageTemplates from './MessageTemplates.jsx';
import { inviteStaff, resendStaffInvite, removeStaff, loadStaffStatus } from './staffApi';
import { sendRemindersViaApi, whatsappApiEnabled } from './reminderApi';
import { sendWhatsapp } from './whatsappApi';
import { emailApiEnabled, reminderEmailData, sendEmails } from './emailApi';
import { mapNote } from './sponsorNotes';
import { createRenewalRequest, markRenewalHandled } from './renewalApi';
import { mapRenewal, renewalLink, renewalSnapshot } from './renewal';
import LoginPage from './LoginPage';
const statusLabel = { active: 'Aktif', expiring: 'Hampir tamat', inactive: 'Tidak aktif' };
const formatDate = date => date ? new Date(`${date}T00:00:00`).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Belum ditetapkan';
const daysLeft = date => Math.ceil((new Date(`${date}T00:00:00`) - new Date(`${TODAY}T00:00:00`)) / 86400000);

function Status({ status }) { return <span className={`status status-${status}`}>{statusLabel[status]}</span>; }

function Avatar({ orphan, size = 'h-10 w-10', text = 'text-xs' }) {
  return orphan.image
    ? <img src={orphan.image} alt={`Gambar ${orphan.name}`} className={`${size} shrink-0 rounded-full border border-slate-100 object-cover`} />
    : <div className={`grid ${size} ${text} shrink-0 place-items-center rounded-full font-bold text-slate-600`} style={{ background: orphan.color }}>{orphan.photo}</div>;
}

function Modal({ title, subtitle, children, onClose }) {
  const reduce = useReducedMotion();
  return <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: motionTokens.duration.fast }} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><motion.div role="dialog" aria-modal="true" aria-label={title} initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={reduce ? { duration: 0.12 } : motionTokens.spring.smooth} className="modal-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl"><div className="flex items-start justify-between border-b border-slate-100 p-6"><div><h2 className="text-xl font-bold">{title}</h2><p className="mt-1 text-sm text-slate-500">{subtitle}</p></div><button onClick={onClose} aria-label="Tutup" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X size={20} /></button></div><div className="p-6">{children}</div></motion.div></motion.div>;
}

function OrphanForm({ orphan, sponsors, ngos = [], onSave, onClose, focusSponsor = false }) {
  const [form, setForm] = useState(orphan || {
    // Asas
    id: '', name: '', arabicName: '', photoId: '',
    status: 'active', ngo: '', scCode: '',
    gender: 'Lelaki', yearOfBirth: '', age: '',
    fatherName: '', motherName: '', location: '',
    // Penaja
    sponsorName: '', sponsorTel: '', sponsorEmail: '', sponsorAddress: '',
    typeOfPayment: 'MANUAL', modeOfPayment: 'MONTHLY', toSend: 'PROFIL',
    notes: '', endOfContract: '', contractYear: '',
    // Legacy fields for compatibility
    school: '', guardian: '', sponsorId: '',
    startDate: TODAY, endDate: '',
    update: 'Profil baharu didaftarkan.', image: '',
  });
  const [photoError, setPhotoError] = useState('');
  const set = (key, value) => setForm({ ...form, [key]: value });
  const uploadPhoto = async file => {
    if (!file) return;
    try { set('image', await readPhoto(file)); setPhotoError(''); }
    catch (error) { setPhotoError(error.message); }
  };
  // Auto-calculate age from year of birth
  const calcAge = yob => {
    if (!yob) return '';
    const age = new Date().getFullYear() - Number(yob);
    return age >= 0 && age <= 25 ? String(age) : '';
  };
  // Auto-set endDate from endOfContract + contractYear
  const autoEndDate = (month, year) => {
    const months = { JANUARI: '01', FEBRUARI: '02', MAC: '03', APRIL: '04', MEI: '05', JUN: '06', JULAI: '07', OGOS: '08', SEPTEMBER: '09', OKTOBER: '10', NOVEMBER: '11', DISEMBER: '12' };
    const m = months[month?.toUpperCase()];
    return m && year ? `${year}-${m}-28` : '';
  };
  return <form onSubmit={e => { e.preventDefault(); onSave({
    ...form,
    age: Number(form.age) || calcAge(form.yearOfBirth),
    yearOfBirth: Number(form.yearOfBirth) || '',
    sponsorId: form.sponsorId || null,
    photo: form.name.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase(),
    color: form.color || (form.gender === 'Perempuan' ? '#fce7f3' : '#dbeafe'),
    school: form.school || '',
    guardian: form.guardian || form.motherName || form.fatherName,
    endDate: form.endDate || autoEndDate(form.endOfContract, form.contractYear),
  }); }} className="space-y-4">
    {/* GAMBAR PROFIL */}
    <div className="flex items-center gap-4 rounded-xl border border-slate-100 bg-slate-50 p-4">
      <Avatar orphan={{ ...form, photo: form.photo || 'AY', color: '#dbeafe' }} size="h-20 w-20" text="text-lg" />
      <div className="min-w-0"><p className="text-sm font-semibold text-slate-700">Gambar profil</p><p className="mt-1 text-[11px] leading-relaxed text-slate-400">JPG, PNG atau WEBP. Maksimum 2MB.</p><div className="mt-2 flex flex-wrap gap-2"><label className="btn btn-light cursor-pointer !px-3 !py-2 text-xs"><Camera size={15} />{form.image ? 'Tukar Gambar' : 'Muat Naik Gambar'}<input aria-label="Muat naik gambar anak" className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => uploadPhoto(e.target.files[0])} /></label>{form.image && <button type="button" onClick={() => set('image', '')} className="btn !px-3 !py-2 text-xs text-rose-600 hover:bg-rose-50"><Trash2 size={15} />Padam</button>}</div></div>
    </div>
    {photoError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs font-medium text-rose-600">{photoError}</p>}

    {/* MAKLUMAT ASAS */}
    <div className="rounded-xl border border-slate-100 p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Maklumat Asas</p>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-xs font-semibold text-slate-600">CODE NO<input required className="input mt-1.5" value={form.id} onChange={e => set('id', e.target.value)} placeholder="U001" /></label>
        <label className="text-xs font-semibold text-slate-600">SC CODE<input className="input mt-1.5" value={form.scCode} onChange={e => set('scCode', e.target.value)} placeholder="D230071" /></label>
      </div>
      <label className="mt-3 block text-xs font-semibold text-slate-600">Nama Penuh<input required className="input mt-1.5" value={form.name} onChange={e => set('name', e.target.value)} placeholder="Nama anak yatim" /></label>
      <label className="mt-3 block text-xs font-semibold text-slate-600">Nama Arab<input className="input mt-1.5" value={form.arabicName} onChange={e => set('arabicName', e.target.value)} placeholder="اسم اليتيم بالعربية" /></label>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="text-xs font-semibold text-slate-600">Jantina<select className="input mt-1.5" value={form.gender} onChange={e => set('gender', e.target.value)}><option>Lelaki</option><option>Perempuan</option></select></label>
        <label className="text-xs font-semibold text-slate-600">Tahun Lahir<input type="number" min="2000" max="2026" className="input mt-1.5" value={form.yearOfBirth} onChange={e => { set('yearOfBirth', e.target.value); set('age', calcAge(e.target.value)); }} placeholder="2015" /></label>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="text-xs font-semibold text-slate-600">Umur<input type="number" min="1" max="25" className="input mt-1.5" value={form.age} onChange={e => set('age', e.target.value)} /></label>
        <label className="text-xs font-semibold text-slate-600">Status<select className="input mt-1.5" value={form.status} onChange={e => set('status', e.target.value)}><option value="active">Aktif</option><option value="tabung_yatim">Tabung Yatim</option><option value="inactive">Tidak aktif</option></select></label>
      </div>
    </div>

    {/* MAKLUMAT KELUARGA & LOKASI */}
    <div className="rounded-xl border border-slate-100 p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Keluarga & Lokasi</p>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-xs font-semibold text-slate-600">Nama Bapa<input className="input mt-1.5" value={form.fatherName} onChange={e => set('fatherName', e.target.value)} /></label>
        <label className="text-xs font-semibold text-slate-600">Nama Ibu<input className="input mt-1.5" value={form.motherName} onChange={e => set('motherName', e.target.value)} /></label>
      </div>
      <label className="mt-3 block text-xs font-semibold text-slate-600">Lokasi (Syria)<input className="input mt-1.5" value={form.location} onChange={e => set('location', e.target.value)} placeholder="JARABLUS, AL-BAB, IDLIB..." /></label>
      <label className="mt-3 block text-xs font-semibold text-slate-600">NGO<select aria-label="Pilih NGO" className="input mt-1.5" value={form.ngoId || ''} onChange={e => { const ngo = ngos.find(n => n.id === e.target.value); setForm({ ...form, ngoId: ngo?.id || null, ngo: ngo?.name || '', ngoCode: ngo?.code || '' }); }}><option value="">Pilih NGO</option>{ngos.filter(n => n.active || n.id === form.ngoId).map(n => <option key={n.id} value={n.id}>{n.name} ({n.code})</option>)}</select></label>
    </div>

    {/* MAKLUMAT PENAJA */}
    <div className="rounded-xl border border-slate-100 p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Maklumat Penaja</p>
      <label className="block text-xs font-semibold text-slate-600">Nama Penaja / Syarikat<input className="input mt-1.5" value={form.sponsorName} onChange={e => set('sponsorName', e.target.value)} placeholder="Nama penaja" /></label>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="text-xs font-semibold text-slate-600">No. Telefon<input className="input mt-1.5" value={form.sponsorTel} onChange={e => set('sponsorTel', e.target.value)} placeholder="6012-345 6789" /></label>
        <label className="text-xs font-semibold text-slate-600">Emel<input type="email" className="input mt-1.5" value={form.sponsorEmail} onChange={e => set('sponsorEmail', e.target.value)} placeholder="email@contoh.my" /></label>
      </div>
      <label className="mt-3 block text-xs font-semibold text-slate-600">Alamat<textarea className="input mt-1.5" rows="2" value={form.sponsorAddress} onChange={e => set('sponsorAddress', e.target.value)} /></label>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="text-xs font-semibold text-slate-600">Jenis Bayaran<select className="input mt-1.5" value={form.typeOfPayment} onChange={e => set('typeOfPayment', e.target.value)}><option value="MANUAL">Manual</option><option value="ONPAY">ONPAY</option><option value="AUTOINFAQ">AutoInfaq</option><option value="SI">Arahan Tetap (SI)</option><option value="EMAIL">Emel</option></select></label>
        <label className="text-xs font-semibold text-slate-600">Mod Bayaran<select className="input mt-1.5" value={form.modeOfPayment} onChange={e => set('modeOfPayment', e.target.value)}><option value="MONTHLY">Bulanan</option><option value="6 MONTHS">6 bulan</option><option value="1 YEAR">1 tahun</option></select></label>
      </div>
      <label className="mt-3 block text-xs font-semibold text-slate-600">Hantar Dokumen<select className="input mt-1.5" value={form.toSend} onChange={e => set('toSend', e.target.value)}><option>PROFIL</option><option>PROFIL+RESIT</option><option>RESIT</option><option>NONE</option></select></label>
    </div>

    {/* TEMPOH TAJAAN */}
    <div className="rounded-xl border border-slate-100 p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Tempoh Tajaan</p>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-xs font-semibold text-slate-600">Bulan Tamat<select className="input mt-1.5" value={form.endOfContract} onChange={e => set('endOfContract', e.target.value)}><option value="">Pilih bulan</option>{['JANUARI','FEBRUARI','MAC','APRIL','MEI','JUN','JULAI','OGOS','SEPTEMBER','OKTOBER','NOVEMBER','DISEMBER'].map(m => <option key={m}>{m}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-600">Tahun Tamat<input type="number" min="2025" max="2030" className="input mt-1.5" value={form.contractYear} onChange={e => set('contractYear', e.target.value)} placeholder="2026" /></label>
      </div>
      <label className="mt-3 block text-xs font-semibold text-slate-600">Tarikh Mula<input type="date" className="input mt-1.5" value={form.startDate} onChange={e => set('startDate', e.target.value)} /></label>
    </div>

    {/* CATATAN */}
    <label className="block text-xs font-semibold text-slate-600">Catatan<textarea className="input mt-1.5" rows="2" value={form.notes} onChange={e => set('notes', e.target.value)} /></label>

    <div className="flex justify-end gap-2 pt-2"><button type="button" className="btn btn-light" onClick={onClose}>Batal</button><button className="btn btn-primary"><Check size={16} />Simpan Profil</button></div>
  </form>;
}

function SponsorAssignForm({ orphan, sponsors, onSave, onClose }) {
  const [form, setForm] = useState({ ...orphan, sponsorId: orphan.sponsorId || '', startDate: orphan.startDate || TODAY, durationMonths: orphan.durationMonths || 6 });
  return <form onSubmit={e => { e.preventDefault(); onSave({ ...orphan, sponsorId: form.sponsorId || null, startDate: form.startDate, durationMonths: Number(form.durationMonths), endDate: form.sponsorId ? addMonths(form.startDate, Number(form.durationMonths)) : '' }); }} className="space-y-5">
    <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4"><Avatar orphan={orphan} /><div><p className="text-sm font-semibold">{orphan.name}</p><p className="mt-1 text-xs text-slate-400">{orphan.id}{orphan.location ? ` · ${orphan.location}` : ''}</p></div></div>
    <label className="block text-xs font-semibold text-slate-600">Pilih penaja<select autoFocus aria-label="Pilih penaja" className="input mt-1.5" value={form.sponsorId} onChange={e => setForm({ ...form, sponsorId: e.target.value })}>{!orphan.sponsorId && <option value="">Belum ditaja</option>}{sponsors.filter(s => s.active !== false || s.id === orphan.sponsorId).map(s => <option key={s.id} value={s.id}>{s.name} — {s.type} (RM {s.monthly}/bulan)</option>)}</select></label>
    <p className="rounded-lg bg-teal-50 p-3 text-xs leading-relaxed text-teal-700">Satu penaja boleh menaja lebih daripada seorang anak. Untuk menghentikan tajaan, gunakan butang “Henti Tajaan” pada profil anak supaya tarikh dan sebab direkod.</p>
    <div><p className="text-xs font-semibold text-slate-600">Tempoh komitmen tajaan</p><div className="mt-2 grid grid-cols-2 gap-3">{[6, 12].map(months => <button type="button" key={months} onClick={() => setForm({ ...form, durationMonths: months })} className={`rounded-xl border p-4 text-left transition ${Number(form.durationMonths) === months ? 'border-teal-500 bg-teal-50 ring-2 ring-teal-100' : 'border-slate-200 bg-white hover:bg-slate-50'}`}><span className={`text-xl font-bold ${Number(form.durationMonths) === months ? 'text-teal-700' : 'text-slate-700'}`}>{months} bulan</span><span className="mt-1 block text-[11px] text-slate-400">Bayaran setiap bulan</span></button>)}</div><p className="mt-2 text-[11px] text-slate-400">Tamat pada {formatDate(addMonths(form.startDate, Number(form.durationMonths)))}. Tiada bayaran lump sum diperlukan.</p></div>
    <label className="block text-xs font-semibold text-slate-600">Tarikh mula<input required type="date" className="input mt-1.5" value={form.startDate} onChange={e => setForm({ ...form, startDate: e.target.value })} /></label>
    <div className="flex justify-end gap-2"><button type="button" className="btn btn-light" onClick={onClose}>Batal</button><button className="btn btn-primary"><HeartHandshake size={16} />Simpan Penaja</button></div>
  </form>;
}

function SponsorForm({ onSave, onClose, sponsor = null, self = false }) {
  const [form, setForm] = useState(sponsor || { name: '', email: '', phone: '', address: '', type: 'Individu', monthly: 300 });
  return <form onSubmit={e => { e.preventDefault(); onSave({ ...form, monthly: Number(form.monthly), selfEdit: self }); }} className="space-y-4"><label className="block text-xs font-semibold text-slate-600">Nama penaja / organisasi<input required className="input mt-1.5" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label><label className="block text-xs font-semibold text-slate-600">Emel<input type="email" className="input mt-1.5" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label><label className="block text-xs font-semibold text-slate-600">Nombor telefon<input className="input mt-1.5" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label><label className="block text-xs font-semibold text-slate-600">Alamat<textarea className="input mt-1.5" rows="2" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></label><div className="grid grid-cols-2 gap-3"><label className="text-xs font-semibold text-slate-600">Jenis<select disabled={self} className="input mt-1.5 disabled:bg-slate-50" value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}><option>Individu</option><option>Berkumpulan</option></select></label><label className="text-xs font-semibold text-slate-600">Tajaan bulanan (RM)<input disabled={self} type="number" min="1" required className="input mt-1.5" value={form.monthly} onChange={e => setForm({ ...form, monthly: e.target.value })} /></label></div>{self && <p className="rounded-lg bg-slate-50 p-3 text-[11px] text-slate-400">Perubahan komitmen bulanan perlu disahkan oleh admin Syria Care.</p>}<div className="flex justify-end gap-2 pt-2"><button type="button" className="btn btn-light" onClick={onClose}>Batal</button><button className="btn btn-primary">Simpan Penaja</button></div></form>;
}

function Dashboard({ orphans, sponsors, role, setPage, selectOrphan, sponsorId = 1, payments = [], notes = [], renewals = [], onlinePayments = [], reminderLog = {}, me = null, onOpenSponsor, onOpenReminders }) {
  const visible = role === 'admin' ? orphans : orphans.filter(o => o.sponsorId === sponsorId);
  const count = status => visible.filter(o => getSponsorshipStatus(o) === status).length;
  // The summary cards open the list already filtered. The list remembers its filter in the session, so it is set before going there.
  const openOrphans = filter => { try { sessionStorage.setItem('orphans.filter', JSON.stringify(filter)); sessionStorage.removeItem('orphans.page'); } catch { /* storage blocked: the list just opens unfiltered */ } setPage('orphans'); };
  const cards = [{ label: 'Jumlah anak yatim', filter: 'all', value: visible.length, icon: Users, tone: 'bg-teal-50 text-teal-600', note: role === 'admin' ? 'Dalam pengurusan' : 'Di bawah tajaan anda' }, { label: 'Tajaan aktif', filter: 'active', value: count('active'), icon: HandHeart, tone: 'bg-emerald-50 text-emerald-600', note: 'Berjalan dengan baik' }, { label: 'Hampir tamat', filter: 'expiring', value: count('expiring'), icon: Clock3, tone: 'bg-amber-50 text-amber-600', note: 'Dalam tempoh 60 hari' }, { label: 'Tidak aktif', filter: 'inactive', value: count('inactive'), icon: CalendarDays, tone: 'bg-slate-100 text-slate-500', note: 'Perlu tindakan' }];
  return <div className="fade-in space-y-6"><div><p className="eyebrow mb-2 text-teal-600">Ringkasan tajaan</p><h1 className="text-2xl font-bold sm:text-[28px]">Assalamualaikum, {role === 'admin' ? 'Admin' : sponsors.find(s => s.id === sponsorId)?.name} 👋</h1><p className="mt-1.5 text-sm text-slate-500">Berikut perkembangan terkini program tajaan anak yatim.</p></div>
    {role === 'admin' && <TodayActions orphans={orphans} sponsors={sponsors} payments={payments} notes={notes} renewals={renewals} onlinePayments={onlinePayments} reminderLog={reminderLog} me={me} onOpenSponsor={onOpenSponsor} onOpenReminders={onOpenReminders} />}
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 xl:gap-4">{cards.map(({ label, value, icon: Icon, tone, note, filter }) => <button type="button" key={label} onClick={() => openOrphans(filter)} aria-label={`${label}: ${value}. Lihat senarai`} className="card flex items-center gap-4 p-4 text-left transition hover:border-teal-200 hover:shadow-md sm:p-5"><div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={20} /></div><div className="min-w-0"><p className="font-['Space_Grotesk'] text-2xl font-bold leading-none tracking-tight sm:text-3xl"><AnimatedCounter value={value} /></p><p className="mt-1.5 text-xs font-semibold text-slate-600 sm:text-sm">{label}</p><p className="hidden text-[11px] text-slate-400 sm:block">{note}</p></div><ArrowUpRight size={15} className="ml-auto shrink-0 self-start text-slate-300" /></button>)}</div>
    {role !== 'admin' && <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#135d6f] to-[#1c7487] p-6 text-white shadow-xl shadow-teal-100 sm:p-7"><div className="absolute -right-12 -top-24 h-72 w-72 rounded-full border-[35px] border-white/5" /><div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center"><div><p className="text-xs font-medium text-teal-100">Bersama membina masa depan</p><h2 className="mt-2 max-w-md text-xl font-semibold leading-snug sm:text-2xl">Setiap tajaan membuka peluang untuk mereka berjaya.</h2><p className="mt-2 text-xs text-teal-100">{role === 'admin' ? `${sponsors.length} penaja berganding bahu bersama kami.` : 'Terima kasih atas kepercayaan dan sokongan anda.'}</p></div><button onClick={() => setPage('orphans')} className="btn w-fit bg-white text-teal-700 shadow-sm hover:bg-teal-50">Lihat anak tajaan <ArrowUpRight size={16} /></button></div></div>}
    <div className="card overflow-hidden"><div className="flex items-center justify-between p-5"><div><h2 className="text-base font-bold">Tajaan memerlukan perhatian</h2><p className="mt-1 text-xs text-slate-400">Bayaran bulanan dan tempoh tajaan yang perlu disemak</p></div><button onClick={() => setPage(role === 'admin' ? 'reminders' : 'orphans')} className="text-xs font-semibold text-teal-600 hover:text-teal-800">{role === 'admin' ? `${getReminders(orphans, sponsors).length} peringatan` : 'Lihat semua'}</button></div><div className="divide-y divide-slate-100 border-t border-slate-100">{visible.filter(o => getSponsorshipStatus(o) !== 'active').slice(0, 3).map(o => <button key={o.id} onClick={() => selectOrphan(o)} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-slate-50"><Avatar orphan={o} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{o.name}</p><p className="mt-0.5 text-[11px] text-slate-400">{o.id} · Tamat {formatDate(o.endDate)}</p></div><Status status={getSponsorshipStatus(o)} /></button>)}</div></div>
  </div>;
}

// ── Import CSV: parser + pemetaan kolum (vanilla, tanpa dependency) ──────────
const CSV_FIELDS = {
  id: ['CODE NO', 'CODE', 'ID'],
  name: ['ORPHANS', 'NAME', 'NAMA'],
  arabicName: ['ARABIC NAME', 'NAMA ARAB'],
  photoId: ['PHOTOS', 'PHOTO'],
  status: ['STATUS'],
  ngo: ['NGO'],
  scCode: ['SC CODE', 'SCCODE'],
  gender: ['GENDER', 'JANTINA'],
  yearOfBirth: ['YEAR OF BIRTH', 'TAHUN LAHIR'],
  age: ['AGE', 'UMUR'],
  fatherName: ["FATHER'S NAME", 'FATHERS NAME', 'NAMA BAPA'],
  motherName: ["MOTHER'S NAME", 'MOTHERS NAME', 'NAMA IBU'],
  location: ['LOCATION', 'LOKASI'],
  sponsorName: ['SPONSOR', 'PENAJA'],
  sponsorTel: ['TEL', 'TELEFON', 'PHONE'],
  sponsorEmail: ['EMAIL', 'EMEL'],
  sponsorAddress: ['ALAMAT', 'ADDRESS'],
  typeOfPayment: ['TYPE OF PAYMENT'],
  modeOfPayment: ['MODE OF PAYMENT'],
  toSend: ['TO SEND'],
  notes: ['NOTES', 'CATATAN'],
  endOfContract: ['END OF CONTRACT'],
  contractYear: ['YEAR', 'TAHUN'],
};
const STATUS_CHOICES = [{ value: 'active', label: 'Aktif' }, { value: 'tabung_yatim', label: 'Tabung Yatim' }, { value: 'inactive', label: 'Tidak aktif' }];
const LEDGER_MONTHS = ['JAN (2025)', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JULAI', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC', 'Jan-26', 'Feb-26', 'Mac-26', 'Apr-26', 'Mei-26', 'Jun-26', 'Julai-26', 'Ogos-26', 'Sep-26', 'Okt-26', 'Nov-26', 'Dis-26', 'Jan-27', 'Feb-27', 'Mac-27', 'Apr-27', 'Mei-27', 'Jun-27', 'Julai-27', 'Ogos-27', 'Sep-27', 'Okt-27', 'Nov-27', 'Dis-27'];
const MONTH_NUMBERS = { JANUARI: '01', JAN: '01', FEBRUARI: '02', FEB: '02', MAC: '03', MAR: '03', APRIL: '04', APR: '04', MEI: '05', MAY: '05', JUN: '06', JULAI: '07', JUL: '07', OGOS: '08', AUG: '08', SEPTEMBER: '09', SEP: '09', OKTOBER: '10', OKT: '10', OCT: '10', NOVEMBER: '11', NOV: '11', DISEMBER: '12', DIS: '12', DEC: '12' };
const csvKey = value => String(value ?? '').replace(/\uFEFF/g, '').replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim().toUpperCase();
const LEDGER_LOOKUP = new Map(LEDGER_MONTHS.map(month => [csvKey(month), month]));
const csvAmount = value => { const raw = String(value ?? '').replace(/[^0-9.,-]/g, ''); if (!raw) return 0; const normalized = /,\d{2}$/.test(raw) && !raw.includes('.') ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, ''); const amount = Number(normalized); return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0; };
const csvNumber = value => { const digits = String(value ?? '').replace(/[^0-9]/g, ''); return digits ? Number(digits) : ''; };
const monthNumber = value => { const key = csvKey(value); return key ? MONTH_NUMBERS[key] || MONTH_NUMBERS[key.slice(0, 3)] || '' : ''; };
const orphanStatusFromCsv = value => { const key = csvKey(value); if (!key) return 'active'; if (key.includes('TABUNG')) return 'tabung_yatim'; return key.includes('ACTIVE') || key.includes('AKTIF') ? 'active' : 'inactive'; };
const genderFromCsv = value => /^(F|FEMALE|P|PEREMPUAN|WANITA)/.test(csvKey(value)) ? 'Perempuan' : 'Lelaki';
const MONTH_HEADER = /^(JAN|FEB|MAR|MAC|APR|APRIL|MAY|MEI|JUN|JUL|JULAI|AUG|OGOS|SEP|OCT|OKT|NOV|DEC|DIS)\d{2,4}$/;

function parseCsvText(text) {
  const input = String(text ?? '').replace(/^\uFEFF/, '');
  const firstBreak = input.indexOf('\n');
  const headerLine = firstBreak === -1 ? input : input.slice(0, firstBreak);
  const counts = [',', ';', '\t'].map(delimiter => ({ delimiter, total: headerLine.split(delimiter).length - 1 }));
  const delimiter = counts.reduce((best, current) => (current.total > best.total ? current : best), counts[0]).delimiter;
  const rows = [];
  let row = []; let field = ''; let quoted = false;
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char === '"') { if (input[i + 1] === '"') { field += '"'; i += 1; } else quoted = false; }
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) { row.push(field); field = ''; }
    else if (char === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (char !== '\r') field += char;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter(cells => cells.some(cell => String(cell).trim() !== ''));
}

function csvToOrphans(text, sponsors) {
  const rows = parseCsvText(text);
  if (rows.length < 2) return { records: [], skipped: ['Fail CSV kosong atau tiada baris data.'] };
  const header = rows[0].map(csvKey);
  const labels = rows[0].map(cell => String(cell ?? '').trim());
  const columnAt = aliases => { for (const alias of aliases) { const at = header.indexOf(csvKey(alias)); if (at !== -1) return at; } return -1; };
  const columns = {};
  Object.entries(CSV_FIELDS).forEach(([field, aliases]) => { columns[field] = columnAt(aliases); });
  if (columns.name === -1 && columns.id === -1) return { records: [], skipped: ['Header CSV tidak dikenali. Pastikan kolum CODE NO dan ORPHANS wujud.'] };
  const ledgerColumns = [];
  header.forEach((key, at) => {
    if (LEDGER_LOOKUP.has(key)) ledgerColumns.push([at, LEDGER_LOOKUP.get(key)]);
    else if (MONTH_HEADER.test(key)) ledgerColumns.push([at, labels[at]]);
  });
  const records = []; const skipped = []; const seen = new Set();
  rows.slice(1).forEach((cells, index) => {
    const line = index + 2;
    const get = field => (columns[field] === -1 ? '' : String(cells[columns[field]] ?? '').trim());
    const name = get('name');
    let id = get('id');
    if (!name && !id) { skipped.push(`Baris ${line}: tiada nama atau kod.`); return; }
    if (!id) id = `IMP-${String(index + 1).padStart(3, '0')}`;
    if (seen.has(id)) { skipped.push(`Baris ${line}: kod ${id} berulang.`); return; }
    seen.add(id);
    const gender = genderFromCsv(get('gender'));
    const endOfContract = csvKey(get('endOfContract'));
    const contractYear = csvNumber(get('contractYear'));
    const month = monthNumber(endOfContract);
    const sponsorName = get('sponsorName');
    const sponsor = sponsors.find(item => csvKey(item.name) === csvKey(sponsorName));
    const ledger = {};
    let monthlyAmount = 0;
    ledgerColumns.forEach(([at, key]) => { const amount = csvAmount(cells[at]); if (amount > 0) { ledger[key] = amount; monthlyAmount = amount; } });
    records.push({
      id, name, arabicName: get('arabicName'), photoId: get('photoId') || id,
      status: orphanStatusFromCsv(get('status')), ngo: csvKey(get('ngo')), scCode: get('scCode'),
      gender, yearOfBirth: csvNumber(get('yearOfBirth')), age: csvNumber(get('age')),
      fatherName: get('fatherName'), motherName: get('motherName'), location: csvKey(get('location')),
      ...(sponsor ? { sponsorId: sponsor.id } : {}),
      sponsorName, sponsorTel: get('sponsorTel'), sponsorEmail: get('sponsorEmail'), sponsorAddress: get('sponsorAddress'),
      typeOfPayment: csvKey(get('typeOfPayment')), modeOfPayment: canonicalMode(csvKey(get('modeOfPayment'))), toSend: csvKey(get('toSend')),
      notes: get('notes').replace(/\s+/g, ' '), endOfContract, contractYear,
      endDate: month && contractYear ? `${contractYear}-${month}-28` : '',
      ledger,
      photo: (name || id).slice(0, 2).toUpperCase(),
      color: gender === 'Perempuan' ? '#fce7f3' : '#dbeafe',
      school: '', guardian: get('motherName') || get('fatherName'),
      update: 'Profil diimport daripada CSV OrphanAid.',
      monthlyAmount: monthlyAmount || 300,
    });
  });
  return { records, skipped };
}

function CsvImportDialog({ orphans, sponsors, onClose, onImport }) {
  const [fileName, setFileName] = useState('');
  const [records, setRecords] = useState([]);
  const [skipped, setSkipped] = useState([]);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const inputRef = useRef(null);
  const existingIds = useMemo(() => new Set(orphans.map(o => o.id)), [orphans]);
  const added = records.filter(r => !existingIds.has(r.id)).length;
  const updated = records.length - added;
  const readFile = file => {
    if (!file) return;
    setConfirmReplace(false);
    if (!/\.csv$/i.test(file.name)) { setError('Sila pilih fail berformat .csv.'); setRecords([]); return; }
    setFileName(file.name); setError('');
    const reader = new FileReader();
    reader.onerror = () => { setError('Fail tidak dapat dibaca.'); setRecords([]); };
    reader.onload = () => {
      try {
        const parsed = csvToOrphans(String(reader.result ?? ''), sponsors);
        setSkipped(parsed.skipped);
        if (!parsed.records.length) { setRecords([]); setError(parsed.skipped[0] || 'Tiada rekod sah dalam fail ini.'); return; }
        setRecords(parsed.records);
      } catch (err) { setRecords([]); setError(`Fail CSV tidak dapat diproses: ${err.message}`); }
    };
    reader.readAsText(file, 'UTF-8');
  };
  return <Modal title="Import CSV" subtitle="Muat naik masterlist OrphanAid dan padankan ke rekod anak yatim." onClose={onClose}><div className="space-y-4">
    <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={e => { readFile(e.target.files?.[0]); e.target.value = ''; }} />
    <div onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={e => { e.preventDefault(); setDragging(false); readFile(e.dataTransfer.files?.[0]); }} className={`rounded-xl border-2 border-dashed p-6 text-center transition ${dragging ? 'border-teal-500 bg-teal-50' : 'border-slate-200 bg-slate-50'}`}>
      <Upload size={24} className="mx-auto text-teal-600" />
      <p className="mt-2 text-sm font-semibold text-slate-700">Lepaskan fail CSV di sini</p>
      <p className="mt-1 text-[11px] text-slate-400">atau pilih fail daripada komputer anda</p>
      <button type="button" onClick={() => inputRef.current?.click()} className="btn btn-primary mt-3 text-xs"><Upload size={15} />Pilih Fail CSV</button>
      {fileName && <p className="mt-2 truncate text-[11px] text-slate-500">{fileName}</p>}
    </div>
    {error && <p className="rounded-lg bg-rose-50 p-3 text-[11px] leading-relaxed text-rose-700">{error}</p>}
    {!records.length && <div className="rounded-lg bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-500"><strong>Kolum disokong:</strong> CODE NO, ORPHANS, ARABIC NAME, PHOTOS, STATUS, NGO, SC CODE, GENDER, YEAR OF BIRTH, AGE, FATHER'S NAME, MOTHER'S NAME, LOCATION, SPONSOR, TEL, EMAIL, ALAMAT, TYPE OF PAYMENT, MODE OF PAYMENT, TO SEND, NOTES, END OF CONTRACT, YEAR dan kolum bulanan (JAN, FEB … Dis-27). STATUS diisi <em>ACTIVE</em>, <em>TABUNG YATIM</em> atau <em>INACTIVE</em>.</div>}
    {!!records.length && <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[{ label: 'Rekod CSV', value: records.length, tone: 'text-slate-800' }, { label: 'Baharu', value: added, tone: 'text-emerald-600' }, { label: 'Dikemas kini', value: updated, tone: 'text-teal-600' }, { label: 'Diabaikan', value: skipped.length, tone: 'text-amber-600' }].map(item => <div key={item.label} className="rounded-xl border border-slate-100 bg-slate-50 p-3"><p className={`text-lg font-bold ${item.tone}`}>{item.value}</p><p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{item.label}</p></div>)}</div>
      <div className="overflow-hidden rounded-xl border border-slate-100"><table className="w-full text-left text-[11px]"><thead className="bg-slate-50 uppercase tracking-wider text-slate-400"><tr><th className="px-3 py-2 font-semibold">Kod</th><th className="px-3 py-2 font-semibold">Nama</th><th className="px-3 py-2 font-semibold">NGO</th><th className="px-3 py-2 font-semibold">Mod</th><th className="px-3 py-2 font-semibold">Tamat</th></tr></thead><tbody className="divide-y divide-slate-100">{records.slice(0, 5).map(record => <tr key={record.id}><td className="px-3 py-2 font-mono text-[10px] text-slate-500">{record.id}</td><td className="px-3 py-2 font-semibold text-slate-700">{record.name}</td><td className="px-3 py-2 text-slate-500">{record.ngo || '—'}</td><td className="px-3 py-2 text-slate-500">{record.modeOfPayment || '—'}</td><td className="px-3 py-2 text-slate-500">{record.endDate ? formatDate(record.endDate) : '—'}</td></tr>)}</tbody></table>{records.length > 5 && <p className="border-t border-slate-100 px-3 py-2 text-[10px] text-slate-400">…dan {records.length - 5} rekod lagi</p>}</div>
      {!!skipped.length && <div className="rounded-lg bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-700"><p className="font-semibold">{skipped.length} baris diabaikan</p><ul className="mt-1 list-disc pl-4">{skipped.slice(0, 4).map(item => <li key={item}>{item}</li>)}</ul>{skipped.length > 4 && <p className="mt-1">…dan {skipped.length - 4} lagi</p>}</div>}
      {confirmReplace && <div className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-[11px] leading-relaxed text-rose-700"><strong>Ganti semua rekod?</strong> {orphans.length} rekod sedia ada akan dibuang dan digantikan dengan {records.length} rekod CSV. Tindakan ini tidak boleh dibatalkan.<div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => onImport(records, 'replace')} className="btn bg-rose-600 text-xs text-white hover:bg-rose-700"><Check size={15} />Ya, ganti semua</button><button type="button" onClick={() => setConfirmReplace(false)} className="btn btn-light text-xs">Batal</button></div></div>}
    </>}
    <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
      {records.length ? <><button type="button" onClick={() => inputRef.current?.click()} className="btn btn-light text-xs"><Upload size={15} />Fail lain</button><button type="button" onClick={onClose} className="btn btn-light text-xs">Batal</button><button type="button" onClick={() => setConfirmReplace(true)} className="btn btn-light text-xs !text-rose-600">Ganti Semua</button><button type="button" onClick={() => onImport(records, 'merge')} className="btn btn-primary text-xs"><Check size={16} />Gabung {records.length} Rekod</button></> : <button type="button" onClick={onClose} className="btn btn-light text-xs">Tutup</button>}
    </div>
  </div></Modal>;
}

function Orphans({ orphans, sponsors, role, onAdd, onEdit, onAssign, onImport, selectOrphan, sponsorId = 1, onNotify }) {
  const [filter, setFilter] = usePersistentState('orphans.filter', 'all'); const [search, setSearch] = usePersistentState('orphans.search', ''); const [sortDir, setSortDir] = usePersistentState('orphans.sortDir', 'asc'); const [sortKey, setSortKey] = usePersistentState('orphans.sortKey', 'endDate');
  const [ngoFilter, setNgoFilter] = usePersistentState('orphans.ngo', 'all'); const [statusFilter, setStatusFilter] = usePersistentState('orphans.status', 'all'); const [modeFilter, setModeFilter] = usePersistentState('orphans.mode', 'all'); const [paidFilter, setPaidFilter] = usePersistentState('orphans.paid', 'all'); const [pageSize, setPageSize] = usePersistentState('orphans.pageSize', 25); const [startRange, setStartRange] = usePersistentState('orphans.start', ALL_DATES);
  const [importOpen, setImportOpen] = useState(false);
  const sponsorNames = useMemo(() => new Map(sponsors.map(s => [s.id, s.name])), [sponsors]);
  const scoped = useMemo(() => orphans.filter(o => role === 'admin' || o.sponsorId === sponsorId), [orphans, role, sponsorId]);
  const ngoOptions = useMemo(() => [...new Set(scoped.map(o => o.ngo).filter(Boolean))].sort(), [scoped]);
  const paymentOptions = useMemo(() => paymentFilterOptions(scoped), [scoped]);
  const visible = useMemo(() => sortOrphans(scoped.filter(o => (filter === 'all' || getSponsorshipStatus(o) === filter) && (ngoFilter === 'all' || o.ngo === ngoFilter) && (statusFilter === 'all' || o.status === statusFilter) && matchesPaymentFilter(o, modeFilter) && matchesPaidFilter(o, paidFilter) && inDateRange(o.startDate, startRange) && `${o.name} ${o.id} ${o.scCode} ${o.location} ${o.ngo} ${o.sponsorName} ${sponsorNames.get(o.sponsorId) || ''}`.toLowerCase().includes(search.toLowerCase())), sortKey, sortDir), [scoped, sponsorNames, filter, ngoFilter, statusFilter, modeFilter, paidFilter, startRange, search, sortKey, sortDir]);
  const statusCounts = useMemo(() => scoped.reduce((acc, o) => { const k = getSponsorshipStatus(o); acc[k] = (acc[k] || 0) + 1; return acc; }, {}), [scoped]);
  const filterKey = JSON.stringify([filter, search, ngoFilter, statusFilter, modeFilter, paidFilter, pageSize, startRange, sortKey, sortDir]);
  const [pageState, setPageState] = usePersistentState('orphans.page', { key: filterKey, page: 1 });
  const view = paginate(visible, pageState.key === filterKey ? pageState.page : 1, pageSize);
  const filters = [{ value: 'all', label: 'Semua' }, { value: 'active', label: 'Aktif' }, { value: 'expiring', label: 'Hampir tamat' }, { value: 'inactive', label: 'Tidak aktif' }];
  const advanced = ngoFilter !== 'all' || statusFilter !== 'all' || modeFilter !== 'all' || paidFilter !== 'all' || isRangeActive(startRange);
  const resetFilters = () => { setNgoFilter('all'); setStatusFilter('all'); setModeFilter('all'); setPaidFilter('all'); setStartRange(ALL_DATES); setFilter('all'); setSearch(''); };
  // Eksport ikut penapis semasa: `visible` ialah senarai yang sedang dipaparkan.
  const exportRows = () => visible.map(o => ({
    ...o,
    statusLabel: STATUS_CHOICES.find(item => item.value === o.status)?.label || o.status || '',
    sponsorshipLabel: statusLabel[getSponsorshipStatus(o)],
    sponsorLabel: sponsorNames.get(o.sponsorId) || o.sponsorName || ''
  }));
  const notifyExport = count => onNotify?.(`Data dieksport: ${count} rekod`);
  const notifyExportError = error => onNotify?.(`Eksport gagal: ${exportErrorText(error)}`);
  const exportOrphansCsv = () => notifyExport(exportToCSV(exportRows(), exportFilename('anak-yatim', 'csv'), ORPHAN_COLUMNS));
  const exportOrphansExcel = async () => notifyExport(await exportToExcel(exportRows(), exportFilename('anak-yatim', 'xlsx'), 'Anak Yatim', ORPHAN_COLUMNS));
  return <div className="fade-in space-y-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="eyebrow mb-2 text-teal-600">Pengurusan tajaan</p><h1 className="text-2xl font-bold sm:text-[28px]">{role === 'admin' ? 'Anak Yatim' : 'Anak Tajaan Saya'}</h1><p className="mt-1.5 text-sm text-slate-500">Urus profil dan pantau tempoh tajaan mereka.</p></div><div className="flex flex-wrap gap-2"><ExportMenu onCsv={exportOrphansCsv} onExcel={exportOrphansExcel} onError={notifyExportError} />{role === 'admin' && <><button onClick={() => setImportOpen(true)} className="btn btn-light"><Upload size={16} />Import CSV</button><button onClick={onAdd} className="btn btn-primary"><Plus size={17} />Tambah Anak Yatim</button></>}</div></div>
    <div className="card p-4"><div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center"><div className="relative flex-1"><Search size={17} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Cari anak yatim" value={search} onChange={e => setSearch(e.target.value)} className="input !pl-10" placeholder="Cari nama, ID, NGO, lokasi atau penaja..." /></div><SegmentedControl label="Status tajaan" value={filter} onValueChange={setFilter} options={filters.map(f => ({ ...f, count: f.value === 'all' ? scoped.length : statusCounts[f.value] || 0 }))} /></div>
      <FilterDisclosure storageKey="orphans.filtersOpen" chips={[
        ngoFilter !== 'all' && { id: 'ngo', label: `NGO: ${ngoFilter}`, onClear: () => setNgoFilter('all') },
        statusFilter !== 'all' && { id: 'status', label: `Status rekod: ${STATUS_CHOICES.find(item => item.value === statusFilter)?.label || statusFilter}`, onClear: () => setStatusFilter('all') },
        modeFilter !== 'all' && { id: 'mode', label: `Mod bayaran: ${[...paymentOptions.types, ...paymentOptions.modes].find(item => item.value === modeFilter)?.label || modeFilter}`, onClear: () => setModeFilter('all') },
        paidFilter !== 'all' && { id: 'paid', label: `Bayaran bulan ini: ${paidFilter === 'paid' ? 'sudah dibayar' : 'belum dibayar'}`, onClear: () => setPaidFilter('all') },
        isRangeActive(startRange) && { id: 'start', label: 'Mula tajaan ditapis', onClear: () => setStartRange(ALL_DATES) },
      ].filter(Boolean)}>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500">NGO<select aria-label="Tapis NGO" value={ngoFilter} onChange={e => setNgoFilter(e.target.value)} className="input !w-auto !py-2 text-xs"><option value="all">Semua NGO</option>{ngoOptions.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500">Status rekod<select aria-label="Tapis status rekod" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="input !w-auto !py-2 text-xs"><option value="all">Semua status</option>{STATUS_CHOICES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500">Mod bayaran<select aria-label="Tapis mod bayaran" value={modeFilter} onChange={e => setModeFilter(e.target.value)} className="input !w-auto !py-2 text-xs"><option value="all">Semua mod</option><optgroup label="Kaedah bayaran">{paymentOptions.types.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</optgroup><optgroup label="Tempoh bayaran">{paymentOptions.modes.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</optgroup></select></label>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500">Bayaran bulan ini<select aria-label="Tapis bayaran bulan ini" value={paidFilter} onChange={e => setPaidFilter(e.target.value)} className="input !w-auto !py-2 text-xs"><option value="all">Semua</option><option value="paid">Sudah dibayar</option><option value="unpaid">Belum dibayar</option></select></label>
        <DateRangeFilter label="Mula tajaan" value={startRange} onChange={setStartRange} />
      </FilterDisclosure>
      {(advanced || search || filter !== 'all') && <div className="flex justify-end"><button onClick={resetFilters} className="text-xs font-semibold text-teal-600 hover:text-teal-800">Set semula penapis</button></div>}
    </div></div>
    <div className="card overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><p className="text-sm font-semibold">Senarai anak yatim <span className="ml-1 font-normal text-slate-400">({visible.length})</span></p><div className="flex flex-wrap items-center gap-3"><label className="text-xs font-medium text-slate-500">Susun ikut:<select aria-label="Susun anak yatim" value={sortKey} onChange={e => setSortKey(e.target.value)} className="input ml-1 !w-auto !py-2 text-xs"><option value="endDate">Tarikh tamat</option><option value="name">Nama</option><option value="ngo">NGO</option><option value="status">Status</option></select></label><button aria-label="Tukar arah susunan" onClick={() => setSortDir(sortDir === 'asc' ? 'desc' : 'asc')} className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-50">{sortDir === 'asc' ? <><ChevronUp size={14} />Menaik</> : <><ChevronDown size={14} />Menurun</>}</button></div></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[920px] text-left"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-3.5 font-semibold">Anak yatim</th><th className="px-5 py-3.5 font-semibold">NGO</th><th className="px-5 py-3.5 font-semibold">Lokasi</th><th className="px-5 py-3.5 font-semibold">Penaja</th><th className="px-5 py-3.5 font-semibold">Mod bayaran</th><th className="px-5 py-3.5 font-semibold">Tempoh tajaan</th><th className="px-5 py-3.5 font-semibold">Status</th><th className="px-5 py-3.5 text-right font-semibold">Tindakan</th></tr></thead><tbody className="divide-y divide-slate-100">{view.rows.map(o => { const status = getSponsorshipStatus(o); return <tr key={o.id} className="hover:bg-slate-50/70"><td className="px-5 py-4"><button onClick={() => selectOrphan(o)} className="flex items-center gap-3 text-left"><Avatar orphan={o} /><div><p className="text-sm font-semibold text-slate-800 hover:text-teal-600">{o.name}</p><p className="mt-0.5 text-[11px] text-slate-400">{o.id} · {o.age} tahun · {o.gender}</p></div></button></td><td className="px-5 py-4">{o.ngo ? <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold tracking-wide text-slate-600">{o.ngo}</span> : <span className="text-xs text-slate-300">—</span>}</td><td className="px-5 py-4 text-xs text-slate-500">{o.location || <span className="text-slate-300">—</span>}{o.scCode && <p className="mt-0.5 text-[10px] text-slate-400">{o.scCode}</p>}</td><td className="px-5 py-4 text-xs text-slate-500">{sponsorNames.get(o.sponsorId) || o.sponsorName || <span className="text-amber-600">Belum ditaja</span>}</td><td className="px-5 py-4"><p className="text-xs font-semibold text-slate-600">{modeLabel(o.modeOfPayment) || '—'}</p><p className="mt-0.5 text-[10px] text-slate-400">{typeLabel(o.typeOfPayment) || '—'}</p></td><td className="px-5 py-4"><p className="text-xs text-slate-600">{formatDate(o.startDate)} — {formatDate(o.endDate)}</p>{o.endDate && status !== 'inactive' && <p className={`mt-1 text-[11px] ${status === 'expiring' ? 'font-semibold text-amber-600' : 'text-slate-400'}`}>{daysLeft(o.endDate)} hari lagi</p>}</td><td className="px-5 py-4"><Status status={status} />{o.status === 'tabung_yatim' && <p className="mt-1 text-[10px] font-semibold text-teal-600">Tabung Yatim</p>}{monthPaid(o) !== 'none' && <p className={`mt-1 text-[10px] font-semibold ${monthPaid(o) === 'paid' ? 'text-emerald-600' : 'text-amber-600'}`}>{monthPaid(o) === 'paid' ? 'Bulan ini: sudah dibayar' : 'Bulan ini: belum dibayar'}</p>}</td><td className="px-5 py-4"><div className="flex justify-end gap-1"><button aria-label={`Lihat ${o.name}`} onClick={() => selectOrphan(o)} className="rounded-lg p-2 text-slate-400 hover:bg-teal-50 hover:text-teal-600"><ArrowUpRight size={16} /></button>{role === 'admin' && <button aria-label={`Tetapkan penaja ${o.name}`} onClick={() => onAssign(o)} className="rounded-lg p-2 text-slate-400 hover:bg-teal-50 hover:text-teal-600" title="Tetapkan Penaja"><HeartHandshake size={16} /></button>}{role === 'admin' && <button aria-label={`Kemas kini ${o.name}`} onClick={() => onEdit(o)} className="rounded-lg p-2 text-slate-400 hover:bg-teal-50 hover:text-teal-600"><Pencil size={15} /></button>}</div></td></tr>; })}</tbody></table></div>
      {!visible.length && <EmptyState title="Tiada rekod ditemui" description={search ? `Tiada anak yatim sepadan dengan "${search}".` : 'Cuba tukar penapis NGO, status atau mod bayaran.'} action={<button onClick={resetFilters} className="btn btn-light text-xs">Set semula penapis</button>} />}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3"><p className="text-[11px] text-slate-400">Menunjukkan {view.from}–{view.to} daripada {visible.length} rekod{visible.length !== scoped.length ? ` (ditapis daripada ${scoped.length})` : ''} · Dikemas kini pada {formatDate(TODAY)}</p><div className="flex flex-wrap items-center gap-4"><PageSizeSelect value={pageSize} onChange={setPageSize} total={visible.length} /><Pagination page={view.page} pageCount={view.pages} onPageChange={next => setPageState({ key: filterKey, page: next })} label="Halaman senarai anak yatim" /></div></div>
    </div>
    {importOpen && <CsvImportDialog orphans={orphans} sponsors={sponsors} onClose={() => setImportOpen(false)} onImport={(records, mode) => { onImport?.(records, mode); setImportOpen(false); }} />}
  </div>;
}

function UpdateForm({ orphan, onSave, onClose }) {
  const [update, setUpdate] = useState(orphan.update);
  return <form onSubmit={e => { e.preventDefault(); onSave({ ...orphan, update }); }} className="space-y-4"><div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4"><Avatar orphan={orphan} /><div><p className="text-sm font-semibold">{orphan.name}</p><p className="mt-1 text-xs text-slate-400">{orphan.id}{orphan.location ? ` · ${orphan.location}` : ''}</p></div></div><label className="block text-xs font-semibold text-slate-600">Perkembangan terkini<textarea autoFocus aria-label="Perkembangan terkini" required maxLength={1000} rows="6" className="input mt-2 leading-relaxed" value={update} onChange={e => setUpdate(e.target.value)} placeholder="Contoh: kehadiran, pencapaian akademik atau aktiviti terkini..." /></label><p className="text-[11px] text-slate-400">Perubahan akan dipaparkan pada halaman Laporan Perkembangan.</p><div className="flex justify-end gap-2"><button type="button" className="btn btn-light" onClick={onClose}>Batal</button><button className="btn btn-primary"><Check size={16} />Simpan Perkembangan</button></div></form>;
}

function Updates({ orphans, role, onEdit, sponsorId = 1 }) {
  const visible = role === 'admin' ? orphans : orphans.filter(o => o.sponsorId === sponsorId);
  return <div className="fade-in space-y-5"><div><p className="eyebrow mb-2 text-teal-600">Perkembangan mereka</p><h1 className="text-2xl font-bold sm:text-[28px]">Laporan Perkembangan</h1><p className="mt-1.5 text-sm text-slate-500">Ikuti pencapaian dan aktiviti terkini anak tajaan.</p></div><div className="max-w-3xl space-y-4">{visible.map(o => <div key={o.id} className="card flex gap-4 p-5"><Avatar orphan={o} size="h-11 w-11" /><div><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-bold">{o.name}</h2><span className="text-[11px] text-slate-400">10 Nov 2026</span></div><p className="mt-2 text-sm leading-relaxed text-slate-600">{o.update}</p><p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400"><MapPin size={14} />{o.location || 'Lokasi tidak dinyatakan'}</p></div><button onClick={() => onEdit(o)} aria-label={`${role === 'admin' ? 'Kemas kini' : 'Lihat'} perkembangan ${o.name}`} title={role === 'admin' ? 'Kemas kini perkembangan' : 'Lihat perkembangan'} className="ml-auto h-fit shrink-0 rounded-lg p-2 text-slate-400 hover:bg-teal-50 hover:text-teal-700">{role === 'admin' ? <Pencil size={16} /> : <ArrowUpRight size={16} />}</button></div>)}</div></div>;
}

/* ---------- LAPORAN TAHUNAN ---------- */
const REPORT_YEAR_NOW = new Date().getFullYear();
const formatRM = value => `RM ${Number(value || 0).toLocaleString('ms-MY')}`;

function AnnualReport({ orphans }) {
  const { rows, cumulativeMonths, cumulativeAmount } = useMemo(() => buildAnnualReport(orphans), [orphans]);
  const currentRow = rows.find(row => row.year === REPORT_YEAR_NOW) || rows[rows.length - 1];
  const activeCount = orphans.filter(orphan => getSponsorshipStatus(orphan) === 'active').length;
  const cards = [
    { label: 'Jumlah anak yatim semasa', value: orphans.length.toLocaleString('ms-MY'), note: `${activeCount} tajaan aktif`, icon: Users, tone: 'bg-teal-50 text-teal-600' },
    { label: 'Jumlah tajaan kumulatif', value: cumulativeMonths.toLocaleString('ms-MY'), note: `${formatRM(cumulativeAmount)} terkumpul`, icon: HandHeart, tone: 'bg-emerald-50 text-emerald-600' },
    { label: 'Purata bulanan tahun semasa', value: currentRow ? currentRow.average.toLocaleString('ms-MY') : '0', note: currentRow ? `Tahun ${currentRow.year} · ${currentRow.total.toLocaleString('ms-MY')} bulan tajaan` : 'Tiada data ledger', icon: BarChart3, tone: 'bg-amber-50 text-amber-600' },
  ];
  return <div className="fade-in space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="eyebrow mb-2 text-teal-600">Laporan tahunan</p><h1 className="text-2xl font-bold sm:text-[28px]">Laporan Tahunan Tajaan</h1><p className="mt-1.5 text-sm text-slate-500">Bilangan anak yatim yang ditaja setiap bulan, dikira daripada ledger bayaran.</p></div>
      <span className="rounded-full bg-teal-50 px-3 py-1.5 text-[11px] font-semibold text-teal-700">{rows.length} tahun · {orphans.length} rekod</span>
    </div>

    <div className="grid grid-cols-2 gap-3 xl:grid-cols-3 xl:gap-4">{cards.map(({ label, value, note, icon: Icon, tone }) => <div key={label} className="card p-4 sm:p-5"><div className="flex items-start justify-between"><div className={`grid h-10 w-10 place-items-center rounded-xl ${tone}`}><Icon size={19} /></div><ArrowUpRight size={15} className="text-slate-300" /></div><p className="mt-5 font-['Space_Grotesk'] text-3xl font-bold tracking-tight">{value}</p><p className="mt-1 text-xs font-semibold text-slate-600 sm:text-sm">{label}</p><p className="mt-1 text-[11px] text-slate-400">{note}</p></div>)}</div>

    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 p-5"><div><h2 className="text-base font-bold">Tajaan bulanan mengikut tahun</h2><p className="mt-1 text-xs text-slate-400">Bilangan anak yatim yang mempunyai bayaran pada bulan berkenaan</p></div><p className="text-[11px] text-slate-400">Purata = bulan yang mempunyai rekod</p></div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px] text-left">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-3.5 font-semibold">Tahun</th>{REPORT_MONTH_SHORT.map(month => <th key={month} className="px-2 py-3.5 text-center font-semibold">{month}</th>)}<th className="px-5 py-3.5 text-right font-semibold">Purata</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{rows.map(row => <tr key={row.year} className={row.year === currentRow?.year ? 'bg-teal-50/40' : 'hover:bg-slate-50/70'}>
            <td className="px-5 py-4 text-sm font-bold text-slate-800">{row.year}</td>
            {row.counts.map((count, index) => <td key={index} title={row.seen[index] ? `${REPORT_MONTHS[index]} ${row.year}: ${count} anak yatim` : `${REPORT_MONTHS[index]} ${row.year}: tiada rekod`} className={`px-2 py-4 text-center text-xs ${row.seen[index] ? (count ? 'font-semibold text-slate-700' : 'text-slate-300') : 'text-slate-200'}`}>{row.seen[index] ? count : '—'}</td>)}
            <td className="px-5 py-4 text-right"><span className="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-700">{row.average}</span></td>
          </tr>)}</tbody>
        </table>
      </div>
      {!rows.length && <div className="p-12 text-center"><BarChart3 className="mx-auto text-slate-300" /><p className="mt-3 text-sm font-semibold text-slate-600">Tiada data ledger</p><p className="mt-1 text-xs text-slate-400">Rekod tajaan bulanan belum dimuatkan.</p></div>}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400"><span>Jumlah tajaan kumulatif: <strong className="text-slate-700">{cumulativeMonths.toLocaleString('ms-MY')}</strong> bulan tajaan</span><span>Jumlah kutipan: <strong className="text-slate-700">{formatRM(cumulativeAmount)}</strong></span></div>
    </div>

    <div className="card p-5"><div><h2 className="text-base font-bold">Jumlah anak yatim setiap tahun</h2><p className="mt-1 text-xs text-slate-400">Anak yatim yang mempunyai sekurang-kurangnya satu bayaran dalam tahun tersebut</p></div>
      <div className="mt-4 flex flex-wrap gap-2">{rows.map(row => <div key={row.year} className={`min-w-[104px] rounded-xl border px-4 py-3 ${row.year === currentRow?.year ? 'border-teal-200 bg-teal-50' : 'border-slate-100 bg-slate-50'}`}><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{row.year}</p><p className={`mt-1 font-['Space_Grotesk'] text-xl font-bold ${row.year === currentRow?.year ? 'text-teal-700' : 'text-slate-800'}`}>{row.orphanCount}</p><p className="mt-0.5 text-[10px] text-slate-400">anak yatim</p></div>)}</div>
    </div>
  </div>;
}


export default function App() {
  const signToken = signTokenFrom(window.location.pathname);
  // The sponsor signing page needs no login and none of the staff data, so it never loads the workspace.
  if (isPasswordSetupPath(window.location.pathname)) return <><SetPasswordPage /><Analytics /></>;
  const renewalToken = renewalTokenFrom(window.location.pathname);
  if (renewalToken !== null) return <><RenewalPage token={renewalToken} /><Analytics /></>;
  const payToken = payTokenFrom(window.location.pathname);
  if (payToken !== null) return <><PayPage token={payToken} /><Analytics /></>;
  const payOrder = payResultFrom(window.location.pathname, window.location.search);
  if (payOrder !== null) return <><PayResultPage order={payOrder} /><Analytics /></>;
  const mandateOrder = mandateResultFrom(window.location.pathname, window.location.search);
  if (mandateOrder !== null) return <><MandateResultPage order={mandateOrder} /><Analytics /></>;
  return signToken === null ? <><StaffApp /><Analytics /></> : <><ConsentSignPage token={signToken} /><Analytics /></>;
}

function StaffApp() {
  const [session, setSession] = useState(undefined); // undefined = still checking
  const [workspace, setWorkspace] = useState(null);
  const [problem, setProblem] = useState('');
  const [otp, setOtp] = useState(undefined); // undefined = checking | 'ok' | 'needed'

  useEffect(() => {
    if (!session?.user?.id) { setOtp(undefined); return undefined; }
    let alive = true;
    otpStatus().then(s => { if (alive) setOtp(s.enforced && !s.verified ? 'needed' : 'ok'); });
    return () => { alive = false; };
  }, [session?.user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!supabaseConfigured) { setSession(null); return undefined; }
    getSession().then(setSession);
    return onAuthChange(setSession);
  }, []);

  useEffect(() => {
    setWorkspace(null); setProblem('');
    if (!session || otp !== 'ok') return undefined;
    let cancelled = false;
    loadWorkspace(session)
      .then(data => { if (cancelled) return; if (data.user) setWorkspace(data); else setProblem('Akaun anda belum diberi akses. Hubungi admin Syria Care.'); })
      .catch(error => { if (!cancelled) setProblem(`Data tidak dapat dimuatkan: ${error.message}`); });
    return () => { cancelled = true; };
  }, [session, otp]);

  const screen = (title, text, action) => <main className="grid min-h-screen place-items-center bg-[#f4f8f9] p-6"><div className="card w-full max-w-md p-7 text-center"><img src="/syria-care-logo.png" alt="Syria Care" className="mx-auto h-auto w-[150px]" /><h1 className="mt-5 text-lg font-bold">{title}</h1><p className="mt-2 text-sm text-slate-500">{text}</p>{action}</div></main>;
  const loading = text => <main role="status" aria-live="polite" className="grid min-h-screen place-items-center bg-[#f4f8f9] p-6"><div className="flex flex-col items-center text-center"><img src="/syria-care-logo.png" alt="Syria Care" className="h-auto w-[170px]" /><span className="mt-7 h-8 w-8 animate-spin rounded-full border-[3px] border-teal-100 border-t-[#135d6f]" /><p className="mt-4 text-sm font-medium text-slate-600">{text}</p></div></main>;
  if (!supabaseConfigured) return screen('Sambungan belum ditetapkan', 'Tetapkan VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY, kemudian bina semula aplikasi.');
  if (session === undefined) return loading('Menyemak sesi log masuk...');
  if (!session) return <LoginPage variant={isPortalEntry(window.location.pathname, window.location.hostname) ? 'sponsor' : 'staff'} />;
  if (otp === undefined) return loading('Menyemak keselamatan log masuk...');
  if (otp === 'needed') return <OtpPage onVerified={() => setOtp('ok')} onLogout={() => logout()} />;
  if (problem) return screen('Tidak dapat meneruskan', problem, <button onClick={() => logout()} className="btn btn-primary mt-4">Log keluar</button>);
  if (!workspace) return <WorkspaceSkeleton label="Memuatkan rekod anak yatim, penaja dan bayaran" />;
  return <Workspace data={workspace} onLogout={() => logout()} />;
}

function Workspace({ data, onLogout }) {
  const session = data.user;
  const activeSponsorId = session.sponsorId || null;
  const role = session.role === 'sponsor' ? 'sponsor' : 'admin';
  // Initial page comes from the URL (refresh, bookmark, shared link), checked against the user's role.
  const access = { role: session.role === 'sponsor' ? 'sponsor' : 'admin', canManageStaff: canManageStaff(session) };
  const homePage = session.role === 'sponsor' ? 'myProfile' : 'dashboard';
  const [initial] = useState(() => {
    const route = routeFrom(window.location.pathname);
    if (route.page === 'orphanProfile') { const o = data.orphans.find(x => x.id === route.id); return o ? { page: 'orphanProfile', orphan: o } : { page: 'orphans' }; }
    if (route.page === 'sponsorProfile' && access.role === 'admin') { const sp = data.sponsors.find(x => x.id === route.id); return sp ? { page: 'sponsorProfile', sponsor: sp } : { page: 'sponsors' }; }
    return { page: canOpen(route.page, access) ? route.page : homePage };
  });
  const [page, setPage] = useState(initial.page);
  const [sidebar, setSidebar] = useState(false);
  const [sidebarCollapsed, toggleSidebar] = useSidebarCollapsed();
  const [orphans, setOrphans] = useState(data.orphans);
  const [sponsors, setSponsors] = useState(data.sponsors);
  const [staff, setStaff] = useState(data.staff);
  const currentUser = session;
  const [modal, setModal] = useState(null);
  const [selected, setSelected] = useState(initial.orphan || null);
  const [selectedSponsor, setSelectedSponsor] = useState(initial.sponsor || null);
  const [consentFocus, setConsentFocus] = useState('');

  // Keep the URL in step with the page so Back/Forward work. A first visit to an unknown or forbidden URL is replaced, not stacked.
  const firstSync = useRef(true);
  useEffect(() => {
    const path = pathFor(page, page === 'orphanProfile' ? selected?.id : page === 'sponsorProfile' ? selectedSponsor?.id : null);
    if (window.location.pathname !== path) {
      window.history[firstSync.current ? 'replaceState' : 'pushState']({}, '', path);
      if (!firstSync.current) window.scrollTo(0, 0);
    }
    firstSync.current = false;
  }, [page, selected?.id, selectedSponsor?.id]);

  // Back/Forward: restore the page (and the child or sponsor it showed) from the URL, and close any open dialog.
  const latest = useRef({ orphans: data.orphans, sponsors: data.sponsors });
  useEffect(() => {
    const onPop = () => {
      const route = routeFrom(window.location.pathname);
      setModal(null);
      if (route.page === 'orphanProfile') {
        const o = latest.current.orphans.find(x => x.id === route.id);
        if (o) { setSelected(o); setPage('orphanProfile'); } else setPage('orphans');
      } else if (route.page === 'sponsorProfile' && access.role === 'admin') {
        const sp = latest.current.sponsors.find(x => x.id === route.id);
        if (sp) { setSelectedSponsor(sp); setPage('sponsorProfile'); } else setPage('sponsors');
      } else setPage(canOpen(route.page, access) ? route.page : homePage);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [access.role, access.canManageStaff, homePage]); // eslint-disable-line react-hooks/exhaustive-deps
  const [toasts, setToasts] = useState([]);
  const [payments, setPayments] = useState(data.payments);
  const [ngos, setNgos] = useState(data.ngos || []);
  useEffect(() => { latest.current = { orphans, sponsors }; }, [orphans, sponsors]);
  const [ledgerCells, setLedgerCells] = useState(data.ledgerCells || []);
  const [reminderLog, setReminderLog] = useState(data.reminderLog || {});
  const [notes, setNotes] = useState(data.notes || []);
  const [renewals, setRenewals] = useState(data.renewals || []);
  const [reminderPreset, setReminderPreset] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    if (role !== 'admin') return undefined;
    const onKey = e => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') || e.target?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearchOpen(true); }
      else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey) { e.preventDefault(); setSearchOpen(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [role]);

  const handleLogout = () => { onLogout(); };
  const dismissToast = id => setToasts(current => current.filter(t => t.id !== id));
  const notify = text => { const id = `${Date.now()}-${Math.random()}`; setToasts(current => [...current, { id, text }].slice(-4)); setTimeout(() => dismissToast(id), 3800); };
  const userId = data.user.id;
  const sponsorsById = useMemo(() => new Map(sponsors.map(s => [s.id, s])), [sponsors]);
  const ngosById = useMemo(() => new Map(ngos.map(n => [n.id, n])), [ngos]);
  const fail = error => notify(`Tidak dapat disimpan: ${error.message}`);
  const nextCode = () => { const used = new Set(orphans.map(o => o.id)); let n = orphans.length + 1; while (used.has(`AY-${String(n).padStart(3, '0')}`)) n += 1; return `AY-${String(n).padStart(3, '0')}`; };
  // A saved DB row keeps what lives in other tables (ledger, reports, history, photo) from the previous UI object.
  const fromRow = (row, prev) => ({ ...mapOrphan(row, sponsorsById, [], ngosById), ledger: prev?.ledger || {}, lastPaymentDate: prev?.lastPaymentDate || '', update: prev?.update || '', reports: prev?.reports || [], received: prev?.received, history: prev?.history, image: prev?.image ?? row.photo_url ?? null });
  const putOrphan = next => setOrphans(current => current.some(o => o.dbId === next.dbId) ? current.map(o => o.dbId === next.dbId ? next : o) : [...current, next]);

  const saveOrphan = async (form, { message = 'Profil anak yatim berjaya disimpan.' } = {}) => {
    const prev = form.dbId ? orphans.find(o => o.dbId === form.dbId) : null;
    try {
      const row = await saveOrphanRecord(prev ? form : { ...form, id: String(form.id || '').trim() || nextCode() });
      let next = fromRow(row, prev);
      if (prev && typeof form.update === 'string' && form.update.trim() && form.update !== prev.update) {
        const row = await insertReportRecord({ orphan: next, content: form.update, userId });
        next = { ...next, update: form.update, reports: [mapReport(row), ...(prev.reports || [])] };
      }
      putOrphan(next);
      if (selected?.dbId === next.dbId) setSelected(next);
      setModal(null);
      notify(message);
      return next;
    } catch (error) { fail(error); return null; }
  };
  const assignSponsor = async (prev, form) => {
    const renewed = !!prev.sponsorId && prev.sponsorId === form.sponsorId && prev.endDate !== form.endDate;
    if (prev.sponsorId === form.sponsorId && !renewed) { setModal(null); return false; }
    const next = await saveOrphan(form, { message: form.sponsorId ? `Penaja untuk ${form.name} berjaya dikemas kini.` : `${form.name} kini tiada penaja.` });
    if (!next) return false;
    try {
      const row = await insertHistoryRecord({ orphan: next, previousSponsorId: prev.sponsorId || null, sponsorId: next.sponsorId || null, renewed, userId });
      if (row) { const withHistory = { ...next, history: [...(prev.history || []), mapHistory(row, next, sponsorsById)] }; putOrphan(withHistory); setSelected(withHistory); }
    } catch (error) { fail(error); }
    return true;
  };
  // The sponsor said "sambung": extend each child's sponsorship (recorded as 'diperbaharui' in the history), then close the answer.
  const renewChildren = async (request, plans) => {
    let done = 0;
    for (const plan of plans) {
      const orphan = orphans.find(o => o.id === plan.code && o.sponsorId === request.sponsorId);
      if (orphan && await assignSponsor(orphan, { ...orphan, startDate: plan.startDate, durationMonths: plan.durationMonths, endDate: plan.endDate })) done += 1;
    }
    if (done !== plans.length) throw new Error(`${done} daripada ${plans.length} anak dilanjutkan. Semak profil anak, kemudian cuba lagi.`);
    await finishRenewal(request);
    notify(`${done} tajaan dilanjutkan.`);
  };
  const finishRenewal = async request => {
    await markRenewalHandled(request.id, currentUser.name);
    setRenewals(current => current.map(r => (r.id === request.id ? { ...r, handledAt: new Date().toISOString(), handledName: currentUser.name } : r)));
  };
  // Stop a sponsorship: the child becomes unsponsored; when and why are kept on the history entry.
  const endSponsorship = async (orphan, { date, reason, note }) => {
    const next = await saveOrphan({ ...orphan, sponsorId: null, endDate: '' }, { message: `Tajaan ${orphan.name} dihentikan.` });
    if (!next) return false;
    try {
      const row = await insertHistoryRecord({ orphan: next, previousSponsorId: orphan.sponsorId, sponsorId: null, renewed: false, userId, end: { reason, date, note, originalEnd: orphan.endDate } });
      if (row) { const withHistory = { ...next, history: [...(orphan.history || []), mapHistory(row, next, sponsorsById)] }; putOrphan(withHistory); setSelected(withHistory); }
    } catch (error) { fail(error); }
    setConsents(orphan.id, list => list.map(c => (c.status === 'sent' ? { ...c, status: 'revoked' } : c)));
    return true;
  };
  const importOrphans = async (records, mode = 'merge') => {
    try {
      const rows = await upsertOrphanRecords(records);
      const byCode = new Map(orphans.map(o => [o.id, o]));
      setOrphans(current => { const merged = new Map(current.map(o => [o.dbId, o])); rows.forEach(row => merged.set(row.id, fromRow(row, byCode.get(row.external_id)))); return [...merged.values()]; });
      notify(`${rows.length} rekod CSV disimpan ke pangkalan data.${mode === 'replace' ? ' Rekod sedia ada yang tiada dalam CSV tidak dipadam.' : ''} Lajur bayaran bulanan dalam CSV tidak diimport.`);
    } catch (error) { fail(error); }
  };
  const setSponsorActive = async (sponsor, active) => {
    await setSponsorActiveRecord(sponsor.id, active);
    const next = { ...sponsor, active };
    setSponsors(current => current.map(s => s.id === sponsor.id ? next : s));
    if (selectedSponsor?.id === sponsor.id) setSelectedSponsor(next);
    notify(active ? `${sponsor.name} diaktifkan semula.` : `${sponsor.name} dinyahaktifkan.`);
  };
  const deleteSponsor = async sponsor => {
    await deleteSponsorRecord(sponsor.id);
    setSponsors(current => current.filter(s => s.id !== sponsor.id));
    setSelectedSponsor(null);
    setPage('sponsors');
    notify(`${sponsor.name} telah dipadam.`);
  };
  const saveSponsor = async form => {
    try {
      const row = await saveSponsorRecord(form);
      const next = { ...(sponsors.find(s => s.id === row.id) || { type: 'Individu' }), id: row.id, name: row.name, email: row.email || '', phone: row.phone || '', address: row.address || '', monthly: Number(row.monthly_amount) || 300, type: row.sponsor_type === 'group' ? 'Berkumpulan' : 'Individu' };
      setSponsors(current => current.some(s => s.id === next.id) ? current.map(s => s.id === next.id ? next : s) : [...current, next].sort((a, b) => a.name.localeCompare(b.name, 'ms')));
      if (selectedSponsor?.id === next.id) setSelectedSponsor(next);
      setModal(null);
      notify(form.id ? 'Maklumat penaja berjaya dikemas kini.' : 'Penaja baharu berjaya didaftarkan.');
    } catch (error) { fail(error); }
  };
  const addPayment = async (payment, { message } = {}) => {
    const orphan = orphans.find(o => o.id === payment.orphanId);
    try {
      const saved = await insertPaymentRecord(payment, orphan);
      const label = ledgerLabel(saved.month);
      setPayments(current => [...current, { ...saved, balance: Number(saved.amount), prepaid: false, dateKnown: true }]);
      setLedgerCells(current => [...current.filter(c => !(c.orphanId === saved.orphanId && c.sponsorId === saved.sponsorId && c.month === saved.month)), { orphanId: saved.orphanId, sponsorId: saved.sponsorId, month: saved.month, balance: Number(saved.amount), received: Number(saved.amount) }]);
      setOrphans(current => current.map(o => o.id === saved.orphanId ? { ...o, lastPaymentDate: saved.paidAt, ledger: label ? { ...o.ledger, [label]: Number(saved.amount) } : o.ledger, received: label ? { ...o.received, [label]: Number(saved.amount) } : o.received } : o));
      notify(message || `Bayaran RM ${saved.amount} berjaya direkodkan.`);
      return saved;
    } catch (error) { fail(error); return null; }
  };
  // Attach a proof to an existing payment: upload first, then point the payment at it (the file is removed again if that fails).
  const attachProof = async (paymentId, file) => {
    let path = '';
    try {
      path = await uploadProof(file);
      await attachProofToPayments([paymentId], path);
      setPayments(current => current.map(p => (p.id === paymentId ? { ...p, proofPath: path } : p)));
      notify('Bukti pembayaran dilampirkan.');
      return true;
    } catch (error) { if (path) removeProof(path); fail(error); return false; }
  };
  // Digital consent: a link per child. The plain token is shown once to the admin; only its hash is stored.
  const setConsents = (orphanId, change) => setOrphans(current => current.map(o => {
    if (o.id !== orphanId) return o;
    const consents = change(o.consents || []);
    return { ...o, consents, consent: consents.find(c => c.sponsorId === o.sponsorId) };
  }));
  const createConsent = async (orphan, sponsor) => {
    try {
      const created = await createConsentLink({ orphan, sponsor });
      const fresh = { requestId: created.id, sponsorId: sponsor.id, status: 'sent', expiresAt: created.expires_at, createdAt: new Date().toISOString(), signedAt: '', signerName: '' };
      // creating a link withdraws the child's other pending links (the database does the same)
      setConsents(orphan.id, list => [fresh, ...list.map(c => (c.status === 'sent' ? { ...c, status: 'revoked' } : c))]);
      return created;
    } catch (error) { fail(error); return null; }
  };
  const revokeConsent = async orphan => {
    try {
      await revokeConsentLink(orphan.consent.requestId);
      setConsents(orphan.id, list => list.map(c => (c.requestId === orphan.consent.requestId ? { ...c, status: 'revoked' } : c)));
      notify('Pautan dibatalkan.');
    } catch (error) { fail(error); }
  };
  const viewConsentPdf = async (orphan, consent = orphan.consent) => {
    try {
      const request = await fetchConsentRequest(consent.requestId);
      const snap = request.snapshot || {};
      const doc = { ...snap.orphan, image: orphan.image };
      const signature = { dataUrl: request.signature, name: request.signer_name, signedAt: request.signed_at };
      await openPdfInNewTab({ title: `Persetujuan ${orphan.name}`, filename: `Persetujuan-${orphan.scCode || orphan.id}.pdf`, makeUrl: () => previewProfilePDF(doc, snap.sponsor || {}, signature), download: () => downloadProfilePDF(doc, snap.sponsor || {}, signature) });
    } catch (error) { fail(error); }
  };
  const saveNgo = async form => {
    try {
      const row = await saveNgoRecord(form);
      const next = { id: row.id, code: row.code, name: row.name, fullName: row.full_name || '', country: row.country || '', contactPerson: row.contact_person || '', phone: row.phone || '', email: row.email || '', notes: row.notes || '', active: row.active !== false };
      setNgos(current => (current.some(n => n.id === next.id) ? current.map(n => (n.id === next.id ? next : n)) : [...current, next]).sort((a, b) => a.code.localeCompare(b.code, 'ms', { numeric: true })));
      setOrphans(current => current.map(o => (o.ngoId === next.id ? { ...o, ngo: next.name, ngoCode: next.code } : o)));
      notify(form.id ? `NGO ${next.name} berjaya dikemas kini.` : `NGO ${next.name} berjaya ditambah.`);
      return true;
    } catch (error) { fail(error); return false; }
  };
  const deleteNgo = async ngo => {
    try { await deleteNgoRecord(ngo); setNgos(current => current.filter(n => n.id !== ngo.id)); notify(`NGO ${ngo.name} dipadam.`); } catch (error) { fail(error); }
  };
  const addReport = async (orphan, content, files = []) => {
    try {
      const row = await insertReportRecord({ orphan, content, userId, files });
      const report = mapReport(row);
      const next = { ...orphan, update: report.content || orphan.update, reports: [report, ...(orphan.reports || [])] };
      putOrphan(next);
      if (selected?.dbId === next.dbId) setSelected(next);
      notify(files.length ? `Laporan perkembangan dengan ${files.length} gambar berjaya disimpan.` : 'Laporan perkembangan berjaya disimpan.');
      return true;
    } catch (error) { fail(error); return false; }
  };
  const markPaid = id => { const orphan = orphans.find(o => o.id === id); const sponsor = sponsors.find(s => s.id === orphan?.sponsorId); if (orphan && sponsor && !getMonthPayment(payments, id, TODAY)) addPayment(createPayment({ orphan, sponsor, month: TODAY, amount: orphan.monthlyAmount || sponsor.monthly, paidAt: TODAY, actor: currentUser.name }), { message: 'Bayaran bulan ini telah direkodkan.' }); };
  const addNote = async note => {
    try {
      const saved = await insertNoteRecord({ ...note, author: { id: currentUser.id, name: currentUser.name } });
      setNotes(current => [mapNote(saved), ...current]);
      notify(note.followUpOn ? 'Catatan dan susulan disimpan.' : 'Catatan disimpan.');
    } catch (error) { fail(error); throw error; }
  };
  const toggleNote = async (note, done) => {
    try {
      const saved = await setFollowUpDone(note.id, done);
      setNotes(current => current.map(n => (n.id === note.id ? mapNote(saved) : n)));
      notify(done ? 'Susulan ditandakan selesai.' : 'Susulan dibuka semula.');
    } catch (error) { fail(error); throw error; }
  };
  const markRemindedMany = async (groups, channel) => {
    const by = currentUser.name;
    try {
      const saved = await logRemindersBulk({ groups, channel, by });
      const now = new Date().toISOString();
      setReminderLog(current => ({ ...current, ...Object.fromEntries(groups.map(g => [g.sponsor.id, { at: saved[g.sponsor.id] || now, channel, by }])) }));
      notify(`${groups.length} penaja ditandakan sudah diingatkan.`);
    } catch (error) { fail(error); throw error; }
  };
  const sendRemindersApi = async groups => {
    const links = {};
    for (const g of groups) {
      let renewal = null; let pay = null;
      if (g.items.some(r => r.expiry && r.orphan.endDate)) { try { renewal = await ensureRenewalLink(g); } catch { renewal = null; } }
      try { pay = await ensurePayLink(g); } catch { pay = null; }
      links[g.sponsor.id] = { renewal, pay };
    }
    const result = await sendRemindersViaApi(groups, undefined, links);
    const ok = new Set((result.results || []).filter(r => r.ok).map(r => r.sponsorId));
    if (ok.size) setReminderLog(current => ({ ...current, ...Object.fromEntries([...ok].map(id => [id, { at: new Date().toISOString(), channel: 'whatsapp', by: currentUser.name }])) }));
    return result;
  };
  // Private link for the renewal answer page; kept for half an hour so a reopened dialog does not withdraw the link just sent.
  const renewalLinks = useRef(new Map());
  const ensureRenewalLink = async group => {
    const snapshot = renewalSnapshot(group);
    if (!snapshot.children.length) return null;
    const key = snapshot.children.map(c => c.code).join(',');
    const cached = renewalLinks.current.get(group.sponsor.id);
    if (cached && cached.key === key && Date.now() - cached.at < 30 * 60 * 1000) return cached.link;
    const created = await createRenewalRequest(group.sponsor.id, snapshot);
    const link = renewalLink(created.token, window.location.origin);
    renewalLinks.current.set(group.sponsor.id, { link, key, at: Date.now() });
    setRenewals(current => [mapRenewal({ id: created.id, sponsor_id: group.sponsor.id, status: 'sent', snapshot, expires_at: created.expires_at, created_at: new Date().toISOString() }), ...current.map(r => (r.sponsorId === group.sponsor.id && r.status === 'sent' ? { ...r, status: 'revoked' } : r))]);
    return link;
  };
  // Private pay link (30 days). Only offered while online payments are switched on, and only for sponsors who pay by hand.
  const payLinks = useRef(new Map());
  const makePayLink = async sponsor => {
    const created = await createPayLink(sponsor.id);
    const link = payLink(created.token, window.location.origin);
    payLinks.current.set(sponsor.id, { link, at: Date.now() });
    return link;
  };
  const ensurePayLink = async group => {
    if (!onlinePaymentsEnabled() || !group.items.some(r => (r.payment === 'due' || r.payment === 'overdue'))) return null;
    const cached = payLinks.current.get(group.sponsor.id);
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.link;
    const created = await createPayLink(group.sponsor.id);
    const link = payLink(created.token, window.location.origin);
    payLinks.current.set(group.sponsor.id, { link, at: Date.now() });
    return link;
  };
  const sendReminderEmails = async groups => {
    const emails = [];
    for (const g of groups) {
      let link = null;
      if (g.items.some(r => r.expiry && r.orphan.endDate)) { try { link = await ensureRenewalLink(g); } catch { link = null; } }
      let pay = null;
      try { pay = await ensurePayLink(g); } catch { pay = null; }
      const data = reminderEmailData(g, undefined, { ...(link ? { renewalLink: link } : {}), ...(pay ? { payLink: pay } : {}) });
      if (data.payments.length || data.contracts.length) emails.push({ kind: 'reminder', sponsorId: g.sponsor.id, data });
    }
    const result = await sendEmails(emails);
    const ok = new Set((result.results || []).filter(r => r.ok).map(r => r.sponsorId));
    if (ok.size) setReminderLog(current => ({ ...current, ...Object.fromEntries([...ok].map(id => [id, { at: new Date().toISOString(), channel: 'email', by: currentUser.name }])) }));
    return result;
  };
  const whatsappConsentLink = ({ sponsor, orphan, link, expiresAt }) => sendWhatsapp({ kind: 'consent', sponsorId: sponsor.id, data: { orphanName: orphan.name, link, expiresOn: String(expiresAt || '').slice(0, 10) || undefined } });
  const whatsappPayLink = ({ sponsor, link, purpose }) => sendWhatsapp({ kind: 'paylink', sponsorId: sponsor.id, data: { link, purpose } });
  const emailPayLink = ({ sponsor, link, purpose }) => sendEmails([{ kind: 'paylink', sponsorId: sponsor.id, data: { link, purpose } }]);
  const emailConsentLink = ({ sponsor, orphan, link, expiresAt }) => sendEmails([{ kind: 'consent', sponsorId: sponsor.id, data: { orphanName: orphan.name, orphanCode: orphan.id, link, expiresOn: String(expiresAt || '').slice(0, 10) || undefined } }]);
  const sendReminder = async (group, channel) => {
    const by = currentUser.name;
    setReminderLog(current => ({ ...current, [group.sponsor.id]: { at: new Date().toISOString(), channel, by } }));
    try {
      const at = await logReminder({ sponsor: group.sponsor, items: group.items, channel, by });
      setReminderLog(current => ({ ...current, [group.sponsor.id]: { at: at || new Date().toISOString(), channel, by } }));
      notify(`Peringatan ${channel === 'email' ? 'emel' : 'WhatsApp'} untuk ${group.sponsor.name} direkod.`);
    } catch (error) { fail(error); }
  };
  const titles = { dashboard: 'Papan Pemuka', orphans: role === 'admin' ? 'Anak Yatim' : 'Anak Tajaan Saya', sponsors: 'Penaja', reminders: 'Peringatan Bayaran', consents: 'Surat Persetujuan', staff: 'Pasukan Syria Care', payments: 'Bayaran Bulanan', annualReport: 'Laporan Tahunan', analytics: 'Analisis Masterlist', ngos: 'Rakan NGO', updates: 'Laporan Perkembangan', orphanProfile: 'Profil Anak Yatim', sponsorProfile: 'Profil Penaja', myProfile: 'Profil Saya', myPayments: 'Sejarah Transaksi', activityLog: 'Log Aktiviti', messageTemplates: 'Ayat Notifikasi' };
  const saveStaff = async form => {
    if (!staff.some(member => member.id === form.id)) {
      try {
        const result = await inviteStaff(form);
        setStaff(current => [...current, { id: result.user_id, name: form.name.trim(), email: form.email.trim().toLowerCase(), role: form.role, active: true, accepted: false }]);
        setModal(null); notify(`Jemputan dihantar kepada ${form.email.trim()}.`);
      } catch (error) { fail(error); }
      return;
    }
    try { await updateStaffRecord(form); setStaff(current => current.map(member => member.id === form.id ? { ...member, ...form } : member)); setModal(null); notify('Maklumat staf berjaya dikemas kini.'); } catch (error) { fail(error); }
  };
  const resendStaff = async member => {
    try { await resendStaffInvite(member.id); notify(member.accepted === false ? `Jemputan dihantar semula kepada ${member.email}.` : `Pautan set semula kata laluan dihantar kepada ${member.email}.`); } catch (error) { fail(error); }
  };
  useEffect(() => {
    if (page !== 'staff' || !canManageStaff(currentUser)) return undefined;
    let alive = true;
    loadStaffStatus().then(status => { if (alive) setStaff(current => current.map(m => status[m.id] ? { ...m, email: status[m.id].email, accepted: status[m.id].accepted } : m)); }).catch(() => {});
    return () => { alive = false; };
  }, [page, currentUser]);
  const reminderTotal = getReminders(orphans, sponsors).length;
  return <div className="min-h-screen bg-white"><Sidebar page={page} setPage={setPage} role={role} onLogout={handleLogout} collapsed={sidebarCollapsed} onToggle={toggleSidebar} open={sidebar} close={() => setSidebar(false)} reminderCount={reminderTotal} canManage={canManageStaff(currentUser)} userName={currentUser.name} sponsorName={sponsors.find(s => s.id === activeSponsorId)?.name} /><div className="transition-[padding] duration-200 motion-reduce:transition-none md:pl-[var(--sidebar-pad)]" style={{ '--sidebar-pad': `${(sidebarCollapsed ? SIDEBAR_WIDTH.collapsed : SIDEBAR_WIDTH.expanded) + 24}px` }}><header className="sticky top-0 z-20 flex h-[68px] items-center border-b border-slate-100 bg-white/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8"><button className="mr-3 rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden" onClick={() => setSidebar(true)} aria-label="Buka menu"><Menu size={21} /></button><div className="flex items-center gap-2 text-xs text-slate-400"><span className="hidden sm:inline">Syria Care</span><span className="hidden sm:inline">/</span><span className="font-semibold text-slate-700">{titles[page]}</span></div><div className="ml-auto flex items-center gap-2"><span className="hidden sm:inline text-xs text-slate-500">{currentUser?.name}</span><button onClick={handleLogout} className="mr-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-500 hover:bg-slate-50 flex items-center gap-1"><LogOut size={14} />Log Keluar</button>{role === 'admin' && <button type="button" onClick={() => setSearchOpen(true)} aria-label="Cari (Ctrl+K)" title="Cari penaja atau anak yatim (Ctrl+K)" className="mr-1 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-400 hover:bg-slate-50"><Search size={14} /><span className="hidden sm:inline">Cari</span><kbd className="hidden rounded border border-slate-200 px-1.5 py-0.5 font-sans text-[10px] text-slate-400 md:inline">Ctrl K</kbd></button>}{role === 'admin' && <button onClick={() => setPage('reminders')} className="relative rounded-full p-2 text-slate-400 hover:bg-slate-50" aria-label={`Peringatan bayaran (${reminderTotal})`} title="Peringatan bayaran"><Bell size={19} />{reminderTotal > 0 && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#135d6f]" />}</button>}<div className="grid h-8 w-8 place-items-center rounded-full bg-[#135d6f] text-[11px] font-bold text-white">{(currentUser?.name || (role === 'admin' ? 'Admin' : 'Penaja')).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</div></div></header><main className="mx-auto max-w-[1440px] p-4 sm:p-6 2xl:p-8">{page === 'dashboard' && <Dashboard orphans={orphans} sponsors={sponsors} payments={payments} notes={notes} renewals={renewals} onlinePayments={data.onlinePayments || []} reminderLog={reminderLog} me={{ id: currentUser.id, name: currentUser.name }} onOpenSponsor={sp => { setSelectedSponsor(sp); setPage('sponsorProfile'); }} onOpenReminders={preset => { setReminderPreset(preset || null); setPage('reminders'); }} sponsorId={activeSponsorId} role={role} setPage={setPage} selectOrphan={o => { setSelected(o); setPage('orphanProfile'); }} />}{page === 'orphans' && <Orphans orphans={orphans} sponsors={sponsors} sponsorId={activeSponsorId} role={role} onImport={importOrphans} onNotify={notify} onAdd={() => setModal('add-orphan')} onEdit={o => { setSelected(o); setPage('orphanProfile'); }} onAssign={o => setModal({ ...o, focusSponsor: true })} selectOrphan={o => { setSelected(o); setPage('orphanProfile'); }} />}{page === 'payments' && <Payments orphans={orphans} sponsors={sponsors} payments={payments} onNotify={notify} actor={currentUser.name} onAdd={payment => addPayment(payment)} />}{page === 'analytics' && role === 'admin' && <MasterlistDashboard orphans={orphans} payments={payments} monthlyCounts={data.monthlyCounts || []} onNotify={notify} onSelectOrphan={o => { setSelected(o); setPage('orphanProfile'); }} />}{page === 'ngos' && role === 'admin' && <NgoList ngos={ngos} orphans={orphans} canEdit={session.staffRole === 'admin'} onSave={saveNgo} onDelete={deleteNgo} />}{page === 'sponsors' && <SponsorList sponsors={sponsors} orphans={orphans} notes={notes} onNotify={notify} onAdd={() => setModal('add-sponsor')} onEdit={s => setModal({ editSponsor: s })} onHistory={s => { setSelectedSponsor(s); setPage('sponsorProfile'); }} />}{page === 'reminders' && <Reminders onPayLink={ensurePayLink} onRenewalLink={ensureRenewalLink} renewals={renewals} onSendEmail={sendReminderEmails} emailEnabled={emailApiEnabled()} onOpenSponsor={sp => { setSelectedSponsor(sp); setPage('sponsorProfile'); }} preset={reminderPreset} onPresetUsed={() => setReminderPreset(null)} orphans={orphans} sponsors={sponsors} payments={payments} reminderLog={reminderLog} onMarkMany={markRemindedMany} onSendApi={sendRemindersApi} apiEnabled={whatsappApiEnabled()} onPay={markPaid} onSent={sendReminder} />}{page === 'consents' && <ConsentCenter onEmail={emailConsentLink} emailEnabled={emailApiEnabled()} onWhatsapp={whatsappConsentLink} whatsappEnabled={whatsappApiEnabled()} orphans={orphans} sponsors={sponsors} focusId={consentFocus} onCreate={createConsent} onRevoke={revokeConsent} onViewPdf={viewConsentPdf} />}{page === 'messageTemplates' && canManageStaff(currentUser) && <MessageTemplates canEdit={session.staffRole === 'admin'} onNotify={notify} />}{page === 'activityLog' && canManageStaff(currentUser) && <ActivityLog staff={staff} onNotify={notify} />}{page === 'staff' && canManageStaff(currentUser) && <StaffCenter staffList={staff} currentUser={currentUser} onResend={resendStaff} onRemove={async s => { try { await removeStaff(s.id); setStaff(current => current.filter(u => u.id !== s.id)); notify(`${s.name} telah dipadam daripada pasukan.`); } catch (error) { fail(error); } }} onAdd={() => setModal('add-staff')} onEdit={s => setModal({ editStaff: s })} onToggle={async s => { try { await updateStaffRecord({ ...s, active: !s.active }); setStaff(current => current.map(user => user.id === s.id ? { ...user, active: !user.active } : user)); notify(`Akaun ${s.name} ${s.active ? 'dinyahaktifkan' : 'diaktifkan'}.`); } catch (error) { fail(error); } }} />}{page === 'orphanProfile' && selected && <OrphanProfilePage key={selected.id} orphan={selected} sponsors={sponsors} role={role} onSponsor={sp => { setSelectedSponsor(sp); setPage('sponsorProfile'); }} onBack={() => setPage('orphans')} onEdit={o => setModal(o)} onAssign={o => setModal({ ...o, focusSponsor: true })} onEnd={o => setModal({ endSponsorship: o })} onConsent={o => { setConsentFocus(o.scCode || o.id); setPage('consents'); }} onAddReport={addReport} />}{page === 'myPayments' && role === 'sponsor' && <SponsorPaymentsPage onNotify={notify} ledgerCells={ledgerCells} sponsor={sponsors.find(s => s.id === activeSponsorId)} orphans={orphans} payments={payments} />}{page === 'myProfile' && role === 'sponsor' && <div className="space-y-5"><PayOnline /><SponsorProfilePage onNotify={notify} ledgerCells={ledgerCells} self sponsor={sponsors.find(s => s.id === activeSponsorId)} orphans={orphans} payments={payments} onBack={() => setPage('dashboard')} onEdit={s => setModal({ selfSponsor: s })} onOrphan={o => { setSelected(o); setPage('orphanProfile'); }} /></div>}{page === 'sponsorProfile' && selectedSponsor && <SponsorProfilePage onNotify={notify} onPayLink={makePayLink} onWhatsapp={whatsappPayLink} whatsappEnabled={whatsappApiEnabled()} onEmail={emailPayLink} emailEnabled={emailApiEnabled()} renewals={renewals.filter(r => r.sponsorId === selectedSponsor.id)} onRenew={renewChildren} onRenewalHandled={async request => { await finishRenewal(request); notify('Jawapan ditandakan selesai.'); }} notes={notes.filter(n => n.sponsorId === selectedSponsor.id)} me={{ id: currentUser.id, name: currentUser.name }} staff={staff} canWrite={currentUser.role !== 'viewer'} onAddNote={addNote} onToggleNote={toggleNote} actors={new Map(staff.map(m => [m.id, m.name]))} canDelete={session.staffRole === 'admin'} onSetActive={setSponsorActive} onDelete={deleteSponsor} ledgerCells={ledgerCells} sponsor={selectedSponsor} orphans={orphans} payments={payments} onAddPayment={payment => addPayment(payment, { message: `Bayaran RM ${payment.amount} berjaya direkodkan pada profil penaja.` })} onAttachProof={attachProof} actor={currentUser.name} onBack={() => setPage('sponsors')} onEdit={s => setModal({ editSponsor: s })} onOrphan={o => { setSelected(o); setPage('orphanProfile'); }} />}{page === 'annualReport' && <AnnualReport orphans={orphans} />}{page === 'updates' && <Updates orphans={orphans} sponsorId={activeSponsorId} role={role} onEdit={o => { setSelected(o); setPage('orphanProfile'); }} />}</main></div>
    {role === 'admin' && <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} sponsors={sponsors} orphans={orphans} onOpenSponsor={sp => { setSelectedSponsor(sp); setPage('sponsorProfile'); }} onOpenOrphan={o => { setSelected(o); setPage('orphanProfile'); }} />}
    {(modal === 'add-orphan' || (modal?.name && !modal.focusSponsor)) && <Modal title={modal === 'add-orphan' ? 'Tambah Anak Yatim' : modal.focusSponsor ? 'Tetapkan Penaja' : 'Kemas Kini Profil'} subtitle={modal.focusSponsor ? `Pilih penaja untuk ${modal.name}.` : 'Lengkapkan maklumat profil dan tempoh tajaan.'} onClose={() => setModal(null)}><OrphanForm orphan={modal === 'add-orphan' ? null : modal} sponsors={sponsors} ngos={ngos} focusSponsor={modal.focusSponsor} onSave={saveOrphan} onClose={() => setModal(null)} /></Modal>}
    {modal?.focusSponsor && <Modal title="Tetapkan Penaja" subtitle={`Padankan ${modal.name} dengan penaja.`} onClose={() => setModal(null)}><SponsorAssignForm orphan={modal} sponsors={sponsors} onSave={form => assignSponsor(modal, form)} onClose={() => { setModal(null); }} /></Modal>}
    {modal?.endSponsorship && <Modal title="Henti Tajaan" subtitle="Rekod tarikh dan sebab tajaan dihentikan." onClose={() => setModal(null)}><EndSponsorshipForm orphan={modal.endSponsorship} sponsorName={sponsorsById.get(modal.endSponsorship.sponsorId)?.name} onSave={data => endSponsorship(modal.endSponsorship, data)} onClose={() => setModal(null)} /></Modal>}{modal === 'add-sponsor' && <Modal title="Tambah Penaja" subtitle="Daftar penaja individu atau organisasi baharu." onClose={() => setModal(null)}><SponsorForm onSave={saveSponsor} onClose={() => setModal(null)} /></Modal>}
    {modal?.editSponsor && <Modal title="Kemas Kini Maklumat Penaja" subtitle="Kemas kini maklumat hubungan dan komitmen bulanan." onClose={() => setModal(null)}><SponsorForm sponsor={modal.editSponsor} onSave={saveSponsor} onClose={() => setModal(null)} /></Modal>}
    {modal?.editUpdate && <Modal title="Kemas Kini Perkembangan" subtitle={`Kemas kini laporan untuk ${modal.editUpdate.name}.`} onClose={() => setModal(null)}><UpdateForm orphan={modal.editUpdate} onSave={saveOrphan} onClose={() => setModal(null)} /></Modal>}
    {modal === 'add-staff' && <Modal title="Tambah Staf Syria Care" subtitle="Cipta akses staf baharu dan tetapkan peranan." onClose={() => setModal(null)}><StaffForm staffList={staff} onSave={saveStaff} onClose={() => setModal(null)} /></Modal>}{modal?.editStaff && <Modal title="Kemas Kini Akses Staf" subtitle={`Kemas kini akses untuk ${modal.editStaff.name}.`} onClose={() => setModal(null)}><StaffForm staff={modal.editStaff} staffList={staff} onSave={saveStaff} onClose={() => setModal(null)} /></Modal>}{modal?.selfSponsor && <Modal title="Kemas Kini Profil Saya" subtitle="Kemas kini maklumat hubungan anda." onClose={() => setModal(null)}><SponsorForm sponsor={modal.selfSponsor} self onSave={saveSponsor} onClose={() => setModal(null)} /></Modal>}
    <ToastStack toasts={toasts} onDismiss={dismissToast} />
  </div>;
}
