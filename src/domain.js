// Shared date and status rules (kept in Git; real records live in Supabase).

const pad = n => String(n).padStart(2, '0');
const toIso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const TODAY = toIso(new Date());

export function addMonths(date, months) {
  const [year, month, day] = date.split('-').map(Number);
  return toIso(new Date(year, month - 1 + months, day));
}

function addDays(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  return toIso(new Date(year, month - 1, day + days));
}

/** 'active' | 'expiring' (ends within 30 days) | 'inactive' (no end date or already ended). */
export function getSponsorshipStatus(orphan, today = TODAY) {
  const end = orphan?.endDate;
  if (!end || end < today) return 'inactive';
  return end <= addDays(today, 30) ? 'expiring' : 'active';
}

const STATUS_ORDER = { expiring: 0, inactive: 1, active: 2 };

/** Non-mutating sort by 'endDate' (default), 'name', 'ngo' or 'status'. */
export function sortOrphans(rows, key = 'endDate', dir = 'asc', today = TODAY) {
  const sign = dir === 'desc' ? -1 : 1;
  const value = o => key === 'status' ? STATUS_ORDER[getSponsorshipStatus(o, today)] : (o[key] ?? '');
  return [...rows].sort((a, b) => {
    const x = value(a), y = value(b);
    if (key === 'endDate') {
      if (!x && y) return 1;   // missing end dates always last
      if (x && !y) return -1;
    }
    const cmp = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'ms');
    return cmp * sign;
  });
}
