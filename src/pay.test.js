import { describe, expect, it } from 'vitest';
import { PAY_CHANNELS, allKeys, groupDue, payLink, selectedItems, selectedTotal, ymLabel } from './pay';
import { payResultFrom, payTokenFrom } from './router';
import { sponsorReminderMessage } from './reminders';
import { reminderEmailData } from './emailApi';
import { buildTodayActions } from './todayActions';
import { reminderEmail } from '../supabase/functions/send-email/templates.ts';

const token = 'b'.repeat(64);
const due = [
  { orphan_id: 'o1', code: 'AY-1', name: 'Danish', ym: '2026-10', amount: 300, overdue: true },
  { orphan_id: 'o1', code: 'AY-1', name: 'Danish', ym: '2026-11', amount: 300, overdue: false },
  { orphan_id: 'o2', code: 'AY-2', name: 'Aisyah', ym: '2026-11', amount: 150, overdue: false },
];

describe('pay helpers', () => {
  it('builds and reads the pay link', () => {
    expect(payLink(token, 'https://app.example')).toBe(`https://app.example/bayar/${token}`);
    expect(payTokenFrom(`/bayar/${token}`)).toBe(token);
    expect(payTokenFrom('/bayar/pendek')).toBe('');
    expect(payTokenFrom('/bayar/selesai')).toBeNull();
    expect(payTokenFrom('/penaja')).toBeNull();
  });

  it('reads the order from the result address, and refuses anything else', () => {
    expect(payResultFrom('/bayar/selesai', '?order=SCP0123456789ABCD&status=3')).toBe('SCP0123456789ABCD');
    expect(payResultFrom('/bayar/selesai', '?order=hack')).toBe('');
    expect(payResultFrom('/bayar/selesai', '')).toBe('');
    expect(payResultFrom('/bayar/abc', '?order=SCP0123456789ABCD')).toBeNull();
  });

  it('groups months by child and totals the selection', () => {
    const groups = groupDue(due);
    expect(groups.map(g => [g.name, g.months.length, g.total])).toEqual([['Danish', 2, 600], ['Aisyah', 1, 150]]);
    const all = allKeys(due);
    expect(selectedTotal(due, all)).toBe(750);
    all.delete('o1|2026-10');
    expect(selectedTotal(due, all)).toBe(450);
    expect(selectedItems(due, all)).toEqual([{ orphan_id: 'o1', ym: '2026-11' }, { orphan_id: 'o2', ym: '2026-11' }]);
  });

  it('labels months in Malay and offers FPX, DuitNow and cards', () => {
    expect(ymLabel('2026-03')).toBe('Mac 2026');
    expect(PAY_CHANNELS.map(c => c.id)).toEqual([1, 5, 12]);
  });
});

describe('pay link in reminders', () => {
  const group = { sponsor: { id: 's', name: 'Ahmad' }, month: '2026-11', items: [{ orphan: { id: 'AY-1', name: 'Danish', endDate: '2027-06-01' }, payment: 'overdue', amount: 300 }] };

  it('WhatsApp message carries the link only when there is one', () => {
    expect(sponsorReminderMessage(group, '2026-12-02', { payLink: `https://app/bayar/${token}` })).toContain(`Bayar dalam talian (FPX, DuitNow atau kad):\nhttps://app/bayar/${token}`);
    expect(sponsorReminderMessage(group, '2026-12-02')).not.toContain('Bayar dalam talian');
  });

  it('email data and template include a pay button', () => {
    const data = reminderEmailData(group, '2026-12-02', { payLink: `https://app/bayar/${token}` });
    expect(data.payLink).toBe(`https://app/bayar/${token}`);
    const html = reminderEmail({ sponsorName: 'Ahmad', month: '2026-11', payments: data.payments, payLink: data.payLink }).html;
    expect(html).toContain('Bayar dalam talian');
    expect(html).toContain(`https://app/bayar/${token}`);
    expect(reminderEmail({ sponsorName: 'Ahmad', month: '2026-11', payments: data.payments }).html).not.toContain('Bayar dalam talian');
  });
});

describe('Tindakan Hari Ini: online payments', () => {
  it('flags orders in review and ignores paid ones', () => {
    const cards = buildTodayActions({ sponsors: [{ id: 's1', name: 'Ahmad' }], onlinePayments: [{ sponsorId: 's1', status: 'review', amount: 600, order: 'SCP1' }, { sponsorId: 's1', status: 'paid', amount: 300, order: 'SCP2' }], today: '2026-12-02' });
    const card = cards.find(c => c.id === 'payment-review');
    expect(card.count).toBe(1);
    expect(card.items[0]).toMatchObject({ name: 'Ahmad' });
    expect(card.items[0].detail).toContain('SCP1');
  });
});

import { mandateResultFrom } from './router';
describe('mandateResultFrom', () => {
  it('reads the mandate order from the return address', () => {
    expect(mandateResultFrom('/bayar/mandat', '?order=SCD0123456789ABCD&status=3')).toBe('SCD0123456789ABCD');
    expect(mandateResultFrom('/bayar/mandat', '?order=SCP0123456789ABCD')).toBe('');
    expect(mandateResultFrom('/bayar/mandat', '')).toBe('');
    expect(mandateResultFrom('/bayar/selesai', '?order=SCD0123456789ABCD')).toBeNull();
    expect(payTokenFrom('/bayar/mandat')).toBeNull();
  });
});
