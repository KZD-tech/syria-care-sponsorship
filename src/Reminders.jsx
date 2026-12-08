import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Mail, MessageCircle, Search, Send, X } from 'lucide-react';
import { buildReminderGroups, reminderSubject, sponsorReminderMessage } from './reminders';
import { emailLink, formatPhone, normalizePhone, whatsappLink } from './whatsapp';
import { paginate } from './masterlistStats';
import { monthLabel } from './payments';
import { TODAY } from './domain';
import Pagination from './ui/Pagination.jsx';
import PageSizeSelect from './ui/PageSizeSelect.jsx';
import EmailComposer from './EmailComposer.jsx';
import { latestRenewal, renewalState } from './renewal';
import { usePersistentState } from './usePersistentState';
import SegmentedControl from './ui/SegmentedControl.jsx';

const shortDate = d => (d ? new Date(d.length > 10 ? d : `${d}T00:00:00`).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const rm = n => `RM ${Number(n || 0).toLocaleString('ms-MY')}`;
const PAGE_SIZES = [15, 50, 100, 500]; // sponsors per page; the first is the default
const MIN_PAGE = PAGE_SIZES[0];

/** Payment reminders, one row per sponsor. "WhatsApp" opens WhatsApp with the number and a ready message; the admin presses Send. */
const KINDS = [{ value: 'all', label: 'Semua' }, { value: 'payment', label: 'Bayaran' }, { value: 'contract', label: 'Kontrak hampir tamat' }];
const PAY_STATES = [{ value: 'unpaid', label: 'Belum bayar' }, { value: 'paid', label: 'Sudah bayar' }, { value: 'any', label: 'Semua status' }];
const UNPAID = new Set(['due', 'overdue']);

/** Keep only the items a filter asks for, and recompute what the sponsor row shows. */
function narrow(group, keep, kind = 'all') {
  // "Kontrak hampir tamat" is a renewal-only reminder and "Bayaran" a payment-only one: the other part is left out of the message and the email too.
  const mask = r => (kind === 'contract' ? { ...r, payment: r.payment === 'paid' ? 'paid' : 'none' } : kind === 'payment' ? { ...r, expiry: false, ended: false } : r);
  const items = group.items.filter(keep).map(mask);
  if (!items.length) return null;
  return { ...group, items, overdue: items.some(r => r.payment === 'overdue'), due: items.some(r => r.payment === 'due'), expiry: items.some(r => r.expiry), paid: items.some(r => r.payment === 'paid'),
    total: items.filter(r => UNPAID.has(r.payment)).reduce((sum, r) => sum + Number(r.amount || 0), 0) };
}
const actionable = g => g.items.some(r => UNPAID.has(r.payment) || r.expiry);

export default function Reminders({ orphans, sponsors, payments = [], reminderLog = {}, onPay, onSent, onMarkMany, onSendApi, onSendEmail, onRenewalLink, onPayLink, renewals = [], emailEnabled = false, onOpenSponsor, apiEnabled = false, preset = null, onPresetUsed, today = TODAY }) {
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [kind, setKind] = useState(preset?.kind || 'all');
  const [payState, setPayState] = useState(preset?.payState || 'unpaid');
  const [filter, setFilter] = useState(preset?.pending ? 'pending' : 'all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState({ key: '', n: 1 });
  const [pageSize, setPageSize] = usePersistentState('reminders.pageSize', MIN_PAGE);
  const [compose, setCompose] = useState(null);
  const [opening, setOpening] = useState('');
  // A reminder that asks about renewal carries a private link the sponsor answers through; it is made as the message is prepared.
  const openCompose = async (group, channel) => {
    let renewalLink = '';
    let payLink = '';
    const wantsRenewal = channel === 'whatsapp' && onRenewalLink && group.items.some(r => r.expiry);
    const wantsPay = channel === 'whatsapp' && onPayLink && group.items.some(r => r.payment === 'due' || r.payment === 'overdue');
    if (wantsRenewal || wantsPay) {
      setOpening(group.sponsor.id);
      if (wantsRenewal) { try { renewalLink = (await onRenewalLink(group)) || ''; } catch { /* fall back to asking for SETUJU or TIDAK */ } }
      if (wantsPay) { try { payLink = (await onPayLink(group)) || ''; } catch { /* message goes without a pay link */ } }
      setOpening('');
    }
    setCompose({ group, channel, renewalLink, payLink });
  };
  const [bulk, setBulk] = useState(null);
  useEffect(() => { if (preset) onPresetUsed?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [selected, setSelected] = useState(() => new Set());
  const [markDialog, setMarkDialog] = useState(false);
  const [apiResult, setApiResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const chosenMonth = /^\d{4}-\d{2}$/.test(month) && month <= thisMonth ? month : thisMonth;
  const base = useMemo(() => buildReminderGroups({ orphans, sponsors, payments, month: chosenMonth, today }), [orphans, sponsors, payments, chosenMonth, today]);
  const remindedThisMonth = g => String(reminderLog[g.sponsor.id]?.at || '').slice(0, 7) === thisMonth;

  const payMatch = r => (payState === 'any' ? r.payment !== 'none' : payState === 'paid' ? r.payment === 'paid' : UNPAID.has(r.payment));
  const keep = r => (kind === 'contract' ? r.expiry : kind === 'payment' ? payMatch(r) : payMatch(r) || r.expiry);
  const groups = useMemo(() => base.map(g => narrow(g, keep, kind)).filter(Boolean), [base, kind, payState]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = {
    due: base.reduce((n, g) => n + g.items.filter(r => r.payment === 'due').length, 0),
    overdue: base.reduce((n, g) => n + g.items.filter(r => r.payment === 'overdue').length, 0),
    expiry: base.reduce((n, g) => n + g.items.filter(r => r.expiry).length, 0),
    pending: groups.filter(g => actionable(g) && !remindedThisMonth(g)).length,
  };
  const q = query.trim().toLowerCase();
  const visible = groups.filter(g => (filter === 'all' || (filter === 'pending') === !remindedThisMonth(g))
    && (!q || `${g.sponsor.name} ${g.sponsor.phone || ''} ${g.items.map(r => `${r.orphan.name} ${r.orphan.id}`).join(' ')}`.toLowerCase().includes(q)));
  const key = `${filter}|${q}|${chosenMonth}|${kind}|${payState}|${pageSize}`;
  const view = paginate(visible, page.key === key ? page.n : 1, pageSize);
  const queue = visible.filter(g => actionable(g) && normalizePhone(g.sponsor.phone));
  const selectable = visible.filter(actionable);
  const chosen = selectable.filter(g => selected.has(g.sponsor.id));
  const allChosen = selectable.length > 0 && chosen.length === selectable.length;
  const toggle = id => setSelected(cur => { const next = new Set(cur); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const toggleAll = () => setSelected(allChosen ? new Set() : new Set(selectable.map(g => g.sponsor.id)));
  const markMany = async channel => { setBusy(true); try { await onMarkMany?.(chosen, channel); setSelected(new Set()); setMarkDialog(false); } finally { setBusy(false); } };
  const sendEmailBulk = async () => { setBusy(true); try { setApiResult({ ...(await onSendEmail?.(chosen)), channel: 'email' }); } catch (error) { setApiResult({ error: error.message, channel: 'email' }); } finally { setBusy(false); } };
  const sendApi = async () => { setBusy(true); try { setApiResult(await onSendApi?.(chosen)); } catch (error) { setApiResult({ error: error.message }); } finally { setBusy(false); } };
  const tiles = [
    { label: 'Perlu dibayar', value: counts.due, tone: 'text-amber-600 bg-amber-50' },
    { label: 'Tertunggak', value: counts.overdue, tone: 'text-rose-600 bg-rose-50' },
    { label: 'Kontrak hampir tamat (60 hari)', value: counts.expiry, tone: 'text-teal-600 bg-teal-50' },
    { label: 'Penaja belum diingatkan bulan ini', value: counts.pending, tone: 'text-slate-600 bg-slate-100' },
  ];

  return <div className="fade-in space-y-5">
    <div><p className="eyebrow mb-2 text-teal-600">Tindakan pentadbir</p><h1 className="text-2xl font-bold sm:text-[28px]">Peringatan Bayaran</h1><p className="mt-1.5 text-sm text-slate-500">Hantar peringatan bayaran dan sambungan kontrak kepada penaja melalui WhatsApp atau emel.</p></div>
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Ringkasan peringatan">{tiles.map(c => <span key={c.label} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1.5 pl-1.5 pr-3.5 text-xs text-slate-600"><span className={`grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[11px] font-bold ${c.tone}`}>{c.value}</span>{c.label}</span>)}</div>
    <details className="group rounded-xl border border-teal-100 bg-teal-50/60 text-xs leading-relaxed text-teal-800"><summary className="cursor-pointer select-none px-4 py-2.5 font-semibold marker:text-teal-500">Cara menghantar peringatan</summary><div className="px-4 pb-3.5">Tekan <strong>WhatsApp</strong>, semak mesej, kemudian tekan <strong>Buka WhatsApp</strong>. WhatsApp akan dibuka dengan nombor dan mesej penaja; tekan <strong>Hantar</strong> di sana. Satu mesej merangkumi semua anak tajaan penaja itu. Sistem merekod tarikh peringatan supaya penaja tidak diingatkan dua kali. Untuk ramai penaja, pilih beberapa penaja dan guna <strong>Ingatkan satu demi satu</strong>.</div></details>

    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3 border-b border-slate-100 px-5 pb-4 pt-5">
        <label className="text-xs font-semibold text-slate-500">Bulan<input aria-label="Bulan peringatan" type="month" max={thisMonth} value={chosenMonth} onChange={e => setMonth(e.target.value || thisMonth)} className="input mt-1 !w-auto !py-2 text-xs" /></label>
        <div><p className="mb-1 text-xs font-semibold text-slate-500">Jenis peringatan</p><SegmentedControl label="Jenis peringatan" value={kind} onValueChange={setKind} options={KINDS} /></div>
        {kind !== 'contract' && <div><p className="mb-1 text-xs font-semibold text-slate-500">Status bayaran</p><SegmentedControl label="Status bayaran" value={payState} onValueChange={setPayState} options={PAY_STATES} /></div>}
        <button type="button" disabled={!queue.length} onClick={() => setBulk({ skipReminded: true })} className="btn btn-primary ml-auto text-xs disabled:opacity-40" title={queue.length ? 'Hantar kepada semua penaja dalam senarai satu demi satu' : 'Tiada penaja dengan nombor WhatsApp sah untuk diingatkan'}><Send size={15} />Ingatkan semua ({queue.length})</button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
        <div><h2 className="text-base font-bold">Penaja untuk diingatkan</h2><p className="mt-1 text-xs text-slate-400">{groups.length} penaja · {groups.reduce((n, g) => n + g.items.length, 0)} perkara · {monthLabel(chosenMonth)}</p></div>
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl label="Tapis peringatan" value={filter} onValueChange={setFilter} options={[{ value: 'all', label: 'Semua' }, { value: 'pending', label: 'Belum diingatkan' }, { value: 'sent', label: 'Sudah diingatkan' }]} />
          <div className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Cari peringatan" className="input w-56 !pl-9" placeholder="Cari penaja atau anak..." value={query} onChange={e => setQuery(e.target.value)} /></div>
        </div>
      </div>
      {selectable.length > 0 && <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" aria-label="Pilih semua penaja" checked={allChosen} onChange={toggleAll} className="h-4 w-4 accent-[#135d6f]" />Pilih semua ({selectable.length})</label>
        {chosen.length > 0 && <>
          <span className="text-xs font-semibold text-[#135d6f]" role="status">{chosen.length} penaja dipilih</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button type="button" disabled={!apiEnabled || busy} onClick={sendApi} title={apiEnabled ? 'Hantar templat WhatsApp kepada penaja yang dipilih' : 'API WhatsApp belum disambungkan'} className="btn btn-primary !px-3 !py-2 text-xs disabled:opacity-40"><Send size={14} />Hantar melalui API WhatsApp</button>
            <button type="button" disabled={!emailEnabled || busy} onClick={sendEmailBulk} title={emailEnabled ? 'Hantar emel berjenama kepada penaja yang dipilih' : 'Penghantaran emel belum disambungkan'} className="btn btn-light !px-3 !py-2 text-xs disabled:opacity-40"><Mail size={14} />Hantar emel berjenama</button>
            <button type="button" onClick={() => setBulk({ skipReminded: false, only: chosen })} className="btn btn-light !px-3 !py-2 text-xs"><MessageCircle size={14} />Ingatkan satu demi satu</button>
            <button type="button" onClick={() => setMarkDialog(true)} className="btn btn-light !px-3 !py-2 text-xs"><Check size={14} />Tandakan sudah diingatkan</button>
            <button type="button" onClick={() => setSelected(new Set())} className="text-xs font-semibold text-slate-400 hover:text-slate-600">Kosongkan</button>
          </div>
        </>}
      </div>}
      <div className="divide-y divide-slate-100">{view.rows.map(g => {
        const phone = normalizePhone(g.sponsor.phone);
        const last = reminderLog[g.sponsor.id];
        const sentNow = remindedThisMonth(g);
        return <div key={g.sponsor.id} className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start">
          {actionable(g) ? <input type="checkbox" aria-label={`Pilih ${g.sponsor.name}`} checked={selected.has(g.sponsor.id)} onChange={() => toggle(g.sponsor.id)} className="mt-1 h-4 w-4 shrink-0 accent-[#135d6f]" /> : <span className="hidden w-4 shrink-0 lg:block" />}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">{onOpenSponsor ? <button type="button" onClick={() => onOpenSponsor(g.sponsor)} title="Buka profil penaja" className="text-left text-sm font-semibold text-slate-800 underline-offset-2 hover:text-[#135d6f] hover:underline">{g.sponsor.name}</button> : <p className="text-sm font-semibold">{g.sponsor.name}</p>}
              {g.overdue && <span className="status bg-rose-50 text-rose-600">Tertunggak</span>}{g.due && <span className="status status-expiring">Perlu dibayar</span>}{g.expiry && <span className="status bg-teal-50 text-teal-600">Hampir tamat</span>}{(() => { const r = latestRenewal(renewals, g.sponsor.id); const st = r && renewalState(r); return st === 'agreed' ? <span className="status bg-emerald-50 text-emerald-700">Menjawab: sambung</span> : st === 'declined' ? <span className="status bg-slate-100 text-slate-700">Menjawab: tidak</span> : st === 'sent' ? <span className="status bg-violet-50 text-violet-700">Menunggu jawapan</span> : null; })()}{g.paid && !g.due && !g.overdue && <span className="status status-active">Sudah bayar</span>}</div>
            <p className="mt-1 text-xs text-slate-500">{phone ? formatPhone(phone) : <span className="text-amber-600">Tiada nombor WhatsApp sah{g.sponsor.phone ? ` (${g.sponsor.phone})` : ''}</span>}{g.sponsor.email ? ` · ${g.sponsor.email}` : ''}</p>
            <ul className="mt-2 space-y-1">{g.items.map(r => <li key={r.orphan.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
              <span className="font-medium text-slate-700">{r.orphan.name}</span><span className="text-slate-400">{r.orphan.id}</span>
              {r.autoDebit && <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">{String(r.orphan.typeOfPayment).toUpperCase() === 'SI' ? 'Arahan Tetap (SI)' : 'AutoInfaq'}</span>}{(r.payment === 'due' || r.payment === 'overdue') && <span>· {rm(r.amount)}/bulan</span>}{r.payment === 'paid' && <span className="text-emerald-700">· sudah dibayar</span>}
              {r.expiry && <span className={r.ended ? 'font-semibold text-rose-600' : 'text-teal-700'}>· {r.ended ? 'telah tamat' : 'tamat'} {shortDate(r.orphan.endDate)}</span>}
              {(r.payment === 'due' || r.payment === 'overdue') && <button onClick={() => onPay(r.orphan.id)} className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"><Check size={12} className="mr-0.5 inline" />Tandakan dibayar</button>}
            </li>)}</ul>
            <p className={`mt-2 text-[11px] ${sentNow ? 'text-emerald-700' : 'text-slate-400'}`}>{last ? `${sentNow ? '✓ ' : ''}Diingatkan ${shortDate(last.at)} melalui ${last.channel === 'email' ? 'emel' : 'WhatsApp'}${last.by ? ` oleh ${last.by}` : ''}` : 'Belum pernah diingatkan'}</p>
          </div>
          {actionable(g) && <div className="flex shrink-0 flex-wrap gap-2">
            <button onClick={() => openCompose(g, 'whatsapp')} disabled={!phone || opening === g.sponsor.id} title={phone ? 'Sediakan mesej WhatsApp' : 'Kemas kini nombor telefon penaja dahulu'} className={`btn !px-3 !py-2 text-xs ${sentNow ? 'btn-light' : 'btn-primary'} disabled:opacity-40`}><MessageCircle size={14} />WhatsApp</button>
            {g.sponsor.email && <button onClick={() => openCompose(g, 'email')} className="btn btn-light !px-3 !py-2 text-xs"><Mail size={14} />Emel</button>}
          </div>}
        </div>;
      })}</div>
      {!visible.length && <div className="p-12 text-center"><Check className="mx-auto text-emerald-500" /><p className="mt-3 text-sm font-semibold">{base.length ? 'Tiada penaja untuk penapis ini' : 'Tiada peringatan untuk bulan ini'}</p></div>}
      {visible.length > MIN_PAGE && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3"><p className="text-[11px] text-slate-400">Menunjukkan {view.from}–{view.to} daripada {visible.length} penaja</p><div className="flex flex-wrap items-center gap-4"><PageSizeSelect value={pageSize} onChange={setPageSize} sizes={PAGE_SIZES} label="Bilangan penaja sehalaman" /><Pagination page={view.page} pageCount={view.pages} onPageChange={n => setPage({ key, n })} label="Halaman peringatan" /></div></div>}
    </div>
    {bulk && <BulkReminder getRenewalLink={onRenewalLink} getPayLink={onPayLink} groups={(bulk.only || visible).filter(g => actionable(g) && normalizePhone(g.sponsor.phone))} skipReminded={bulk.skipReminded} wasReminded={remindedThisMonth} today={today} onSent={g => onSent?.(g, 'whatsapp')} onClose={() => setBulk(null)} />}
    {markDialog && <MarkRemindedDialog count={chosen.length} busy={busy} onConfirm={markMany} onClose={() => setMarkDialog(false)} />}
    {apiResult && <ApiResultDialog result={apiResult} chosen={chosen} channel={apiResult.channel} onClose={() => { if (!apiResult.error && apiResult.configured !== false) setSelected(new Set()); setApiResult(null); }} />}
    {compose && (compose.channel === 'email'
      ? <EmailComposer key={`${compose.group.sponsor.id}-email`} group={compose.group} today={today} emailEnabled={emailEnabled} onSend={onSendEmail} onFallbackSent={() => { onSent?.(compose.group, 'email'); setCompose(null); }} onClose={() => setCompose(null)} />
      : <ReminderComposer key={`${compose.group.sponsor.id}-${compose.channel}`} group={compose.group} channel={compose.channel} renewalLink={compose.renewalLink} payLink={compose.payLink} today={today} apiEnabled={apiEnabled} onSendApi={onSendApi} onClose={() => setCompose(null)} onSent={() => { onSent?.(compose.group, compose.channel); setCompose(null); }} />)}
  </div>;
}

/** Review/edit the message, then open WhatsApp (or the email app) with it filled in. */
export function ReminderComposer({ group, channel, renewalLink = '', payLink = '', today = TODAY, apiEnabled = false, onSendApi, onClose, onSent }) {
  const [text, setText] = useState(() => sponsorReminderMessage(group, today, { renewalLink, payLink }));
  const [copied, setCopied] = useState(false);
  const [api, setApi] = useState({ busy: false, message: '', ok: false });
  const phone = normalizePhone(group.sponsor.phone);
  const isWa = channel === 'whatsapp';
  const sendViaSystem = async () => {
    setApi({ busy: true, message: '', ok: false });
    try {
      const r = await onSendApi([group]);
      const one = r?.results?.[0];
      setApi(r?.configured === false ? { busy: false, message: 'Penghantaran WhatsApp belum disambungkan di pelayan.', ok: false } : one?.ok ? { busy: false, message: 'Mesej WhatsApp dihantar.', ok: true } : { busy: false, message: one?.error || 'Mesej tidak dapat dihantar.', ok: false });
    } catch (e) { setApi({ busy: false, message: e.message, ok: false }); }
  };
  const href = isWa ? whatsappLink(phone, text) : emailLink(group.sponsor.email, reminderSubject(group, today), text);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ } };
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={isWa ? 'Hantar WhatsApp' : 'Hantar emel'} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold">{isWa ? 'Peringatan WhatsApp' : 'Peringatan emel'}</h2><p className="mt-1 text-xs text-slate-400">Semak dan ubah mesej jika perlu sebelum dihantar.</p></div><button onClick={onClose} aria-label="Tutup" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div>
      <div className="mt-4 rounded-xl bg-slate-50 p-4"><p className="eyebrow">Kepada</p><p className="mt-1 text-sm font-semibold">{group.sponsor.name}</p><p className="mt-1 text-xs text-slate-500">{isWa ? formatPhone(phone) : group.sponsor.email}</p></div>
      <label className="mt-4 block text-xs font-semibold text-slate-600">Mesej<textarea aria-label="Mesej peringatan" className="input mt-2 min-h-56 bg-white text-[13px] font-normal leading-relaxed" value={text} onChange={e => setText(e.target.value)} /></label>
      <p className="mt-2 text-[11px] text-slate-400">{isWa ? 'WhatsApp akan dibuka dalam tab baharu (WhatsApp Web atau aplikasi). Tekan Hantar di sana untuk menghantar.' : 'Aplikasi emel anda akan dibuka dengan mesej ini.'}</p>
      {api.message && <p role={api.ok ? 'status' : 'alert'} className={`mt-3 rounded-lg p-3 text-xs ${api.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{api.message}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={copy} className="btn btn-light text-xs"><Copy size={15} />{copied ? 'Disalin' : 'Salin mesej'}</button>
        {isWa && apiEnabled && onSendApi && phone && <button type="button" disabled={api.busy || api.ok} onClick={sendViaSystem} title="Dihantar terus oleh sistem dengan teks piawai (pautan bayar atau jawapan disertakan). Pengubahsuaian dalam kotak di atas tidak digunakan." className="btn btn-primary text-xs disabled:opacity-60"><MessageCircle size={15} />{api.ok ? 'Dihantar' : api.busy ? 'Menghantar…' : 'Hantar melalui sistem'}</button>}
        <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => onSent()} aria-disabled={!text.trim()} className={`btn btn-primary text-xs ${text.trim() ? '' : 'pointer-events-none opacity-40'}`}>{isWa ? <MessageCircle size={15} /> : <Mail size={15} />}{isWa ? 'Buka WhatsApp' : 'Buka emel'}<ExternalLink size={13} /></a>
      </div>
    </div>
  </div>;
}

/** "Ingatkan semua": go through the sponsors one by one. Each press of the button opens WhatsApp for one sponsor, so the browser never blocks it. */
export function BulkReminder({ groups, skipReminded = true, wasReminded = () => false, today = TODAY, getRenewalLink, getPayLink, onSent, onClose }) {
  const [skip, setSkip] = useState(skipReminded);
  const queue = useMemo(() => groups.filter(g => !(skip && wasReminded(g))), [groups, skip, wasReminded]);
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState({ sent: 0, skipped: 0 });
  const [edits, setEdits] = useState({});
  const current = queue[index];
  const finished = !current;
  const needsRenewal = Boolean(current && getRenewalLink && current.items.some(r => r.expiry));
  const needsPay = Boolean(current && getPayLink && current.items.some(r => r.payment === 'due' || r.payment === 'overdue'));
  const needsLink = needsRenewal || needsPay;
  const [links, setLinks] = useState({}); // sponsor id -> link ('' = could not be made)
  useEffect(() => {
    if (!needsLink || links[current.sponsor.id] !== undefined) return undefined;
    let alive = true;
    const safe = fn => Promise.resolve(fn(current)).then(link => link || '', () => '');
    Promise.all([needsRenewal ? safe(getRenewalLink) : '', needsPay ? safe(getPayLink) : '']).then(([renewal, pay]) => { if (alive) setLinks(l => ({ ...l, [current.sponsor.id]: { renewal, pay } })); });
    return () => { alive = false; };
  }, [current, needsLink, needsRenewal, needsPay, links, getRenewalLink, getPayLink]);
  const waiting = needsLink && links[current.sponsor.id] === undefined;
  const text = current ? edits[current.sponsor.id] ?? sponsorReminderMessage(current, today, { renewalLink: links[current.sponsor.id]?.renewal || '', payLink: links[current.sponsor.id]?.pay || '' }) : '';
  const phone = current ? normalizePhone(current.sponsor.phone) : '';
  const next = kind => { setDone(d => ({ ...d, [kind]: d[kind] + 1 })); setIndex(i => i + 1); };

  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Ingatkan semua penaja" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold">Ingatkan semua penaja</h2><p className="mt-1 text-xs text-slate-400">{finished ? 'Selesai.' : `Penaja ${index + 1} daripada ${queue.length}. Tekan Buka WhatsApp untuk setiap penaja.`}</p></div><button onClick={onClose} aria-label="Tutup" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-[#135d6f] transition-[width]" style={{ width: `${queue.length ? Math.min(100, (index / queue.length) * 100) : 100}%` }} /></div>
      {!finished && <>
        <label className="mt-4 flex items-center gap-2 text-xs font-medium text-slate-500"><input type="checkbox" checked={skip} onChange={e => { setSkip(e.target.checked); setIndex(0); setDone({ sent: 0, skipped: 0 }); }} />Langkau penaja yang sudah diingatkan bulan ini</label>
        <div className="mt-3 rounded-xl bg-slate-50 p-4"><p className="eyebrow">Kepada</p><p className="mt-1 text-sm font-semibold">{current.sponsor.name}</p><p className="mt-1 text-xs text-slate-500">{formatPhone(phone)}</p></div>
        <label className="mt-4 block text-xs font-semibold text-slate-600">Mesej<textarea aria-label="Mesej peringatan" className="input mt-2 min-h-48 bg-white text-[13px] font-normal leading-relaxed" value={text} onChange={e => setEdits({ ...edits, [current.sponsor.id]: e.target.value })} /></label>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => next('skipped')} className="btn btn-light text-xs">Langkau</button>
          <a href={whatsappLink(phone, text)} target="_blank" rel="noopener noreferrer" onClick={() => { onSent?.(current); next('sent'); }} aria-disabled={!text.trim() || waiting} className={`btn btn-primary text-xs ${text.trim() && !waiting ? '' : 'pointer-events-none opacity-40'}`}><MessageCircle size={15} />Buka WhatsApp dan seterusnya<ExternalLink size={13} /></a>
        </div>
      </>}
      {finished && <div className="mt-5"><p className="text-sm text-slate-600"><strong>{done.sent}</strong> penaja dibuka di WhatsApp dan direkodkan sebagai diingatkan. {done.skipped > 0 && <><strong>{done.skipped}</strong> dilangkau.</>}</p><p className="mt-2 text-[11px] text-slate-400">Ingat: tekan butang Hantar di WhatsApp untuk setiap mesej yang dibuka.</p><div className="mt-5 flex justify-end"><button type="button" onClick={onClose} className="btn btn-primary text-xs">Tutup</button></div></div>}
    </div>
  </div>;
}

/** Record that the chosen sponsors were reminded (for example after reminding them by phone), so the page stops chasing them this month. */
export function MarkRemindedDialog({ count, busy, onConfirm, onClose }) {
  const [channel, setChannel] = useState('whatsapp');
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Tandakan sudah diingatkan" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
      <h2 className="text-lg font-bold">Tandakan sudah diingatkan</h2>
      <p className="mt-2 text-sm text-slate-600">{count} penaja akan direkodkan sebagai sudah diingatkan hari ini. Tiada mesej dihantar melalui langkah ini.</p>
      <label className="mt-4 block text-xs font-semibold text-slate-600">Peringatan dibuat melalui<select aria-label="Saluran peringatan" className="input mt-1.5" value={channel} onChange={e => setChannel(e.target.value)}><option value="whatsapp">WhatsApp</option><option value="email">Emel</option><option value="phone">Telefon atau cara lain</option></select></label>
      <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={onClose} className="btn btn-light text-xs">Batal</button><button type="button" disabled={busy} onClick={() => onConfirm(channel)} className="btn btn-primary text-xs disabled:opacity-50"><Check size={15} />Tandakan {count} penaja</button></div>
    </div>
  </div>;
}

/** What happened after "Hantar melalui API WhatsApp": nothing sent yet, an error, or a count with the failures listed. */
export function ApiResultDialog({ result, chosen, channel = 'whatsapp', onClose }) {
  const names = new Map(chosen.map(g => [g.sponsor.id, g.sponsor.name]));
  const failed = (result.results || []).filter(r => !r.ok);
  const sent = (result.results || []).length - failed.length;
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Hasil penghantaran API" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
      <h2 className="text-lg font-bold">{channel === 'email' ? 'Hantar emel berjenama' : 'Hantar melalui API WhatsApp'}</h2>
      {result.error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{result.error}</p>}
      {!result.error && result.configured === false && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{channel === 'email' ? 'Penghantaran emel belum disambungkan di pelayan (kunci Resend belum ditetapkan), jadi tiada emel dihantar. Lihat docs/email-resend.md.' : <>API WhatsApp belum disambungkan di pelayan, jadi tiada mesej dihantar. Sambungkan penyedia dalam fungsi <code>send-reminders</code> (lihat docs/whatsapp-api.md).</>}</p>}
      {!result.error && result.configured !== false && <>
        <p className="mt-3 text-sm text-slate-600"><strong>{sent}</strong> {channel === 'email' ? 'emel' : 'mesej'} dihantar dan direkodkan sebagai sudah diingatkan.{failed.length > 0 && <> <strong>{failed.length}</strong> gagal:</>}</p>
        {failed.length > 0 && <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-xs text-rose-700">{failed.map(r => <li key={`${r.sponsorId}-${r.error}`}>{names.get(r.sponsorId) || r.sponsorId}: {r.error || 'Gagal'}</li>)}</ul>}
      </>}
      <div className="mt-5 flex justify-end"><button type="button" onClick={onClose} className="btn btn-primary text-xs">Tutup</button></div>
    </div>
  </div>;
}
