import { describe, expect, it } from 'vitest';
import { buildTodayActions } from './todayActions';
import { mapNote } from './sponsorNotes';

const T = '2026-12-20'; // late in the month, so an unpaid month counts as overdue
const sponsors = [
  { id: 's1', name: 'Ahmad', phone: '012-3456789', monthly: 300 },
  { id: 's2', name: 'Siti', phone: '', monthly: 300 },
  { id: 's3', name: 'Zul', phone: '011-2233445', monthly: 300 },
  { id: 's4', name: 'Dana Tabung', phone: '', monthly: 300 },
];
const kid = (id, sponsorId, extra = {}) => ({ id, name: id, sponsorId, startDate: '2026-06-10', endDate: '2027-06-09', monthlyAmount: 300, typeOfPayment: 'MANUAL', ...extra });
const orphans = [
  kid('AY-1', 's1', { lastPaymentDate: '2026-12-01' }),                                      // paid
  kid('AY-2', 's2', { startDate: '2026-05-01' }),                                            // overdue, no phone
  kid('AY-3', 's3', { endDate: '2027-01-20', lastPaymentDate: '2026-12-01', typeOfPayment: 'MANUAL' }), // contract ending
  kid('AY-4', 's3', { endDate: '2026-11-15', typeOfPayment: 'AUTOINFAQ', startDate: '2025-11-16' }),    // AutoInfaq ended
  kid('AY-5', 's4', { status: 'tabung_yatim' }),                                             // fund-sponsored, ignored
];
const find = (cards, id) => cards.find(c => c.id === id);

describe('Tindakan Hari Ini', () => {
  const cards = buildTodayActions({ orphans, sponsors, payments: [], notes: [], reminderLog: {}, today: T });

  it('gathers each kind of work and leaves out what needs nothing', () => {
    expect(cards.map(c => c.id)).toEqual(['overdue', 'autodebit-ended', 'contracts', 'not-reminded', 'no-phone']);
    expect(find(cards, 'overdue').items.map(i => i.name)).toEqual(['Siti']);
    expect(find(cards, 'autodebit-ended').items.map(i => i.name)).toEqual(['Zul']);
    expect(find(cards, 'contracts').items.map(i => i.name)).toEqual(['Zul']);
    expect(find(cards, 'no-phone').items.map(i => i.name)).toEqual(['Siti']); // the Tabung Yatim sponsor is not chased
  });
  it('tells the Peringatan page which filter to open', () => {
    expect(find(cards, 'overdue').action.preset).toEqual({ kind: 'payment', payState: 'unpaid' });
    expect(find(cards, 'contracts').action.preset.kind).toBe('contract');
  });
  it('shows follow-ups that are late or due today, only for me or unassigned', () => {
    const notes = [
      mapNote({ id: 'a', sponsor_id: 's1', body: 'Hubungi semula', follow_up_on: '2026-11-28', created_at: '2026-11-20T00:00:00Z' }),
      mapNote({ id: 'b', sponsor_id: 's2', body: 'Hari ini', follow_up_on: '2026-12-20', created_at: '2026-11-20T00:00:00Z' }),
      mapNote({ id: 'c', sponsor_id: 's3', body: 'Orang lain', follow_up_on: '2026-11-28', assigned_to: 'u9', created_at: '2026-11-20T00:00:00Z' }),
    ];
    const withNotes = buildTodayActions({ orphans, sponsors, payments: [], notes, reminderLog: {}, me: { id: 'u1' }, today: T });
    expect(withNotes[0]).toMatchObject({ id: 'followups', count: 2 }); // 'Orang lain' is assigned to somebody else
    expect(withNotes[0].items.map(i => i.detail)).toEqual(['Lewat · Hubungi semula', 'Hari ini']);
  });
  it('stops asking to remind sponsors already reminded this month, and caps the list', () => {
    const reminded = buildTodayActions({ orphans, sponsors, payments: [], notes: [], reminderLog: { s2: { at: '2026-12-01T02:00:00Z' }, s3: { at: '2026-12-01T02:00:00Z' } }, today: T });
    expect(find(reminded, 'not-reminded')).toBeUndefined();
    const many = Array.from({ length: 9 }, (_, i) => ({ id: `x${i}`, name: `S${i}`, phone: '012-3456789', monthly: 300 }));
    const late = many.map((s, i) => kid(`AY-x${i}`, s.id, { startDate: '2026-05-01' }));
    const capped = find(buildTodayActions({ orphans: late, sponsors: many, payments: [], today: T }), 'overdue');
    expect(capped).toMatchObject({ count: 9, more: 4 });
    expect(capped.items).toHaveLength(5);
  });
});
