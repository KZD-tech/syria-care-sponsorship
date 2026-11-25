import { useMemo, useState } from 'react';
import { Bell, Check, Copy, ExternalLink, Mail, MessageCircle, Search, X } from 'lucide-react';
import { getReminders, groupRemindersBySponsor, reminderSubject, sponsorReminderMessage } from './reminders';
import { emailLink, formatPhone, normalizePhone, whatsappLink } from './whatsapp';
import { paginate } from './masterlistStats';
import { TODAY } from './domain';
import Pagination from './ui/Pagination.jsx';
import SegmentedControl from './ui/SegmentedControl.jsx';

const shortDate = d => (d ? new Date(d.length > 10 ? d : `${d}T00:00:00`).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const rm = n => `RM ${Number(n || 0).toLocaleString('ms-MY')}`;
const PAGE_SIZE = 15;

/** Payment reminders, one row per sponsor. "WhatsApp" opens WhatsApp with the number and a ready message; the admin presses Send. */
export default function Reminders({ orphans, sponsors, reminderLog = {}, onPay, onSent, today = TODAY }) {
  const groups = useMemo(() => groupRemindersBySponsor(getReminders(orphans, sponsors, today)), [orphans, sponsors, today]);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState({ key: '', n: 1 });
  const [compose, setCompose] = useState(null);
  const thisMonth = today.slice(0, 7);
  const remindedThisMonth = g => String(reminderLog[g.sponsor.id]?.at || '').slice(0, 7) === thisMonth;

  const counts = {
    due: groups.reduce((n, g) => n + g.items.filter(r => r.payment === 'due').length, 0),
    overdue: groups.reduce((n, g) => n + g.items.filter(r => r.payment === 'overdue').length, 0),
    expiry: groups.reduce((n, g) => n + g.items.filter(r => r.expiry).length, 0),
    pending: groups.filter(g => !remindedThisMonth(g)).length,
  };
  const q = query.trim().toLowerCase();
  const visible = groups.filter(g => (filter === 'all' || (filter === 'pending') === !remindedThisMonth(g))
    && (!q || `${g.sponsor.name} ${g.sponsor.phone || ''} ${g.items.map(r => `${r.orphan.name} ${r.orphan.id}`).join(' ')}`.toLowerCase().includes(q)));
  const key = `${filter}|${q}`;
  const view = paginate(visible, page.key === key ? page.n : 1, PAGE_SIZE);
  const tiles = [
    { label: 'Perlu dibayar', value: counts.due, tone: 'text-amber-600 bg-amber-50' },
    { label: 'Tertunggak', value: counts.overdue, tone: 'text-rose-600 bg-rose-50' },
    { label: 'Hampir tamat', value: counts.expiry, tone: 'text-teal-600 bg-teal-50' },
    { label: 'Penaja belum diingatkan bulan ini', value: counts.pending, tone: 'text-slate-600 bg-slate-100' },
  ];

  return <div className="fade-in space-y-5">
    <div><p className="eyebrow mb-2 text-teal-600">Tindakan pentadbir</p><h1 className="text-2xl font-bold sm:text-[28px]">Peringatan Bayaran</h1><p className="mt-1.5 text-sm text-slate-500">Hantar peringatan mesra kepada penaja melalui WhatsApp atau emel.</p></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{tiles.map(c => <div key={c.label} className="card p-4 sm:p-5"><div className={`mb-3 grid h-9 w-9 place-items-center rounded-lg ${c.tone}`}><Bell size={17} /></div><p className="text-2xl font-bold">{c.value}</p><p className="mt-1 text-[11px] text-slate-500 sm:text-xs">{c.label}</p></div>)}</div>
    <div className="rounded-xl border border-teal-100 bg-teal-50 p-4 text-xs leading-relaxed text-teal-800"><strong>Cara hantar:</strong> tekan <strong>WhatsApp</strong>, semak mesej, kemudian tekan <strong>Buka WhatsApp</strong>. WhatsApp akan dibuka dengan nombor dan mesej penaja; tekan <strong>Send</strong> di sana. Satu mesej merangkumi semua anak tajaan penaja itu. Sistem merekod tarikh peringatan supaya penaja tidak diingatkan dua kali.</div>

    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
        <div><h2 className="text-base font-bold">Penaja untuk diingatkan</h2><p className="mt-1 text-xs text-slate-400">{groups.length} penaja · {counts.due + counts.overdue + counts.expiry} perkara</p></div>
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl label="Tapis peringatan" value={filter} onValueChange={setFilter} options={[{ value: 'all', label: 'Semua' }, { value: 'pending', label: 'Belum diingatkan' }, { value: 'sent', label: 'Sudah diingatkan' }]} />
          <div className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Cari peringatan" className="input w-56 !pl-9" placeholder="Cari penaja atau anak..." value={query} onChange={e => setQuery(e.target.value)} /></div>
        </div>
      </div>
      <div className="divide-y divide-slate-100">{view.rows.map(g => {
        const phone = normalizePhone(g.sponsor.phone);
        const last = reminderLog[g.sponsor.id];
        const sentNow = remindedThisMonth(g);
        return <div key={g.sponsor.id} className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold">{g.sponsor.name}</p>
              {g.overdue && <span className="status bg-rose-50 text-rose-600">Tertunggak</span>}{g.due && <span className="status status-expiring">Perlu dibayar</span>}{g.expiry && <span className="status bg-teal-50 text-teal-600">Hampir tamat</span>}</div>
            <p className="mt-1 text-xs text-slate-500">{phone ? formatPhone(phone) : <span className="text-amber-600">Tiada nombor WhatsApp sah{g.sponsor.phone ? ` (${g.sponsor.phone})` : ''}</span>}{g.sponsor.email ? ` · ${g.sponsor.email}` : ''}</p>
            <ul className="mt-2 space-y-1">{g.items.map(r => <li key={r.orphan.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
              <span className="font-medium text-slate-700">{r.orphan.name}</span><span className="text-slate-400">{r.orphan.id}</span>
              {(r.payment === 'due' || r.payment === 'overdue') && <span>· {rm(r.amount)}/bulan</span>}
              {r.expiry && <span className="text-teal-700">· tamat {shortDate(r.orphan.endDate)}</span>}
              {(r.payment === 'due' || r.payment === 'overdue') && <button onClick={() => onPay(r.orphan.id)} className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"><Check size={12} className="mr-0.5 inline" />Sudah bayar</button>}
            </li>)}</ul>
            <p className={`mt-2 text-[11px] ${sentNow ? 'text-emerald-700' : 'text-slate-400'}`}>{last ? `${sentNow ? '✓ ' : ''}Diingatkan ${shortDate(last.at)} melalui ${last.channel === 'email' ? 'emel' : 'WhatsApp'}${last.by ? ` oleh ${last.by}` : ''}` : 'Belum pernah diingatkan'}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button onClick={() => setCompose({ group: g, channel: 'whatsapp' })} disabled={!phone} title={phone ? 'Sediakan mesej WhatsApp' : 'Kemas kini nombor telefon penaja dahulu'} className={`btn !px-3 !py-2 text-xs ${sentNow ? 'btn-light' : 'btn-primary'} disabled:opacity-40`}><MessageCircle size={14} />WhatsApp</button>
            {g.sponsor.email && <button onClick={() => setCompose({ group: g, channel: 'email' })} className="btn btn-light !px-3 !py-2 text-xs"><Mail size={14} />Emel</button>}
          </div>
        </div>;
      })}</div>
      {!visible.length && <div className="p-12 text-center"><Check className="mx-auto text-emerald-500" /><p className="mt-3 text-sm font-semibold">{groups.length ? 'Tiada penaja untuk penapis ini' : 'Semua bayaran telah diselesaikan'}</p></div>}
      {visible.length > PAGE_SIZE && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3"><p className="text-[11px] text-slate-400">Menunjukkan {view.from}–{view.to} daripada {visible.length} penaja</p><Pagination page={view.page} pageCount={view.pages} onPageChange={n => setPage({ key, n })} label="Halaman peringatan" /></div>}
    </div>
    {compose && <ReminderComposer key={`${compose.group.sponsor.id}-${compose.channel}`} group={compose.group} channel={compose.channel} today={today} onClose={() => setCompose(null)} onSent={() => { onSent?.(compose.group, compose.channel); setCompose(null); }} />}
  </div>;
}

/** Review/edit the message, then open WhatsApp (or the email app) with it filled in. */
export function ReminderComposer({ group, channel, today = TODAY, onClose, onSent }) {
  const [text, setText] = useState(() => sponsorReminderMessage(group, today));
  const [copied, setCopied] = useState(false);
  const phone = normalizePhone(group.sponsor.phone);
  const isWa = channel === 'whatsapp';
  const href = isWa ? whatsappLink(phone, text) : emailLink(group.sponsor.email, reminderSubject(group, today), text);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ } };
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={isWa ? 'Hantar WhatsApp' : 'Hantar emel'} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold">{isWa ? 'Peringatan WhatsApp' : 'Peringatan emel'}</h2><p className="mt-1 text-xs text-slate-400">Semak dan ubah mesej jika perlu sebelum dihantar.</p></div><button onClick={onClose} aria-label="Tutup" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div>
      <div className="mt-4 rounded-xl bg-slate-50 p-4"><p className="eyebrow">Kepada</p><p className="mt-1 text-sm font-semibold">{group.sponsor.name}</p><p className="mt-1 text-xs text-slate-500">{isWa ? formatPhone(phone) : group.sponsor.email}</p></div>
      <label className="mt-4 block text-xs font-semibold text-slate-600">Mesej<textarea aria-label="Mesej peringatan" className="input mt-2 min-h-56 bg-white text-[13px] font-normal leading-relaxed" value={text} onChange={e => setText(e.target.value)} /></label>
      <p className="mt-2 text-[11px] text-slate-400">{isWa ? 'WhatsApp akan dibuka dalam tab baharu (WhatsApp Web atau aplikasi). Tekan Send di sana untuk menghantar.' : 'Aplikasi emel anda akan dibuka dengan mesej ini.'}</p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={copy} className="btn btn-light text-xs"><Copy size={15} />{copied ? 'Disalin' : 'Salin mesej'}</button>
        <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => onSent()} aria-disabled={!text.trim()} className={`btn btn-primary text-xs ${text.trim() ? '' : 'pointer-events-none opacity-40'}`}>{isWa ? <MessageCircle size={15} /> : <Mail size={15} />}{isWa ? 'Buka WhatsApp' : 'Buka emel'}<ExternalLink size={13} /></a>
      </div>
    </div>
  </div>;
}
