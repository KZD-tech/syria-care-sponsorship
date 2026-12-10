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

describe('pembetulan templat (Google Doc)', () => {
  it('tiada perkataan Malaysia dalam mesej dan emel', async () => {
    const { reminderEmail } = await import('../supabase/functions/send-email/templates.ts');
    const r = reminderEmail({ sponsorName: 'A', month: '2026-12', payments: [{ name: 'X', code: 'C', amount: 100, state: 'due' }] });
    expect(r.text + r.html).not.toMatch(/Syria Care Malaysia/);
    expect(r.subject).toBe('PERINGATAN SUMBANGAN TAJAAN DISEMBER 2026 - SYRIA CARE');
    expect(r.text).toContain('011-2100 4807');
    expect(r.text).toContain('Jika pembayaran telah dibuat, sila kongsikan salinan bukti pembayaran');
  });
  it('emel jemputan/set semula: subjek penaja dan nama pengguna', async () => {
    globalThis.Deno ??= { env: { get: () => undefined } };
    const { inviteMail, recoveryMail } = await import('../supabase/functions/_shared/authMail.ts');
    const i = inviteMail({ url: 'https://x.test/i', email: 'a@b.com', sponsor: true });
    expect(i.subject).toBe('JEMPUTAN KE PORTAL PENAJA ANAK YATIM SYRIA CARE');
    expect(i.text).toContain('Nama pengguna: a@b.com');
    expect(inviteMail({ url: 'u', email: 'a@b.com' }).subject).toBe('JEMPUTAN KE SYRIA CARE');
    expect(recoveryMail({ url: 'u', email: 'a@b.com', sponsor: true }).subject).toBe('Set semula kata laluan anda ke Portal Penaja Anak Yatim Syria Care');
  });
});

describe('ayat emel boleh diubah admin', () => {
  const data = { sponsorName: 'A', month: '2026-12', payments: [{ name: 'X', code: 'C', amount: 100, state: 'overdue' }] };
  it('guna ayat ubah suai yang sah dan abaikan yang rosak', () => {
    const copy = { email_reminder_subject: 'PERINGATAN {{bulan}} {{tertunggak}}', email_reminder_intro: 'Salam {{sponsor}}, terima kasih.', email_reminder_outro: 'rosak {{foo}} tidak sah' };
    const r = reminderEmail({ ...data, copy });
    expect(r.subject).toBe('PERINGATAN DISEMBER 2026 [TERTUNGGAK]');
    expect(r.text).toContain('Salam A, terima kasih.');
    expect(r.text).toContain('Jika pembayaran telah dibuat, sila kongsikan salinan'); // invalid override falls back
  });
  it('subjek mesti satu baris', async () => {
    const { validateBody } = await import('../supabase/functions/_shared/messageDefs.ts');
    expect(validateBody('email_receipt_subject', 'RESIT {{resit}}\nbaris dua')).toMatch(/satu baris/);
    expect(validateBody('email_receipt_subject', 'RESIT {{resit}} - SYRIA CARE')).toBe('');
  });
});
