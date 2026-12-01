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

import { buildReminderGroups, isAutoDebit, monthPaymentState, sponsorReminderMessage } from './reminders';

describe('peringatan bulan, kontrak 60 hari dan AutoInfaq', () => {
  const orphan = { id: 'AY-1', name: 'Danish', sponsorId: 1, startDate: '2026-06-10', endDate: '2027-06-09', durationMonths: 12 };
  const paid = month => ({ orphanId: 'AY-1', month, amount: 300 });

  it('menilai status bayaran untuk bulan yang dipilih', () => {
    expect(monthPaymentState(orphan, [paid('2026-10')], '2026-10', T)).toBe('paid');
    expect(monthPaymentState(orphan, [], '2026-10', T)).toBe('overdue'); // earlier month, no payment
    expect(monthPaymentState(orphan, [], '2026-12', T)).toBe('none'); // future month
    expect(monthPaymentState(orphan, [], '2026-05', T)).toBe('none'); // before the sponsorship began
    expect(monthPaymentState({ ...orphan, status: 'tabung_yatim' }, [], '2026-10', T)).toBe('none');
  });

  it('menyenaraikan yang tertunggak dan yang sudah bayar bagi bulan itu', () => {
    const other = { ...orphan, id: 'AY-2', name: 'Huda', sponsorId: 2 };
    const sponsors = [sponsor, { id: 2, name: 'Siti', monthly: 300 }];
    const groups = buildReminderGroups({ orphans: [orphan, other], sponsors, payments: [paid('2026-10')], month: '2026-10', today: T });
    const byName = Object.fromEntries(groups.map(g => [g.sponsor.name, g]));
    expect(byName.Ahmad.items[0].payment).toBe('paid');
    expect(byName.Siti.items[0].payment).toBe('overdue');
    expect(byName.Siti.month).toBe('2026-10');
  });

  it('memberi peringatan kontrak 60 hari sebelum tamat, tidak untuk Tabung Yatim', () => {
    const ending = { ...orphan, endDate: '2027-01-10' };
    expect(getReminders([ending], [sponsor], T)[0].expiry).toBe(true);
    expect(getReminders([{ ...ending, status: 'tabung_yatim' }], [sponsor], T)).toHaveLength(0);
  });

  it('meminta persetujuan sambung dan menerangkan potongan automatik untuk AutoInfaq dan SI', () => {
    expect(isAutoDebit({ typeOfPayment: 'AUTOINFAQ' })).toBe(true);
    expect(isAutoDebit({ typeOfPayment: 'si' })).toBe(true);
    expect(isAutoDebit({ typeOfPayment: 'MANUAL' })).toBe(false);
    const ending = { ...orphan, endDate: '2027-01-10', typeOfPayment: 'AUTOINFAQ' };
    const group = buildReminderGroups({ orphans: [{ ...ending, lastPaymentDate: '2026-11-02' }], sponsors: [sponsor], payments: [], month: '2026-11', today: T })[0];
    const text = sponsorReminderMessage(group, T);
    expect(text).toContain('SETUJU atau TIDAK');
    expect(text).toContain('tiada potongan automatik dibuat selepas tempoh tajaan tamat');
    const manual = buildReminderGroups({ orphans: [{ ...ending, typeOfPayment: 'MANUAL', lastPaymentDate: '2026-11-02' }], sponsors: [sponsor], payments: [], month: '2026-11', today: T })[0];
    expect(sponsorReminderMessage(manual, T)).not.toContain('potongan automatik');
  });
});

describe('AutoInfaq yang sudah tamat', () => {
  const auto = { id: 'AY-9', name: 'Huda', sponsorId: 1, typeOfPayment: 'AUTOINFAQ', startDate: '2025-11-10', endDate: '2026-10-09', durationMonths: 12 };
  it('flags a recently ended automatic-deduction contract so the deduction can be stopped', async () => {
    const { contractFlags } = await import('./reminders');
    expect(contractFlags(auto, T)).toEqual({ expiry: true, ended: true });
    expect(contractFlags({ ...auto, typeOfPayment: 'MANUAL' }, T)).toEqual({ expiry: false, ended: false }); // a manual sponsor just stops paying
    expect(contractFlags({ ...auto, endDate: '2026-06-01' }, T).expiry).toBe(false); // ended long ago
    const group = buildReminderGroups({ orphans: [auto], sponsors: [sponsor], payments: [], month: '2026-11', today: T })[0];
    const text = sponsorReminderMessage(group, T);
    expect(text).toContain('telah tamat');
    expect(text).toContain('tiada potongan automatik dibuat selepas tempoh tajaan tamat');
  });
});

describe('WhatsApp message with the renewal link', () => {
  it('asks the sponsor to answer through the link instead of replying SETUJU or TIDAK', () => {
    const orphan = { id: 'AY-1', name: 'Danish', sponsorId: 1, startDate: '2026-06-10', endDate: '2027-01-10', durationMonths: 12, monthlyAmount: 300, typeOfPayment: 'MANUAL', lastPaymentDate: '2026-11-02' };
    const group = buildReminderGroups({ orphans: [orphan], sponsors: [sponsor], payments: [], month: '2026-11', today: T })[0];
    const link = 'https://syria-care-sponsorship.vercel.app/sambung/' + 'c'.repeat(64);
    expect(sponsorReminderMessage(group, T, { renewalLink: link })).toContain(link);
    expect(sponsorReminderMessage(group, T, { renewalLink: link })).not.toContain('SETUJU atau TIDAK');
    expect(sponsorReminderMessage(group, T)).toContain('SETUJU atau TIDAK');
  });
});
