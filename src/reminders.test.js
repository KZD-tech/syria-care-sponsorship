import { describe, expect, it } from 'vitest';
import { addMonths, getPaymentStatus, getReminders, reminderMessage } from './reminders';

const sponsor = { id: 1, name: 'Ahmad', monthly: 300 };
const T = '2026-11-15'; // fixed date: these rules depend on "today"
const child = { name: 'Danish', sponsorId: 1, startDate: '2026-11-10', endDate: '2027-05-10', durationMonths: 6 };

describe('pakej dan reminder tajaan', () => {
  it('mengira tarikh tamat pakej 6 dan 12 bulan', () => {
    expect(addMonths('2026-11-15', 6)).toBe('2027-05-15');
    expect(addMonths('2026-11-15', 12)).toBe('2027-11-15');
  });
  it('membezakan bayaran selesai, perlu dibayar dan tertunggak', () => {
    expect(getPaymentStatus(child, T)).toBe('due');
    expect(getPaymentStatus({ ...child, lastPaymentDate: '2026-11-02' }, T)).toBe('paid');
    expect(getPaymentStatus({ ...child, startDate: '2026-10-01' }, T)).toBe('overdue');
  });
  it('menjana reminder dengan mesej yang tepat', () => {
    const reminders = getReminders([child], [sponsor], T);
    expect(reminders).toHaveLength(1);
    expect(reminderMessage(reminders[0])).toContain('RM 300');
    expect(reminderMessage(reminders[0])).toContain('6 bulan');
  });
});
