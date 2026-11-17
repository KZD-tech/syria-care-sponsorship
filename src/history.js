export function createHistoryEntry({ orphan, sponsor, action = 'assigned', actor = 'Admin Syria Care', date = '2026-11-15' }) {
  return {
    id: `${date}-${Date.now()}`,
    orphanId: orphan.id,
    orphanName: orphan.name,
    sponsorId: sponsor?.id || null,
    sponsorName: sponsor?.name || 'Belum ditaja',
    startDate: orphan.startDate || '',
    endDate: orphan.endDate || '',
    durationMonths: orphan.durationMonths || null,
    action,
    actor,
    date,
  };
}

export function recordAssignment({ previous, updated, sponsors, actor, date }) {
  const oldSponsorId = previous.sponsorId || null;
  const newSponsorId = updated.sponsorId || null;
  const changed = oldSponsorId !== newSponsorId;
  const renewed = previous.sponsorId && previous.sponsorId === updated.sponsorId && previous.endDate !== updated.endDate;
  if (!changed && !renewed) return [];
  const sponsor = sponsors.find(s => s.id === newSponsorId);
  return [createHistoryEntry({ orphan: updated, sponsor, action: renewed ? 'renewed' : newSponsorId ? 'assigned' : 'removed', actor, date })];
}

export function getOrphanHistory(orphan, sponsors = []) {
  const entries = orphan.history || [];
  if (entries.length || !orphan.sponsorId) return entries;
  const sponsor = sponsors.find(s => s.id === orphan.sponsorId);
  return [{ id: `initial-${orphan.id}`, orphanId: orphan.id, orphanName: orphan.name, sponsorId: orphan.sponsorId, sponsorName: sponsor?.name || `Penaja #${orphan.sponsorId}`, startDate: orphan.startDate, endDate: orphan.endDate, durationMonths: orphan.durationMonths, action: 'assigned', actor: 'Rekod sedia ada', date: orphan.startDate }];
}

export function getSponsorHistory(orphans, sponsorId) {
  return orphans.flatMap(o => getOrphanHistory(o, [])).filter(h => h.sponsorId === sponsorId).sort((a, b) => b.date.localeCompare(a.date));
}
