import { useEffect, useMemo, useState } from 'react';
import { Bell, FileSignature, HeartHandshake, History, MessageSquare, RefreshCw, UserCog, WalletCards } from 'lucide-react';
import { TIMELINE_FILTERS, buildTimeline, filterTimeline } from './timeline';
import { fetchSponsorEvents } from './dbWrite';
import { formatEventTime } from './activityLog';

const ICONS = { renewal: RefreshCw, payment: WalletCards, reminder: Bell, sponsorship: HeartHandshake, consent: FileSignature, note: MessageSquare, account: UserCog };
const TONES = { renewal: 'bg-violet-50 text-violet-700', payment: 'bg-emerald-50 text-emerald-700', reminder: 'bg-amber-50 text-amber-700', sponsorship: 'bg-teal-50 text-teal-700', consent: 'bg-violet-50 text-violet-700', note: 'bg-sky-50 text-sky-700', account: 'bg-slate-100 text-slate-600' };
const STEP = 15;

/** Everything about one sponsor in one list. Payments, tajaan, consents and notes come from the loaded workspace; reminders and account events are fetched from the audit trail. */
export default function SponsorTimeline({ sponsor, orphans, payments, notes, renewals = [], actors, load = fetchSponsorEvents }) {
  const [events, setEvents] = useState(null);
  const [filter, setFilter] = useState('all');
  const [count, setCount] = useState(STEP);

  useEffect(() => { let alive = true; load(sponsor.id).then(rows => { if (alive) setEvents(rows || []); }).catch(() => { if (alive) setEvents([]); }); return () => { alive = false; }; }, [sponsor.id, load]);

  const items = useMemo(() => buildTimeline({ sponsor, orphans, payments, notes, renewals, events: events || [], actors }), [sponsor, orphans, payments, notes, renewals, events, actors]);
  const visible = filterTimeline(items, filter);
  const shown = visible.slice(0, count);

  return <section className="card p-5 sm:p-6" aria-label="Garis masa penaja">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-2"><History size={18} className="mt-0.5 text-teal-600" /><div><h2 className="text-sm font-bold">Garis Masa Penaja</h2><p className="mt-1 text-xs text-slate-400">{events === null ? 'Memuatkan sejarah...' : `${items.length} peristiwa, terkini dahulu`}</p></div></div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tapis garis masa">{TIMELINE_FILTERS.map(f => <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => { setFilter(f.id); setCount(STEP); }} className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${filter === f.id ? 'border-[#135d6f] bg-[#135d6f] text-white' : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}>{f.label}</button>)}</div>
    </div>
    {shown.length === 0 ? <p className="mt-5 text-xs text-slate-400">{events === null ? '' : 'Tiada peristiwa untuk penapis ini.'}</p> : <ol className="mt-5 space-y-3">{shown.map(e => { const Icon = ICONS[e.kind] || History; return <li key={e.id} className="flex gap-3">
      <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${TONES[e.kind] || TONES.account}`}><Icon size={15} /></span>
      <div className="min-w-0 flex-1"><p className="text-sm text-slate-800">{e.title}</p>{e.detail && <p className="mt-0.5 text-xs text-slate-400">{e.detail}</p>}<time dateTime={e.at} className="mt-0.5 block text-[11px] text-slate-300">{formatEventTime(e.at)}</time></div>
    </li>; })}</ol>}
    {visible.length > shown.length && <button type="button" onClick={() => setCount(count + STEP)} className="mt-4 text-xs font-semibold text-teal-700 hover:text-teal-900">Papar lagi ({visible.length - shown.length})</button>}
  </section>;
}
