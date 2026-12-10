import { describe, expect, it } from 'vitest';
import { emailLink, formatPhone, normalizePhone, whatsappLink } from './whatsapp';
import { getReminders, groupRemindersBySponsor, sponsorReminderMessage } from './reminders';

describe('nombor WhatsApp penaja', () => {
  it.each([
    ['60123456789', '60123456789'],
    ['012-3456789', '60123456789'],
    ['+60 12-345 6789', '60123456789'],
    ['011-2345 6789', '601123456789'],
    ['123456789', '60123456789'],
    ['6123456789', '60123456789'],
    ['0123456789/0198765432', '60123456789'],
    ['012-3 & 013-4567890', '60134567890'],
    ['6591234567', '6591234567'],
    ['6738123456', '6738123456'],
    ['-', ''],
    [null, ''],
    ['12345', ''],
  ])('%s -> %s', (raw, expected) => expect(normalizePhone(raw)).toBe(expected));

  it('format mudah dibaca dan pautan wa.me', () => {
    expect(formatPhone('60123456789')).toBe('+60 12-345 6789');
    expect(formatPhone('601123456789')).toBe('+60 112-345 6789');
    expect(whatsappLink('60123456789', 'Salam & terima kasih')).toBe('https://wa.me/60123456789?text=Salam%20%26%20terima%20kasih');
    expect(emailLink('a.b@example.com', 'Tajuk', 'Isi')).toBe('mailto:a.b@example.com?subject=Tajuk&body=Isi');
  });
});

describe('peringatan ikut penaja', () => {
  const T = '2026-11-20';
  const sponsors = [{ id: 's1', name: 'Ahmad', monthly: 300 }, { id: 's2', name: 'Baitulmal', monthly: 250 }];
  const base = { sponsorId: 's1', startDate: '2026-01-05', endDate: '2027-06-05', durationMonths: 18, monthlyAmount: 300 };
  const orphans = [
    { ...base, id: 'T1', name: 'Danish' },
    { ...base, id: 'T2', name: 'Aisyah' },
    { ...base, id: 'T3', name: 'Yusuf', sponsorId: 's2', monthlyAmount: 250, endDate: '2026-12-05' },
    { ...base, id: 'T4', name: 'Omar', lastPaymentDate: '2026-11-01' },
  ];

  it('satu mesej bagi setiap penaja, merangkumi semua anaknya', () => {
    const groups = groupRemindersBySponsor(getReminders(orphans, sponsors, T));
    expect(groups.map(g => g.sponsor.id)).toEqual(['s1', 's2']);
    expect(groups[0].items.map(r => r.orphan.id)).toEqual(['T1', 'T2']);
    expect(groups[0].total).toBe(600);
    const msg = sponsorReminderMessage(groups[0], T);
    expect(msg).toContain('Assalamualaikum Ahmad');
    expect(msg).toContain('bulan November 2026');
    expect(msg).toContain('• Danish (T1): RM 300');
    expect(msg).toContain('Jumlah: RM 600');
    expect(msg).not.toContain('Omar');
  });

  it('menyebut tarikh tamat untuk tajaan yang hampir tamat', () => {
    const groups = groupRemindersBySponsor(getReminders(orphans, sponsors, T));
    const msg = sponsorReminderMessage(groups[1], T);
    expect(msg).toContain('• Yusuf (T3): tamat 31 Disember 2026');
    expect(msg).toContain('SETUJU atau TIDAK'); // asks the sponsor to confirm the renewal
  });
});
