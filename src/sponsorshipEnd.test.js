import { describe, expect, it } from 'vitest';
import { END_REASONS, formerChildren, reasonLabel, validateEnd } from './sponsorshipEnd';
import { mapHistory } from './db';

// Synthetic data only.
const T = '2026-11-25';
const ok = { date: '2026-11-20', reason: 'sponsor_stopped', note: '' };

describe('henti tajaan: pengesahan', () => {
  it('sebab dan tarikh diperlukan', () => {
    expect(validateEnd(ok, { today: T })).toBe('');
    expect(validateEnd({ ...ok, reason: '' }, { today: T })).toMatch(/sebab/);
    expect(validateEnd({ ...ok, reason: 'tak-wujud' }, { today: T })).toMatch(/sebab/);
    expect(validateEnd({ ...ok, date: '' }, { today: T })).toMatch(/Tarikh/);
    expect(validateEnd({ ...ok, date: '2026-13-45' }, { today: T })).toMatch(/Tarikh/);
  });
  it('tarikh tidak boleh pada masa depan atau sebelum tajaan bermula; catatan dihadkan', () => {
    expect(validateEnd({ ...ok, date: '2026-11-26' }, { today: T })).toMatch(/masa depan/);
    expect(validateEnd({ ...ok, date: '2026-09-30' }, { today: T, startDate: '2026-10-01' })).toMatch(/sebelum tarikh mula/);
    expect(validateEnd({ ...ok, note: 'x'.repeat(301) }, { today: T })).toMatch(/Catatan/);
    expect(validateEnd({ ...ok, note: 'x'.repeat(300) }, { today: T })).toBe('');
  });
  it('senarai sebab tetap dan mempunyai label', () => {
    expect(END_REASONS.map(r => r.value)).toEqual(['sponsor_stopped', 'contract_ended', 'not_eligible', 'moved', 'transferred', 'other']);
    expect(reasonLabel('contract_ended')).toBe('Kontrak tamat');
    expect(reasonLabel('x')).toBe('');
  });
});

describe('sejarah berhenti', () => {
  const sponsors = new Map([['s1', { name: 'Ali' }]]);
  it('baris ended menyimpan penaja, sebab, tarikh berhenti dan tarikh tamat asal', () => {
    const entry = mapHistory({ id: 'h', sponsor_id: 's1', action: 'ended', created_at: '2026-11-25T01:00:00Z', end_reason: 'moved', effective_date: '2026-11-20', original_end: '2027-03-31', notes: 'Berpindah' }, { id: 'T1', name: 'A', startDate: '2026-04-01' }, sponsors);
    expect(entry).toMatchObject({ action: 'removed', sponsorId: 's1', sponsorName: 'Ali', reason: 'moved', effectiveDate: '2026-11-20', originalEnd: '2027-03-31', endDate: '2027-03-31', notes: 'Berpindah' });
  });
  it('bekas anak tajaan: hanya anak yang tajaannya dihentikan oleh penaja itu, terbaru dahulu', () => {
    const entry = (id, sponsorId, effectiveDate, date = '2026-11-25') => ({ id, action: 'removed', sponsorId, effectiveDate, date });
    const orphans = [
      { id: 'A', sponsorId: null, history: [entry('1', 's1', '2026-10-01')] },
      { id: 'B', sponsorId: 's2', history: [entry('2', 's1', '2026-11-10'), { id: 'x', action: 'assigned', sponsorId: 's2' }] },
      { id: 'C', sponsorId: 's1', history: [entry('3', 's1', '2026-08-01')] }, // sponsors the child again: not "former"
      { id: 'D', sponsorId: null, history: [entry('4', 's9', '2026-11-01')] },
    ];
    expect(formerChildren(orphans, 's1').map(f => f.orphan.id)).toEqual(['B', 'A']);
    expect(formerChildren(orphans, 's9').map(f => f.orphan.id)).toEqual(['D']);
    expect(formerChildren([], 's1')).toEqual([]);
  });
});
