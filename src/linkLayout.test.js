import { describe, expect, it } from 'vitest';
import { sponsorReminderMessage } from './reminders';
import { reminderEmail } from '../supabase/functions/send-email/templates.ts';
import { renderText } from '../supabase/functions/send-reminders/text.ts';

const token = 'a'.repeat(64);
const pay = `https://app.example/bayar/${token}`;
const renew = `https://app.example/sambung/${token}`;
const o = { id: 'D1', name: 'ANAK', endDate: '2026-09-01' };
const group = { sponsor: { name: 'Ahmad' }, month: '2026-12', items: [{ orphan: o, payment: 'due', amount: 300, expiry: true }] };

/** Every link sits on its own line, with a blank line before the sentence that introduces it or after it. */
const alone = (text, url) => text.split('\n').includes(url);

describe('links stand on their own line', () => {
  it('manual WhatsApp message', () => {
    const t = sponsorReminderMessage(group, '2026-12-08', { payLink: pay, renewalLink: renew });
    expect(alone(t, pay)).toBe(true);
    expect(alone(t, renew)).toBe(true);
  });
  it('plain-text email', () => {
    const t = reminderEmail({ sponsorName: 'Ahmad', month: '2026-12', payments: [{ name: 'ANAK', code: 'D1', amount: 300, state: 'due' }], contracts: [{ name: 'ANAK', code: 'D1', endDate: '2026-09-01' }], payLink: pay, renewalLink: renew }).text;
    expect(alone(t, pay)).toBe(true);
    expect(alone(t, renew)).toBe(true);
    expect(alone(t, 'https://wa.me/601121004807')).toBe(true);
  });
  it('system WhatsApp message (Murpati)', () => {
    expect(alone(renderText('payment_reminder', ['A', 'B', 'C', 'D'], pay), pay)).toBe(true);
    expect(alone(renderText('contract_renewal', ['A', 'B', 'C'], renew), renew)).toBe(true);
  });
});
