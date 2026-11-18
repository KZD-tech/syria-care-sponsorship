// Charts for the Analisis Masterlist page. Built per the dataviz method: one hue for magnitude, validated categorical
// slots for identity, thin marks, a legend for >= 2 series, hover/focus tooltips and a table view for every chart.
// The waffle follows Arc's waffle-chart approach (MIT, see src/ui/LICENSES.md): largest-remainder cells filled from the bottom-left.
import { useMemo, useRef, useState } from 'react';
import { allocateCells, STATUS_KEYS } from './masterlistStats';

export const BAR = '#135d6f';
const GRID = '#e1e0d9';
const MUTED = '#898781';
export const STATUS_COLORS = { active: '#1baf7a', tabung_yatim: '#6250d6', inactive: '#e87ba4' };
export const STATUS_LABELS = { active: 'Aktif', tabung_yatim: 'Tabung Yatim', inactive: 'Tidak aktif' };
export const GENDER_COLORS = { Lelaki: '#2a78d6', Perempuan: '#eb6834', unknown: '#c3c2b7' };
const MONTHS_SHORT = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];

export const fmt = n => Number(n).toLocaleString('ms-MY');
export const pct = (n, total) => (total ? Math.round((n / total) * 1000) / 10 : 0);
const monthName = ym => { const [y, m] = ym.split('-').map(Number); return `${MONTHS_SHORT[m - 1]} ${y}`; };

/** Pointer/focus handlers that report a tooltip for one mark. */
function tipHandlers(onTip, value, label) {
  const show = e => {
    const box = e.currentTarget.getBoundingClientRect();
    onTip({ x: e.clientX ?? box.left + box.width / 2, y: e.clientY ?? box.top, value, label });
  };
  return { onPointerMove: show, onFocus: show, onPointerLeave: () => onTip(null), onBlur: () => onTip(null) };
}

export function Tip({ tip }) {
  if (!tip) return null;
  return <div role="tooltip" className="pointer-events-none fixed z-[70] rounded-lg bg-slate-900 px-3 py-2 text-xs text-white shadow-xl" style={{ left: tip.x + 14, top: tip.y + 14 }}>
    <p className="text-sm font-bold">{tip.value}</p>
    {(Array.isArray(tip.label) ? tip.label : [tip.label]).map(line => <p key={line} className="mt-0.5 text-slate-300">{line}</p>)}
  </div>;
}

