import { describe, expect, it } from 'vitest';
import { buildTimeline, filterTimeline } from './timeline';
import { mapNote } from './sponsorNotes';

const sponsor = { id: 's1', name: 'Ahmad' };
const orphans = [
  { id: 'AY-1', name: 'Danish', history: [{ id: 'h1', sponsorId: 's1', action: 'assigned', date: '2026-06-10', startDate: '2026-06-10', endDate: '2027-06-09' }, { id: 'h2', sponsorId: 's2', action: 'assigned', date: '2025-01-01' }, { id: 'h3', sponsorId: 's1', action: 'removed', date: '2026-11-20', reason: 'sponsor_stopped', effectiveDate: '2026-11-30' }],
    consents: [{ requestId: 'c1', sponsorId: 's1', status: 'signed', createdAt: '2026-06-11T01:00:00Z', signedAt: '2026-06-12T02:00:00Z', signerName: 'Ahmad F' }] },
];
const payments = [{ id: 'p1', sponsorId: 's1', orphanName: 'Danish', month: '2026-11', amount: 300, paidAt: '2026-11-02', reference: 'TT1', proofPath: 'proofs/x.jpg' }, { id: 'p2', sponsorId: 's1', month: '2026-12', amount: 0, prepaid: true, paidAt: '2026-12-01' }, { id: 'p3', sponsorId: 's9', month: '2026-11', amount: 300, paidAt: '2026-11-02' }];
const notes = [mapNote({ id: 'n1', sponsor_id: 's1', kind: 'call', body: 'Akan bayar hujung bulan', follow_up_on: '2026-12-05', author_name: 'Hafiz', created_at: '2026-11-25T03:00:00Z' })];
const events = [{ id: 1, at: '2026-11-28T03:00:00Z', action: 'reminder.sent', details: { channel: 'whatsapp', by: 'Salmah', bulk: true, orphans: ['AY-1'] } }, { id: 2, at: '2026-10-01T03:00:00Z', action: 'sponsor.portal_invited', actor: 'u1' }, { id: 3, at: '2026-10-02T03:00:00Z', action: 'something.else' }];

describe('sponsor timeline', () => {
  const items = buildTimeline({ sponsor, orphans, payments, notes, events, actors: new Map([['u1', 'Nur Aminah']]) });
  it('merges every source, newest first, and leaves out other sponsors and prepaid months', () => {
    const ids = items.map(i => i.id);
    expect(ids).toContain('pay-p1'); expect(ids).not.toContain('pay-p2'); expect(ids).not.toContain('pay-p3'); expect(ids).not.toContain('his-h2'); expect(ids).not.toContain('evt-3');
    const times = items.map(i => i.at); expect([...times].sort().reverse()).toEqual(times);
  });
  it('describes each kind in plain Malay', () => {
    const byId = Object.fromEntries(items.map(i => [i.id, i]));
    expect(byId['pay-p1']).toMatchObject({ kind: 'payment', title: 'Bayaran RM 300 untuk 2026-11', detail: 'Danish · rujukan TT1 · ada bukti bayaran' });
    expect(byId['his-h3'].title).toBe('Tajaan Danish dihentikan');
    expect(byId['rem-1']).toMatchObject({ kind: 'reminder', title: 'Peringatan dihantar melalui WhatsApp', detail: 'oleh Salmah · pukal · 1 anak' });
    expect(byId['sig-c1'].detail).toBe('oleh Ahmad F');
    expect(byId['note-n1'].title).toBe('Panggilan telefon: Akan bayar hujung bulan');
    expect(byId['note-n1'].detail).toBe('oleh Hafiz · susulan 2026-12-05');
    expect(byId['evt-2']).toMatchObject({ kind: 'account', title: 'Menjemput penaja ke portal', detail: 'oleh Nur Aminah' });
  });
  it('filters by kind', () => {
    expect(filterTimeline(items, 'payment').map(i => i.id)).toEqual(['pay-p1']);
    expect(filterTimeline(items, 'all')).toHaveLength(items.length);
  });
});
