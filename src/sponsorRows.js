import { getSponsorshipStatus } from './domain';

export const sponsorCode = id => /^\d+$/.test(String(id)) ? `P-${String(id).padStart(3, '0')}` : `P-${String(id).slice(0, 6).toUpperCase()}`;

/** Gabungkan penaja dengan anak ditaja dan kira ringkasan setiap baris. */
export function buildSponsorRows(sponsors, orphans) {
  const byChild = new Map();
  orphans.forEach(o => { if (o.sponsorId != null) (byChild.get(o.sponsorId) || byChild.set(o.sponsorId, []).get(o.sponsorId)).push(o); });
  return sponsors.map(sponsor => {
    const children = byChild.get(sponsor.id) || [];
    const statuses = children.map(o => getSponsorshipStatus(o));
    const status = statuses.includes('active') ? 'active' : statuses.includes('expiring') ? 'expiring' : 'inactive';
    const nextEnd = children.filter(o => o.endDate && getSponsorshipStatus(o) !== 'inactive').map(o => o.endDate).sort()[0] || '';
    const commitment = children.length ? children.reduce((sum, o) => sum + (Number(o.monthlyAmount) || 0), 0) : 0;
    return {
      sponsor, children, status, nextEnd, commitment,
      ngos: [...new Set(children.map(o => o.ngo).filter(Boolean))],
      modes: [...new Set(children.map(o => o.modeOfPayment).filter(Boolean))],
    };
  });
}

export function filterSponsorRows(rows, f) {
  const q = f.search.trim().toLowerCase();
  return rows.filter(({ sponsor: s, children, status, ngos, modes }) => {
    if (s.active === false && !f.archived) return false;
    if (f.type && f.type !== 'all' && (s.type || 'Individu') !== f.type) return false;
    if (f.status !== 'all' && status !== f.status) return false;
    if (f.children === 'none' && children.length) return false;
    if (f.children === '1' && children.length !== 1) return false;
    if (f.children === '2' && children.length !== 2) return false;
    if (f.children === '3+' && children.length < 3) return false;
    if (f.ngo !== 'all' && !ngos.includes(f.ngo)) return false;
    if (f.mode !== 'all' && !modes.includes(f.mode)) return false;
    if (f.contact === 'no-email' && s.email) return false;
    if (f.contact === 'no-phone' && s.phone) return false;
    if (f.contact === 'complete' && !(s.email && s.phone)) return false;
    if (!q) return true;
    return `${s.name} ${s.email} ${s.phone} ${s.address} ${children.map(o => `${o.name} ${o.id}`).join(' ')}`.toLowerCase().includes(q);
  });
}

export function sortSponsorRows(rows, key, dir) {
  const sign = dir === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    if (key === 'nextEnd') {
      if (!a.nextEnd && b.nextEnd) return 1;   // tiada tarikh sentiasa di hujung
      if (a.nextEnd && !b.nextEnd) return -1;
      return a.nextEnd.localeCompare(b.nextEnd) * sign;
    }
    if (key === 'children') return (a.children.length - b.children.length) * sign;
    if (key === 'commitment') return (a.commitment - b.commitment) * sign;
    return a.sponsor.name.localeCompare(b.sponsor.name, 'ms') * sign;
  });
}

