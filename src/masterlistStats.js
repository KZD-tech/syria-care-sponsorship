// Pure helpers for the masterlist analytics page: filtering and aggregation.

export const NO_NGO = 'N/A';
export const NO_LOCATION = 'Tidak dinyatakan';
export const STATUS_NAMES = { active: 'Aktif', tabung_yatim: 'Tabung Yatim', inactive: 'Tidak aktif' };

const text = v => String(v ?? '').trim();

/** f: { search, ngo, status, payment } - 'all' (or empty search) means no filter. */
export function filterMasterlist(orphans, f) {
  const q = text(f.search).toLowerCase();
  return orphans.filter(o => {
    if (f.ngo !== 'all' && (text(o.ngo) || NO_NGO) !== f.ngo) return false;
    if (f.status !== 'all' && o.status !== f.status) return false;
    if (f.payment !== 'all' && (text(o.typeOfPayment) || NO_NGO) !== f.payment) return false;
    if (!q) return true;
    return `${o.name} ${o.id} ${o.scCode} ${o.location} ${o.ngo} ${o.sponsorName}`.toLowerCase().includes(q);
  });
}

function tally(rows, labelOf) {
  const counts = new Map();
  rows.forEach(o => { const key = labelOf(o); counts.set(key, (counts.get(key) || 0) + 1); });
  return [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ms'));
}

/** Largest `limit` groups, the remainder folded into 'Lain-lain'. */
export function topWithOther(list, limit) {
  if (list.length <= limit) return list;
  const head = list.slice(0, limit);
  const rest = list.slice(limit).reduce((sum, item) => sum + item.count, 0);
  return [...head, { label: 'Lain-lain', count: rest }];
}

export function summarize(rows, { locationLimit = 8 } = {}) {
  const byNgo = tally(rows, o => text(o.ngo) || NO_NGO);
  const byLocation = tally(rows, o => text(o.location) || NO_LOCATION);
  const byStatus = tally(rows, o => STATUS_NAMES[o.status] || STATUS_NAMES.inactive);
  const gender = key => rows.filter(o => (key === 'Lelaki' || key === 'Perempuan' ? o.gender === key : o.gender !== 'Lelaki' && o.gender !== 'Perempuan')).length;
  return {
    total: rows.length,
    active: rows.filter(o => o.status === 'active').length,
    ngoCount: byNgo.filter(g => g.label !== NO_NGO).length,
    donorCount: new Set(rows.map(o => o.sponsorId).filter(Boolean)).size,
    locationCount: byLocation.filter(g => g.label !== NO_LOCATION).length,
    byNgo, byStatus,
    byLocation: topWithOther(byLocation, locationLimit),
    byGender: [
      { key: 'Lelaki', label: 'Lelaki', count: gender('Lelaki') },
      { key: 'Perempuan', label: 'Perempuan', count: gender('Perempuan') },
      { key: 'unknown', label: 'Tidak nyata', count: gender('unknown') },
    ],
  };
}

export function paginate(rows, page, size = 25) {
  if (size === 'all' || !(size > 0)) size = Math.max(1, rows.length); // "Semua": one page with everything
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  return { rows: rows.slice(start, start + size), page: current, pages, from: rows.length ? start + 1 : 0, to: Math.min(start + size, rows.length) };
}

export const STATUS_KEYS = ['active', 'tabung_yatim', 'inactive'];

/** Per NGO: counts by record status, largest NGO first. */
export function statusByNgo(rows) {
  const map = new Map();
  rows.forEach(o => {
    const label = text(o.ngo) || NO_NGO;
    const entry = map.get(label) || { label, counts: { active: 0, tabung_yatim: 0, inactive: 0 }, total: 0 };
    const key = STATUS_KEYS.includes(o.status) ? o.status : 'inactive';
    entry.counts[key] += 1;
    entry.total += 1;
    map.set(label, entry);
  });
  return [...map.values()].sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'ms'));
}

/** Whole cells per category by largest remainder, so the counts always add up to `cells` (approach from Arc's waffle chart). */
export function allocateCells(items, cells = 100) {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.count), 0);
  if (total <= 0) return items.map(() => 0);
  const exact = items.map(item => (Math.max(0, item.count) / total) * cells);
  const counts = exact.map(Math.floor);
  let left = cells - counts.reduce((sum, n) => sum + n, 0);
  exact.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest)
    .forEach(({ index }) => { if (left > 0) { counts[index] += 1; left -= 1; } });
  return counts;
}

/** Children per age (from year of birth), every age between the youngest and oldest included. */
export function ageHistogram(rows, year = new Date().getFullYear()) {
  const ages = rows.map(o => Number(o.yearOfBirth)).filter(y => y > 1990 && y <= year).map(y => year - y);
  if (!ages.length) return { bins: [], unknown: rows.length };
  const min = Math.min(...ages), max = Math.max(...ages);
  const bins = Array.from({ length: max - min + 1 }, (_, i) => ({ age: min + i, count: 0 }));
  ages.forEach(age => { bins[age - min].count += 1; });
  return { bins, unknown: rows.length - ages.length };
}

/** Distinct children with a recorded payment per month, up to and including `untilMonth` ('YYYY-MM'). */
export function paidChildrenPerMonth(payments, orphanIds, untilMonth) {
  const allowed = new Set(orphanIds);
  const months = new Map();
  payments.forEach(p => {
    if (!allowed.has(p.orphanId) || !(Number(p.balance ?? p.amount) > 0) || !p.month || p.month > untilMonth) return;
    (months.get(p.month) || months.set(p.month, new Set()).get(p.month)).add(p.orphanId);
  });
  return [...months].map(([month, ids]) => ({ month, total: ids.size })).sort((a, b) => a.month.localeCompare(b.month));
}
