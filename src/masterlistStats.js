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
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  return { rows: rows.slice(start, start + size), page: current, pages, from: rows.length ? start + 1 : 0, to: Math.min(start + size, rows.length) };
}
