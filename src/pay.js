// Online payment helpers (pure). The amounts shown here are only a preview: the server rebuilds them from the database when the order is created.

export const PAY_TOKEN = /^[0-9a-f]{64}$/;
export const payLink = (token, origin) => `${origin}/bayar/${token}`;

/** Channels offered at checkout (Bayarcash payment_channel ids). Must match CHANNELS in supabase/functions/bayarcash/core.ts. */
export const PAY_CHANNELS = [
  { id: 1, label: 'FPX', hint: 'Perbankan internet (Maybank2u, CIMB Clicks, dan lain-lain)' },
  { id: 5, label: 'DuitNow', hint: 'Aplikasi bank atau e-dompet' },
  { id: 12, label: 'Kad', hint: 'Visa, Mastercard atau MyDebit' },
];

const MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
export const ymLabel = ym => `${MONTHS[Number(String(ym).slice(5, 7)) - 1] ?? ''} ${String(ym).slice(0, 4)}`.trim();
export const rm = n => `RM ${Number(n || 0).toLocaleString('ms-MY', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const dueKey = d => `${d.orphan_id}|${d.ym}`;

/** [{ orphanId, code, name, months: [{ key, ym, amount, overdue }], total }] in the order the server sent them. */
export function groupDue(due = []) {
  const groups = new Map();
  for (const d of due) {
    if (!groups.has(d.orphan_id)) groups.set(d.orphan_id, { orphanId: d.orphan_id, code: d.code || '', name: d.name || '', months: [], total: 0 });
    const g = groups.get(d.orphan_id);
    g.months.push({ key: dueKey(d), ym: d.ym, amount: Number(d.amount), overdue: Boolean(d.overdue) });
    g.total += Number(d.amount);
  }
  return [...groups.values()];
}

export const selectedItems = (due, selected) => due.filter(d => selected.has(dueKey(d))).map(d => ({ orphan_id: d.orphan_id, ym: d.ym }));
export const selectedTotal = (due, selected) => due.filter(d => selected.has(dueKey(d))).reduce((s, d) => s + Number(d.amount), 0);
export const allKeys = due => new Set(due.map(dueKey));