export function TableView({ head, rows }) {
  return <details className="mt-4 text-xs"><summary className="cursor-pointer font-semibold text-teal-700">Lihat sebagai jadual</summary>
    <div className="mt-2 max-h-64 overflow-y-auto"><table className="w-full text-left"><thead className="sticky top-0 bg-white text-[10px] uppercase tracking-wider text-slate-400"><tr>{head.map((h, i) => <th key={h} className={`py-1.5 font-semibold ${i ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">{rows.map(r => <tr key={r[0]}>{r.map((c, i) => <td key={i} className={`py-1.5 ${i ? 'text-right font-semibold text-slate-700 tabular-nums' : 'text-slate-600'}`}>{c}</td>)}</tr>)}</tbody></table></div></details>;
}

function Card({ title, subtitle, className = '', children }) {
  return <section className={`card p-5 ${className}`}><h2 className="text-sm font-bold">{title}</h2><p className="mt-0.5 text-[11px] text-slate-400">{subtitle}</p>{children}</section>;
}

function Legend({ items }) {
  return <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">{items.map(i => <li key={i.label} className="flex items-center gap-1.5 text-[11px] text-slate-600">
    {i.line ? <span className="h-0.5 w-4 rounded" style={{ background: i.color }} /> : <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />}{i.label}{i.value != null && <span className="font-semibold text-slate-800">{i.value}</span>}</li>)}</ul>;
}

const Empty = () => <p className="mt-6 text-xs text-slate-400">Tiada data untuk penapis ini.</p>;

/** Ranked horizontal bars: one hue, largest first, value at the bar tip. */
export function BarChart({ title, subtitle, items, total, onTip, className = '' }) {
  const max = Math.max(1, ...items.map(i => i.count));
  return <Card title={title} subtitle={subtitle} className={className}>
    {items.length ? <div className="mt-4 space-y-2.5">{items.map(i => <div key={i.label} tabIndex={0} aria-label={`${i.label}: ${i.count}`} {...tipHandlers(onTip, fmt(i.count), `${i.label} · ${pct(i.count, total)}% daripada ${fmt(total)}`)} className="group flex items-center gap-3 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-teal-300">
      <span className="w-28 shrink-0 truncate text-xs text-slate-600 sm:w-40" title={i.label}>{i.label}</span>
      <span className="flex min-w-0 flex-1 items-center gap-2"><span className="block h-3.5 transition-opacity group-hover:opacity-80" style={{ width: `${Math.max(1.5, (i.count / max) * 88)}%`, background: BAR, borderRadius: '0 4px 4px 0' }} /><span className="text-xs font-semibold text-slate-700 tabular-nums">{fmt(i.count)}</span></span></div>)}</div> : <Empty />}
    <TableView head={['Kategori', 'Bilangan', 'Peratus']} rows={items.map(i => [i.label, fmt(i.count), `${pct(i.count, total)}%`])} />
  </Card>;
}

/** Ranked stacked bars: each NGO split by record status; bar length is the NGO total, so NGOs stay comparable. */
export function StatusByNgoChart({ items, onTip, className = '' }) {
  const max = Math.max(1, ...items.map(i => i.total));
  const totals = STATUS_KEYS.map(k => items.reduce((s, i) => s + i.counts[k], 0));
  return <Card title="Agihan NGO mengikut status" subtitle="Setiap bar ialah satu NGO, dipecah ikut status rekod anak." className={className}>
    <Legend items={STATUS_KEYS.map((k, idx) => ({ label: STATUS_LABELS[k], color: STATUS_COLORS[k], value: fmt(totals[idx]) }))} />
    {items.length ? <div className="mt-4 space-y-3">{items.map(i => <div key={i.label} className="flex items-center gap-3">
      <span className="w-28 shrink-0 truncate text-xs text-slate-600 sm:w-40" title={i.label}>{i.label}</span>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span className="flex h-3.5 gap-[2px]" style={{ width: `${Math.max(2, (i.total / max) * 88)}%` }} role="img" aria-label={`${i.label}: ${STATUS_KEYS.map(k => `${STATUS_LABELS[k]} ${i.counts[k]}`).join(', ')}`}>
          {STATUS_KEYS.filter(k => i.counts[k] > 0).map((k, idx, shown) => <span key={k} tabIndex={0} {...tipHandlers(onTip, fmt(i.counts[k]), [`${i.label} · ${STATUS_LABELS[k]}`, `${pct(i.counts[k], i.total)}% daripada ${fmt(i.total)} anak`])}
            className="block h-full outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-teal-300"
            style={{ flexGrow: i.counts[k], flexBasis: 0, minWidth: 3, background: STATUS_COLORS[k], borderRadius: idx === shown.length - 1 ? '0 4px 4px 0' : 0 }} />)}
        </span>
        <span className="text-xs font-semibold text-slate-700 tabular-nums">{fmt(i.total)}</span></span></div>)}</div> : <Empty />}
    <TableView head={['NGO', ...STATUS_KEYS.map(k => STATUS_LABELS[k]), 'Jumlah']} rows={items.map(i => [i.label, ...STATUS_KEYS.map(k => fmt(i.counts[k])), fmt(i.total)])} />
  </Card>;
}

/** 10 x 10 unit chart: one cell per percent, filled column by column from the bottom-left. */
export function WaffleChart({ title, subtitle, items, colors, onTip, className = '' }) {
  const total = items.reduce((s, i) => s + i.count, 0);
  const [focus, setFocus] = useState(null);
  const cells = useMemo(() => {
    const counts = allocateCells(items, 100);
    return items.flatMap((item, idx) => Array.from({ length: counts[idx] }, () => item));
  }, [items]);
  return <Card title={title} subtitle={subtitle} className={className}>
    {total ? <>
      <div role="img" aria-label={`${title}: ${items.map(i => `${i.label} ${i.count} (${pct(i.count, total)}%)`).join(', ')}`} className="mx-auto mt-4 grid aspect-square w-full max-w-[220px] grid-cols-10 grid-rows-10 gap-[3px]">
        {cells.map((item, index) => <span key={index} {...tipHandlers(onTip, `${pct(item.count, total)}%`, `${item.label} · ${fmt(item.count)} anak`)}
          onPointerEnter={() => setFocus(item.key)} onPointerOut={() => setFocus(null)}
          className="rounded-[3px] transition-[opacity,background-color] duration-300 motion-reduce:transition-none"
          style={{ gridColumn: Math.floor(index / 10) + 1, gridRow: 10 - (index % 10), background: colors[item.key], opacity: focus && focus !== item.key ? 0.3 : 1 }} />)}
      </div>
      <Legend items={items.map(i => ({ label: i.label, color: colors[i.key], value: `${fmt(i.count)} · ${pct(i.count, total)}%` }))} />
      <p className="mt-2 text-[10px] text-slate-400">1 petak = 1% daripada {fmt(total)} anak.</p>
    </> : <Empty />}
    <TableView head={['Kategori', 'Bilangan', 'Peratus']} rows={items.map(i => [i.label, fmt(i.count), `${pct(i.count, total)}%`])} />
  </Card>;
}

/** Monthly line chart: an accent series with a soft area, an optional grey context series, crosshair tooltip. */
export function TrendChart({ title, subtitle, primary: first, secondary: second, className = '' }) {
  // Drop empty series (e.g. no monthly report counts yet) so the chart never reads points that are not there.
  const [primary = { points: [] }, secondary = null] = [first, second].filter(s => s?.points?.length);
  const svg = useRef(null);
  const [index, setIndex] = useState(null);
  const months = useMemo(() => [...new Set([...primary.points, ...(secondary?.points || [])].map(p => p.month))].sort(), [primary, secondary]);
  const W = 720, H = 240, L = 40, R = 52, T = 12, B = 26;
  const values = [...primary.points, ...(secondary?.points || [])].map(p => p.total);
  if (!months.length) return <Card title={title} subtitle={subtitle} className={className}><Empty /></Card>;
  // Clean tick steps (1, 2, 2.5 or 5 x 10^n) so the axis reads 0 / 200 / 400 ..., at most five ticks.
  const rawStep = Math.max(...values, 1) / 4;
  const mag = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 5, 10].map(f => f * mag).find(v => v >= rawStep);
  const top = Math.ceil(Math.max(...values, 1) / step) * step;
  const x = i => L + (months.length === 1 ? 0 : (i / (months.length - 1)) * (W - L - R));
  const y = v => T + (1 - v / top) * (H - T - B);
  const pos = new Map(months.map((m, i) => [m, i]));
  const path = points => points.map((p, i) => `${i ? 'L' : 'M'}${x(pos.get(p.month)).toFixed(1)},${y(p.total).toFixed(1)}`).join('');
  const area = points => `${path(points)}L${x(pos.get(points.at(-1).month)).toFixed(1)},${y(0)}L${x(pos.get(points[0].month)).toFixed(1)},${y(0)}Z`;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, k) => k * step);
  const years = months.filter(m => m.endsWith('-01'));
  const valueAt = (series, m) => series?.points.find(p => p.month === m)?.total;
  const series = [primary, secondary].filter(Boolean);
  const ends = series.map(s => ({ s, last: s.points.at(-1) }));
  const showSecondEnd = ends.length < 2 || Math.abs(y(ends[0].last.total) - y(ends[1].last.total)) > 14 || ends[0].last.month !== ends[1].last.month;
  const pick = clientX => { const box = svg.current.getBoundingClientRect(); const vx = ((clientX - box.left) / box.width) * W; let best = 0; months.forEach((_, i) => { if (Math.abs(x(i) - vx) < Math.abs(x(best) - vx)) best = i; }); setIndex(best); };
  const onKey = e => { if (e.key === 'ArrowRight') setIndex(i => Math.min(months.length - 1, (i ?? months.length - 1) + 1)); else if (e.key === 'ArrowLeft') setIndex(i => Math.max(0, (i ?? months.length - 1) - 1)); else return; e.preventDefault(); };
  const hover = index == null ? null : months[index];
  const hoverX = hover ? x(index) : 0;
  return <Card title={title} subtitle={subtitle} className={className}>
    <Legend items={series.map(s => ({ label: s.label, color: s.color, line: true }))} />
    <div className="relative mt-3">
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-teal-300" role="img" tabIndex={0}
        aria-label={`${title}. ${series.map(s => `${s.label}: ${fmt(s.points[0].total)} (${monthName(s.points[0].month)}) hingga ${fmt(s.points.at(-1).total)} (${monthName(s.points.at(-1).month)})`).join('. ')}`}
        onPointerMove={e => pick(e.clientX)} onPointerLeave={() => setIndex(null)} onKeyDown={onKey} onBlur={() => setIndex(null)}>
        {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth="1" /><text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill={MUTED} style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(t)}</text></g>)}
        {years.map(m => <text key={m} x={x(pos.get(m))} y={H - 6} textAnchor="middle" fontSize="11" fill={MUTED}>{m.slice(0, 4)}</text>)}
        <path d={area(primary.points)} fill={primary.color} opacity="0.1" />
        {secondary && secondary.points.length > 0 && <path d={path(secondary.points)} fill="none" stroke={secondary.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
        <path d={path(primary.points)} fill="none" stroke={primary.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {ends.map(({ s, last }, k) => (k === 0 || showSecondEnd) && <g key={s.label}><circle cx={x(pos.get(last.month))} cy={y(last.total)} r="4" fill={s.color} stroke="#fff" strokeWidth="2" /><text x={x(pos.get(last.month)) + 8} y={y(last.total) + 4} fontSize="11" fontWeight="600" fill="#0f172a">{fmt(last.total)}</text></g>)}
        {hover && <g><line x1={hoverX} x2={hoverX} y1={T} y2={y(0)} stroke={MUTED} strokeWidth="1" />
          {series.map(s => { const v = valueAt(s, hover); return v == null ? null : <circle key={s.label} cx={hoverX} cy={y(v)} r="4.5" fill={s.color} stroke="#fff" strokeWidth="2" />; })}</g>}
      </svg>
      {hover && <div className="pointer-events-none absolute top-1 z-10 rounded-lg bg-slate-900 px-3 py-2 text-xs text-white shadow-xl" style={{ left: `${(hoverX / W) * 100}%`, transform: `translateX(${hoverX > W * 0.6 ? 'calc(-100% - 10px)' : '10px'})` }}>
        <p className="font-semibold text-slate-300">{monthName(hover)}</p>
        {series.map(s => { const v = valueAt(s, hover); return <p key={s.label} className="mt-1 flex items-center gap-2"><span className="h-0.5 w-3 rounded" style={{ background: s.color }} /><span className="text-sm font-bold">{v == null ? '—' : fmt(v)}</span><span className="text-slate-400">{s.label}</span></p>; })}
      </div>}
    </div>
    <TableView head={['Bulan', ...series.map(s => s.label)]} rows={[...months].reverse().map(m => [monthName(m), ...series.map(s => { const v = valueAt(s, m); return v == null ? '—' : fmt(v); })])} />
  </Card>;
}

/** Age distribution: one column per year of age, single hue. */
export function AgeHistogram({ bins, unknown, onTip, className = '' }) {
  const max = Math.max(1, ...bins.map(b => b.count));
  const total = bins.reduce((s, b) => s + b.count, 0);
  return <Card title="Taburan umur" subtitle="Umur dikira daripada tahun lahir." className={className}>
    {bins.length ? <>
      <div className="mt-5 flex h-40 items-end gap-[2px] border-b border-[#c3c2b7]" role="img" aria-label={`Taburan umur: ${bins.map(b => `${b.age} tahun ${b.count}`).join(', ')}`}>
        {bins.map(b => <span key={b.age} className="flex h-full flex-1 items-end justify-center" tabIndex={0} {...tipHandlers(onTip, `${fmt(b.count)} anak`, `Umur ${b.age} tahun · ${pct(b.count, total)}%`)}>
          <span className="block w-full max-w-[24px] transition-opacity hover:opacity-80" style={{ height: `${(b.count / max) * 100}%`, minHeight: b.count ? 2 : 0, background: BAR, borderRadius: '4px 4px 0 0' }} /></span>)}
      </div>
      <div className="mt-1 flex gap-[2px] text-center text-[10px] text-slate-400">{bins.map((b, i) => <span key={b.age} className="flex-1">{i % 2 === 0 || bins.length < 12 ? b.age : ''}</span>)}</div>
      <p className="mt-2 text-[10px] text-slate-400">Umur (tahun){unknown ? ` · ${fmt(unknown)} anak tiada tahun lahir` : ''}</p>
    </> : <Empty />}
    <TableView head={['Umur', 'Bilangan', 'Peratus']} rows={bins.map(b => [`${b.age} tahun`, fmt(b.count), `${pct(b.count, total)}%`])} />
  </Card>;
}
