import { useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import SegmentedControl from './ui/SegmentedControl.jsx';
import { ledgerGrid } from './payments';
import { TODAY } from './domain';

const MONTHS = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
// Each state has its own fill AND a text/marker, so the grid never relies on colour alone.
const STATE = {
  received: { label: 'Bayaran diterima', cell: 'bg-teal-600 text-white font-semibold' },
  prepaid: { label: 'Dilindungi prabayar (baki)', cell: 'bg-teal-50 text-teal-800' },
  unpaid: { label: 'Belum bayar (0)', cell: 'bg-rose-50 text-rose-700 font-semibold ring-1 ring-inset ring-rose-200' },
  none: { label: 'Tiada rekod', cell: 'bg-white text-slate-300' },
};
const stateOf = c => (!c ? 'none' : c.balance <= 0 ? 'unpaid' : c.received > 0 ? 'received' : 'prepaid');

/** Masterlist-style monthly grid for one sponsor: a row per child, a column per month, the raw cell value shown as in the CSV. */
export default function SponsorLedgerGrid({ sponsor, orphans, cells }) {
  const thisYear = TODAY.slice(0, 4);
  const current = TODAY.slice(0, 7);
  const years = useMemo(() => [...new Set([...cells.filter(c => c.sponsorId === sponsor.id).map(c => c.month.slice(0, 4)), thisYear])].sort(), [cells, sponsor.id, thisYear]);
  const [year, setYear] = useState(thisYear);
  const currentChildren = orphans.filter(o => o.sponsorId === sponsor.id).map(o => o.id);
  const rows = ledgerGrid(cells, sponsor.id, year, currentChildren);
  const name = id => orphans.find(o => o.id === id)?.name || id;
  const unpaid = rows.reduce((n, r) => n + r.months.filter((c, i) => c && c.balance <= 0 && `${year}-${String(i + 1).padStart(2, '0')}` <= current).length, 0);

  return <section className="card overflow-hidden">
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5">
      <div><div className="flex items-center gap-2"><CalendarDays size={18} className="text-teal-600" /><h2 className="text-base font-bold">Rekod Bulanan</h2></div><p className="mt-1 text-xs text-slate-400">Seperti masterlist: nilai ialah baki prabayar bulan itu, 0 bermaksud belum bayar.</p></div>
      <SegmentedControl label="Tahun" value={year} onValueChange={setYear} options={years.map(y => ({ value: y, label: y }))} />
    </div>
    {rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[820px] border-separate border-spacing-[3px] p-2 text-center text-[11px]">
      <thead><tr><th className="sticky left-0 z-10 bg-white px-2 py-1.5 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-400">Anak yatim</th>
        {MONTHS.map((m, i) => { const key = `${year}-${String(i + 1).padStart(2, '0')}`; return <th key={m} className={`rounded-md px-1 py-1.5 text-[10px] font-semibold uppercase ${key === current ? 'bg-slate-900 text-white' : 'text-slate-400'}`}>{m}</th>; })}</tr></thead>
      <tbody>{rows.map(r => <tr key={r.orphanId}>
        <td className="sticky left-0 z-10 max-w-[180px] truncate bg-white px-2 py-1.5 text-left text-xs font-semibold text-slate-700" title={name(r.orphanId)}>{name(r.orphanId)}<span className="block text-[10px] font-normal text-slate-400">{r.orphanId}</span></td>
        {r.months.map((c, i) => { const s = stateOf(c); const key = `${year}-${String(i + 1).padStart(2, '0')}`; const future = key > current;
          return <td key={i} title={`${MONTHS[i]} ${year}: ${STATE[s].label}${c && c.balance > 0 ? ` · baki RM${c.balance}` : ''}${c?.received > 0 ? ` · diterima RM${c.received}` : ''}`}
            className={`h-9 min-w-[52px] rounded-md tabular-nums ${STATE[s].cell} ${future && s !== 'none' ? 'opacity-70' : ''}`}>{c ? c.balance : ''}</td>; })}
      </tr>)}</tbody></table></div>
      : <p className="p-5 text-xs text-slate-400">Tiada rekod bulanan untuk penaja ini.</p>}
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 px-5 py-3">
      {Object.entries(STATE).map(([k, v]) => <span key={k} className="flex items-center gap-1.5 text-[11px] text-slate-500"><span className={`grid h-4 w-6 place-items-center rounded text-[8px] ${v.cell}`}>{k === 'unpaid' ? '0' : k === 'none' ? '' : '300'}</span>{v.label}</span>)}
      {unpaid > 0 && <span className="ml-auto rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700">{unpaid} bulan belum bayar pada {year}</span>}
    </div>
  </section>;
}
