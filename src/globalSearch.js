// Global search ("Ctrl+K"): find any sponsor or child by name, code, phone, email or the other party's name.

const norm = v => String(v ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').trim();
const digits = v => String(v ?? '').replace(/\D/g, '');

/** Score a haystack against the query words: every word must appear; earlier and whole-word matches rank higher. 0 = no match. */
function score(words, fields) {
  const hay = fields.map(norm);
  let total = 0;
  for (const w of words) {
    let best = 0;
    hay.forEach((h, i) => {
      const at = h.indexOf(w);
      if (at < 0) return;
      const wordStart = at === 0 || h[at - 1] === ' ';
      best = Math.max(best, (i === 0 ? 30 : 10) + (wordStart ? 15 : 0) + (at === 0 ? 10 : 0));
    });
    if (!best) return 0;
    total += best;
  }
  return total;
}

/** Up to `limit` sponsors and `limit` children for the query (at least 2 characters). */
export function searchEntities({ sponsors = [], orphans = [], query, limit = 6 }) {
  const q = norm(query);
  if (q.length < 2) return { sponsors: [], orphans: [] };
  const words = q.split(/\s+/).filter(Boolean);
  const phoneQuery = digits(q).length >= 4 ? digits(q) : '';
  const names = new Map(sponsors.map(s => [s.id, s.name]));

  const foundSponsors = sponsors.map(s => {
    let sc = score(words, [s.name, s.email, s.address]);
    if (!sc && phoneQuery && digits(s.phone).includes(phoneQuery)) sc = 20;
    return { s, sc };
  }).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc || String(a.s.name).localeCompare(String(b.s.name), 'ms')).slice(0, limit).map(x => x.s);

  const foundOrphans = orphans.map(o => ({ o, sc: score(words, [o.name, o.id, o.scCode, o.arabicName, names.get(o.sponsorId) || o.sponsorName, o.location]) }))
    .filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc || String(a.o.name).localeCompare(String(b.o.name), 'ms')).slice(0, limit).map(x => x.o);

  return { sponsors: foundSponsors, orphans: foundOrphans };
}
