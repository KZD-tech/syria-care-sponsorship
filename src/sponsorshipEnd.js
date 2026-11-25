// Stopping a sponsorship: the fixed list of reasons, validation, and the sponsor's former children.
export const END_REASONS = [
  { value: 'sponsor_stopped', label: 'Penaja berhenti' },
  { value: 'contract_ended', label: 'Kontrak tamat' },
  { value: 'not_eligible', label: 'Anak tidak lagi layak' },
  { value: 'moved', label: 'Anak berpindah atau tidak dapat dihubungi' },
  { value: 'transferred', label: 'Dipindahkan kepada penaja lain' },
  { value: 'other', label: 'Lain-lain' },
];

export const reasonLabel = value => END_REASONS.find(r => r.value === value)?.label || '';

/** First problem as a message, or ''. `today` and the date are YYYY-MM-DD. */
export function validateEnd({ date, reason, note }, { today, startDate = '' } = {}) {
  if (!reason || !END_REASONS.some(r => r.value === reason)) return 'Pilih sebab tajaan dihentikan.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) return 'Tarikh berhenti diperlukan.';
  if (today && date > today) return 'Tarikh berhenti tidak boleh pada masa depan.';
  if (startDate && date < startDate) return 'Tarikh berhenti tidak boleh sebelum tarikh mula tajaan.';
  if (String(note || '').length > 300) return 'Catatan terlalu panjang (maksimum 300 aksara).';
  return '';
}

/**
 * Children a sponsor used to sponsor, newest stop first: the 'removed' history entries made for this sponsor, leaving out
 * children this sponsor sponsors again today.
 */
export function formerChildren(orphans, sponsorId) {
  return orphans
    .filter(o => o.sponsorId !== sponsorId)
    .flatMap(o => (o.history || []).filter(h => h.action === 'removed' && h.sponsorId === sponsorId).map(entry => ({ orphan: o, entry })))
    .sort((a, b) => String(b.entry.effectiveDate || b.entry.date).localeCompare(String(a.entry.effectiveDate || a.entry.date)));
}
