import { TODAY } from './domain';

// Date range filter model. A value is { preset, from, to }: a named preset (resolved against "today" each time, so
// "7 hari lepas" stays current), or preset 'custom' with from/to as YYYY-MM-DD (either may be empty = open ended).

export const DATE_PRESETS = [
  { id: 'all', label: 'Semua tarikh' },
  { id: 'today', label: 'Hari ini' },
  { id: 'yesterday', label: 'Semalam' },
  { id: 'last7', label: '7 hari lepas' },
  { id: 'last30', label: '30 hari lepas' },
  { id: 'thisMonth', label: 'Bulan ini' },
  { id: 'lastMonth', label: 'Bulan lepas' },
  { id: 'last3m', label: '3 bulan lepas' },
  { id: 'thisYear', label: 'Tahun ini' },
  { id: 'last12m', label: '12 bulan lepas' },
];

export const ALL_DATES = { preset: 'all', from: '', to: '' };

const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parts = date => date.split('-').map(Number);
const addDays = (date, n) => { const [y, m, d] = parts(date); return iso(new Date(y, m - 1, d + n)); };
// Same day n months away, clamped to the end of a shorter month (31 May - 3 months = 28 Feb, not 3 Mar).
const addMonths = (date, n) => { const [y, m, d] = parts(date); const last = new Date(y, m - 1 + n + 1, 0).getDate(); return iso(new Date(y, m - 1 + n, Math.min(d, last))); };
const monthStart = (date, offset = 0) => { const [y, m] = parts(date); return iso(new Date(y, m - 1 + offset, 1)); };
const monthEnd = (date, offset = 0) => { const [y, m] = parts(date); return iso(new Date(y, m + offset, 0)); };

/** { from, to } for a value, or null when no range applies. */
export function resolveRange(value, today = TODAY) {
  const preset = value?.preset || 'all';
  switch (preset) {
    case 'all': return null;
    case 'today': return { from: today, to: today };
    case 'yesterday': { const d = addDays(today, -1); return { from: d, to: d }; }
    case 'last7': return { from: addDays(today, -6), to: today };
    case 'last30': return { from: addDays(today, -29), to: today };
    case 'thisMonth': return { from: monthStart(today), to: monthEnd(today) };
    case 'lastMonth': return { from: monthStart(today, -1), to: monthEnd(today, -1) };
    case 'last3m': return { from: addDays(addMonths(today, -3), 1), to: today };
    case 'thisYear': return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` };
    case 'last12m': return { from: addDays(addMonths(today, -12), 1), to: today };
    case 'custom': { const from = value.from || ''; const to = value.to || ''; return from || to ? { from, to } : null; }
    default: return null;
  }
}

export const isRangeActive = (value, today = TODAY) => resolveRange(value, today) !== null;

/** Is a YYYY-MM-DD date inside the range? Everything passes when no range applies; an empty date never matches an active range. */
export function inDateRange(date, value, today = TODAY) {
  const range = resolveRange(value, today);
  if (!range) return true;
  const d = String(date || '').slice(0, 10);
  if (!d) return false;
  return (!range.from || d >= range.from) && (!range.to || d <= range.to);
}

const SHORT = new Intl.DateTimeFormat('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' });
const show = d => SHORT.format(new Date(`${d}T00:00:00`));

/** Text for the trigger button: the preset name, or the custom range. */
export function rangeLabel(value, today = TODAY) {
  const preset = DATE_PRESETS.find(p => p.id === (value?.preset || 'all'));
  if (preset) return preset.label;
  const range = resolveRange(value, today);
  if (!range) return 'Semua tarikh';
  if (range.from && range.to) return range.from === range.to ? show(range.from) : `${show(range.from)} – ${show(range.to)}`;
  return range.from ? `Dari ${show(range.from)}` : `Hingga ${show(range.to)}`;
}

/** Validation message for a custom range, or ''. */
export function customRangeError(from, to) {
  if (!from && !to) return 'Pilih sekurang-kurangnya satu tarikh.';
  if (from && to && from > to) return 'Tarikh "Dari" mesti sebelum atau sama dengan "Hingga".';
  return '';
}
