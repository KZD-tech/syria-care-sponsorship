import { describe, expect, it } from 'vitest';
import { getCalendarDays, getPaymentCalendarEvents } from './paymentCalendar';
const child = { id: 'AY-001', name: 'Danish', startDate: '2026-11-10', endDate: '2027-05-10' };
const sponsor = { id: 1 };
describe('kalendar bayaran', () => {
  it('membina grid bermula Ahad dengan bilangan hari bulan yang tepat', () => {
    expect(getCalendarDays('2026-11')[0]).toMatchObject({ day: 1, date: '2026-11-01' });
    expect(getCalendarDays('2026-10')[0]).toBeNull();
    expect(getCalendarDays('2026-11').filter(Boolean)).toHaveLength(30);
  });
  it('meletakkan bil pada hari bil dan transaksi pada tarikh dibayar', () => {
    const events = getPaymentCalendarEvents([child], sponsor, [{ sponsorId: 1, orphanId: 'AY-001', orphanName: 'Danish', month: '2026-11', paidAt: '2026-11-15', amount: 300 }], '2026-11', '2026-11-15');
    expect(events['2026-11-10'][0]).toMatchObject({ type: 'bill', status: 'paid' });
    expect(events['2026-11-15'][0]).toMatchObject({ type: 'payment', status: 'paid' });
  });
});
