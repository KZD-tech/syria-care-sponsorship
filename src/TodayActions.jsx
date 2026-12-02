import { useMemo } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { buildTodayActions } from './todayActions';
import { TODAY } from './domain';

const TONES = {
  rose: ['bg-rose-50 text-rose-700', 'border-rose-100'],
  amber: ['bg-amber-50 text-amber-700', 'border-amber-100'],
  slate: ['bg-slate-100 text-slate-600', 'border-slate-200'],
};

/** Admin dashboard block: today's work, each card opening the sponsor or the Peringatan page already filtered. */
export default function TodayActions({ orphans, sponsors, payments, notes, renewals = [], onlinePayments = [], reminderLog, me, onOpenSponsor, onOpenReminders, today = TODAY }) {
  const cards = useMemo(() => buildTodayActions({ orphans, sponsors, payments, notes, renewals, onlinePayments, reminderLog, me, today }), [orphans, sponsors, payments, notes, renewals, onlinePayments, reminderLog, me, today]);
  const byId = useMemo(() => new Map(sponsors.map(s => [s.id, s])), [sponsors]);

  return <section aria-label="Tindakan hari ini" className="space-y-3">
    <div><h2 className="text-base font-bold">Tindakan Hari Ini</h2><p className="mt-1 text-xs text-slate-400">Apa yang perlu diuruskan oleh pasukan sekarang.</p></div>
    {cards.length === 0
      ? <div className="card flex items-center gap-3 p-5 text-sm text-slate-600"><CheckCircle2 className="text-emerald-500" size={20} />Tiada tindakan tertunggak hari ini.</div>
      : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{cards.map(card => { const [chip, border] = TONES[card.tone] || TONES.slate; return <div key={card.id} className={`card flex flex-col border p-4 ${border}`}>
        <div className="flex items-start justify-between gap-2"><h3 className="text-sm font-semibold text-slate-800">{card.title}</h3><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${chip}`}>{card.count}</span></div>
        <ul className="mt-3 flex-1 space-y-1.5">{card.items.map(item => <li key={`${item.sponsorId}-${item.detail}`}>
          <button type="button" onClick={() => { const s = byId.get(item.sponsorId); if (s) onOpenSponsor?.(s); }} className="flex w-full items-baseline justify-between gap-3 rounded-md px-1.5 py-1 text-left text-xs hover:bg-slate-50">
            <span className="min-w-0 max-w-[55%] shrink-0 truncate font-medium text-slate-700" title={item.name}>{item.name}</span><span className="min-w-0 truncate text-right text-slate-400" title={item.detail}>{item.detail}</span>
          </button></li>)}</ul>
        {card.more > 0 && <p className="mt-1 px-1.5 text-[11px] text-slate-400">dan {card.more} lagi</p>}
        {card.action && <button type="button" onClick={() => onOpenReminders?.(card.action.preset)} className="mt-3 inline-flex items-center gap-1 self-start text-xs font-semibold text-teal-700 hover:text-teal-900">{card.action.label}<ArrowRight size={13} /></button>}
      </div>; })}</div>}
  </section>;
}
